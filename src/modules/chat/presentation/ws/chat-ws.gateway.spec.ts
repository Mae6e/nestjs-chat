import { Test, TestingModule } from '@nestjs/testing';
import { ChatWsGateway } from './chat-ws.gateway';
import { ChatWsGuard } from './guards/chat-ws.guard';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { UserIntegrationPort } from '@modules/chat/application/ports/user-integration.port';
import { Server } from 'socket.io';
import { AuthIntegrationPort } from '@modules/chat/application/ports/auth-integration.port';
import { WsException } from '@nestjs/websockets';
import { ConversationType } from '@modules/chat/domain/enums/conversation-type.enum';
import { DeleteConversationCommand } from '@modules/chat/application/commands/delete-conversation/delete-conversation.command';
import { GetUserConversationListQuery } from '@modules/chat/application/queries/get-user-conversation-list/get-user-conversation-list.query';
import { ConversationRepositoryPort } from '@modules/chat/application/ports/conversation-repository.port';
import { FileStoragePort } from '@modules/chat/application/ports/file-storage.port';

describe('ChatWsGateway', () => {
  let gateway: ChatWsGateway;
  let chatWsGuard: jest.Mocked<ChatWsGuard>;
  let commandBus: jest.Mocked<CommandBus>;
  let queryBus: jest.Mocked<QueryBus>;
  let userIntegrationPort: jest.Mocked<UserIntegrationPort>;
  let conversationRepository: jest.Mocked<ConversationRepositoryPort>;

  beforeEach(async () => {
    chatWsGuard = {
      authenticateUser: jest.fn(),
      canActivate: jest.fn(),
    } as unknown as jest.Mocked<ChatWsGuard>;

    commandBus = { execute: jest.fn() } as unknown as jest.Mocked<CommandBus>;
    queryBus = { execute: jest.fn() } as unknown as jest.Mocked<QueryBus>;
    userIntegrationPort = {
      getUserById: jest.fn(),
      getBlockStatus: jest.fn(),
      getUserIdsByNameOrUsername: jest.fn(),
      getUsersByIds: jest.fn(),
      getBlockedUsersIds: jest.fn(),
    } as unknown as jest.Mocked<UserIntegrationPort>;
    conversationRepository = {
      getConversationById: jest.fn(),
    } as unknown as jest.Mocked<ConversationRepositoryPort>;
    const fileStorage = {
      saveGroupPicture: jest.fn(),
      deleteGroupPicture: jest.fn(),
      getGroupPictureUrl: jest.fn((picture: string | null) =>
        picture
          ? picture.startsWith('/')
            ? picture
            : `/uploads/group-pictures/${picture}`
          : null,
      ),
      normalizeGroupPictureKey: jest.fn((picture: string) => picture),
    } as unknown as jest.Mocked<FileStoragePort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatWsGateway,
        { provide: ChatWsGuard, useValue: chatWsGuard },
        { provide: CommandBus, useValue: commandBus },
        { provide: QueryBus, useValue: queryBus },
        { provide: UserIntegrationPort, useValue: userIntegrationPort },
        {
          provide: ConversationRepositoryPort,
          useValue: conversationRepository,
        },
        { provide: FileStoragePort, useValue: fileStorage },
        { provide: AuthIntegrationPort, useValue: {} },
      ],
    })
      .overrideGuard(ChatWsGuard)
      .useValue(chatWsGuard)
      .compile();

    gateway = module.get<ChatWsGateway>(ChatWsGateway);
    gateway.server = {
      emit: jest.fn(),
      to: jest.fn().mockReturnThis(),
    } as unknown as Server;
    gateway.broadcast = jest.fn();
  });

  describe('afterInit', () => {
    it('should run without error', () => {
      expect(() => gateway.afterInit()).not.toThrow();
    });
  });

  describe('createDirectConversation', () => {
    it('should throw if target user is blocked', async () => {
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', isDmEnabled: true },
        { id: 'user-2', isDmEnabled: true },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: true,
        isBlocked: false,
      });

      await expect(
        gateway.createDirectConversation(
          {} as any,
          { targetUserId: 'user-2', content: 'hello' },
          'user-1',
        ),
      ).rejects.toThrow(WsException);
    });

    it('should throw CHAT_BLOCKED_BY_USER if current user is blocked by the target', async () => {
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', isDmEnabled: true },
        { id: 'user-2', isDmEnabled: true },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: false,
        isBlocked: true,
      });

      try {
        await gateway.createDirectConversation(
          {} as any,
          { targetUserId: 'user-2', content: 'hello' },
          'user-1',
        );
        throw new Error('Expected createDirectConversation to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(WsException);
        expect((error as WsException).getError()).toMatchObject({
          statusCode: 403,
          code: 'CHAT_BLOCKED_BY_USER',
        });
      }
    });

    it('should create conversation, broadcast, and return result', async () => {
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        {
          id: 'user-1',
          firstName: 'John',
          lastName: 'Doe',
          username: 'johndoe',
          isDmEnabled: true,
        },
        {
          id: 'user-2',
          firstName: 'Jane',
          lastName: 'Smith',
          username: 'janesmith',
          isDmEnabled: true,
        },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: false,
        isBlocked: false,
      });

      commandBus.execute
        .mockResolvedValueOnce({ id: 'conv-1', identifier: 'test-ident' }) // create conversation
        .mockResolvedValueOnce({
          id: 'msg-1',
          text: 'hello',
          createdAt: new Date(),
          deletedForUserIds: [],
          conversation: { id: 'conv-1' },
          conversationId: 'conv-1',
        }); // create message

      const result = await gateway.createDirectConversation(
        {} as any,
        { targetUserId: 'user-2', content: 'hello' },
        'user-1',
      );
      expect(result.id).toBe('conv-1');
      expect(gateway.broadcast).toHaveBeenCalled();
    });

    it('should rollback conversation if message creation fails', async () => {
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', isDmEnabled: true },
        { id: 'user-2', isDmEnabled: true },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: false,
        isBlocked: false,
      });

      commandBus.execute
        .mockResolvedValueOnce({ id: 'conv-1' })
        .mockRejectedValueOnce(new Error('fail msg'));

      await expect(
        gateway.createDirectConversation(
          {} as any,
          { targetUserId: 'user-2', content: 'hello' },
          'user-1',
        ),
      ).rejects.toThrow('fail msg');

      expect(commandBus.execute).toHaveBeenCalledWith(
        new DeleteConversationCommand('conv-1'),
      );
    });
  });

  describe('getUserConversationList', () => {
    it('should return paginated and mapped conversations', async () => {
      queryBus.execute.mockResolvedValue({
        meta: { total: 1, page: 1, pageSize: 10 },
        data: [
          {
            id: 'conv-1',
            type: ConversationType.DIRECT,
            members: [
              { userId: 'user-1', notSeenCount: 0 },
              { userId: 'user-2' },
            ],
            lastMessage: {
              id: 'msg-1',
              senderId: 'user-1',
              createdAt: new Date(),
            },
          },
        ],
      });

      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', firstName: 'John', lastName: 'Doe' },
        {
          id: 'user-2',
          firstName: 'Jane',
          lastName: 'Smith',
          username: 'janes',
          avatarIndex: 2,
          avatar: 'janes.png',
          isDmEnabled: true,
        },
      ] as any);

      const result = await gateway.getUserConversationList(
        { page: 1, pageSize: 10, targetUserId: 'other' } as any,
        'user-1',
      );
      expect(result.data[0].id).toBe('conv-1');
      expect(result.data[0].identifier).toEqual({
        id: 'user-2',
        username: 'janes',
        avatarIndex: 2,
        avatar: 'janes.png',
        isDmEnabled: true,
      });

      const query = queryBus.execute.mock
        .calls[0][0] as GetUserConversationListQuery;
      expect(query.options.type).toBe(ConversationType.DIRECT);
    });

    it('should list group conversations when type is GROUP', async () => {
      queryBus.execute.mockResolvedValue({ meta: {}, data: [] });
      userIntegrationPort.getUsersByIds.mockResolvedValue([]);

      await gateway.getUserConversationList(
        { page: 1, pageSize: 10, type: ConversationType.GROUP } as any,
        'user-1',
      );

      const query = queryBus.execute.mock
        .calls[0][0] as GetUserConversationListQuery;
      expect(query.options.type).toBe(ConversationType.GROUP);
    });

    it('should keep an explicit DIRECT type', async () => {
      queryBus.execute.mockResolvedValue({ meta: {}, data: [] });
      userIntegrationPort.getUsersByIds.mockResolvedValue([]);

      await gateway.getUserConversationList(
        { page: 1, pageSize: 10, type: ConversationType.DIRECT } as any,
        'user-1',
      );

      const query = queryBus.execute.mock
        .calls[0][0] as GetUserConversationListQuery;
      expect(query.options.type).toBe(ConversationType.DIRECT);
    });

    it('should filter by username', async () => {
      userIntegrationPort.getUserIdsByNameOrUsername.mockResolvedValue([
        'user-2',
      ]);
      queryBus.execute.mockResolvedValue({ meta: {}, data: [] });
      userIntegrationPort.getUsersByIds.mockResolvedValue([]);

      await gateway.getUserConversationList(
        { page: 1, pageSize: 10, filter: 'jan', targetUserId: 'other' } as any,
        'user-1',
      );
      expect(
        userIntegrationPort.getUserIdsByNameOrUsername,
      ).toHaveBeenCalledWith('jan');
      const query = queryBus.execute.mock
        .calls[0][0] as GetUserConversationListQuery;
      expect(query.options.titleSearch).toBe('jan');
    });

    it('should still search titles when the filter resolves to 0 users', async () => {
      userIntegrationPort.getUserIdsByNameOrUsername.mockResolvedValue([]);
      queryBus.execute.mockResolvedValue({ meta: {}, data: [] });
      const result = await gateway.getUserConversationList(
        { page: 1, pageSize: 10, filter: 'jan', targetUserId: 'other' } as any,
        'user-1',
      );
      expect(result.data).toEqual([]);
      const query = queryBus.execute.mock
        .calls[0][0] as GetUserConversationListQuery;
      expect(query.options.titleSearch).toBe('jan');
    });

    describe('lastMessage.seen', () => {
      const messageCreatedAt = '2026-01-01T10:00:00.000Z';
      const seenAt = '2026-01-01T10:05:00.000Z';

      const mockConversation = (
        type: ConversationType,
        senderId: string,
        members: Array<{ userId: string; lastSeenAt: string | null }>,
      ) => {
        queryBus.execute.mockResolvedValue({
          meta: { total: 1, page: 1, pageSize: 10 },
          data: [
            {
              id: 'conv-1',
              type,
              title: 'Team',
              members: members.map((member) => ({
                userId: member.userId,
                lastSeenMessage: member.lastSeenAt
                  ? { createdAt: member.lastSeenAt }
                  : null,
              })),
              lastMessage: {
                id: 'msg-1',
                senderId,
                text: 'hi',
                createdAt: messageCreatedAt,
              },
            },
          ],
        });
      };

      const getSeen = async (type?: ConversationType) => {
        const result = await gateway.getUserConversationList(
          { page: 1, pageSize: 10, targetUserId: 'other', type } as any,
          'user-1',
        );
        return result.data[0].lastMessage.seen;
      };

      beforeEach(() => {
        userIntegrationPort.getUsersByIds.mockResolvedValue([
          { id: 'user-1', username: 'john' },
          { id: 'user-2', username: 'jane' },
          { id: 'user-3', username: 'jack' },
        ] as any);
      });

      it('should be false when I sent the last message and the other side has not seen it', async () => {
        mockConversation(ConversationType.DIRECT, 'user-1', [
          { userId: 'user-1', lastSeenAt: null },
          { userId: 'user-2', lastSeenAt: null },
        ]);

        await expect(getSeen()).resolves.toBe(false);
      });

      it('should be true when I sent the last message and the other side has seen it', async () => {
        mockConversation(ConversationType.DIRECT, 'user-1', [
          { userId: 'user-1', lastSeenAt: null },
          { userId: 'user-2', lastSeenAt: seenAt },
        ]);

        await expect(getSeen()).resolves.toBe(true);
      });

      it('should be false when the other side sent the last message and I have not seen it', async () => {
        mockConversation(ConversationType.DIRECT, 'user-2', [
          { userId: 'user-1', lastSeenAt: null },
          { userId: 'user-2', lastSeenAt: null },
        ]);

        await expect(getSeen()).resolves.toBe(false);
      });

      it('should be true when the other side sent the last message and I have seen it', async () => {
        mockConversation(ConversationType.DIRECT, 'user-2', [
          { userId: 'user-1', lastSeenAt: seenAt },
          { userId: 'user-2', lastSeenAt: null },
        ]);

        await expect(getSeen()).resolves.toBe(true);
      });

      it('should be true in a group when every other member has seen my last message', async () => {
        mockConversation(ConversationType.GROUP, 'user-1', [
          { userId: 'user-1', lastSeenAt: null },
          { userId: 'user-2', lastSeenAt: seenAt },
          { userId: 'user-3', lastSeenAt: seenAt },
        ]);

        await expect(getSeen(ConversationType.GROUP)).resolves.toBe(true);
      });

      it('should be false in a group when one other member has not seen my last message', async () => {
        mockConversation(ConversationType.GROUP, 'user-1', [
          { userId: 'user-1', lastSeenAt: null },
          { userId: 'user-2', lastSeenAt: seenAt },
          { userId: 'user-3', lastSeenAt: null },
        ]);

        await expect(getSeen(ConversationType.GROUP)).resolves.toBe(false);
      });
    });
  });

  describe('createMessage', () => {
    it('should throw if target is blocked', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        type: ConversationType.DIRECT,
        members: [{ userId: 'user-1' }, { userId: 'user-2' }],
      });
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', isDmEnabled: true },
        { id: 'user-2', isDmEnabled: true },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: true,
        isBlocked: false,
      });

      await expect(
        gateway.createMessage(
          {} as any,
          { conversationId: 'conv-1', text: 'hi' },
          'user-1',
        ),
      ).rejects.toThrow(WsException);
    });

    it('should throw CHAT_BLOCKED_BY_USER if current user is blocked by the target', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        type: ConversationType.DIRECT,
        members: [{ userId: 'user-1' }, { userId: 'user-2' }],
      });
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', isDmEnabled: true },
        { id: 'user-2', isDmEnabled: true },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: false,
        isBlocked: true,
      });

      try {
        await gateway.createMessage(
          {} as any,
          { conversationId: 'conv-1', text: 'hi' },
          'user-1',
        );
        throw new Error('Expected createMessage to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(WsException);
        expect((error as WsException).getError()).toMatchObject({
          statusCode: 403,
          code: 'CHAT_BLOCKED_BY_USER',
        });
      }
    });

    it('should create message', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        type: ConversationType.DIRECT,
        members: [{ userId: 'user-1' }, { userId: 'user-2' }],
      });
      userIntegrationPort.getUsersByIds.mockResolvedValue([
        {
          id: 'user-1',
          firstName: 'J',
          username: 'user1',
          isDmEnabled: true,
        },
        {
          id: 'user-2',
          firstName: 'M',
          username: 'user2',
          isDmEnabled: true,
        },
      ] as any);
      userIntegrationPort.getBlockStatus.mockResolvedValue({
        isBlocker: false,
        isBlocked: false,
      });
      commandBus.execute.mockResolvedValue({
        id: 'msg-1',
        createdAt: new Date(),
        text: 'hi',
      });

      const result = await gateway.createMessage(
        {} as any,
        { conversationId: 'conv-1', text: 'hi' },
        'user-1',
      );
      expect(result.id).toBe('msg-1');
      expect(result.content).toBe('hi');
    });

    it('should throw if conversation missing target member', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        type: ConversationType.DIRECT,
        members: [{ userId: 'user-1' }],
      });
      await expect(
        gateway.createMessage(
          {} as any,
          { conversationId: 'conv-1', text: 'hi' },
          'user-1',
        ),
      ).rejects.toThrow(WsException);
    });
  });

  describe('getConversationMessageList', () => {
    it('should return mapped messages and members', async () => {
      queryBus.execute
        .mockResolvedValueOnce({
          id: 'conv-1',
          type: ConversationType.DIRECT,
          members: [
            { userId: 'user-1', lastSeenMessage: { createdAt: new Date() } },
            { userId: 'user-2', lastSeenMessage: { createdAt: new Date() } },
          ],
        })
        .mockResolvedValueOnce({
          meta: { total: 1, page: 1, pageSize: 10 },
          data: [
            {
              id: 'msg-1',
              senderId: 'user-1',
              text: 'hi',
              createdAt: new Date(),
            },
          ],
        });

      userIntegrationPort.getUsersByIds.mockResolvedValue([
        { id: 'user-1', firstName: 'J', isDmEnabled: true },
        { id: 'user-2', firstName: 'M', isDmEnabled: false },
      ] as any);
      userIntegrationPort.getBlockedUsersIds.mockResolvedValue([]);

      const result = await gateway.getConversationMessageList(
        {} as any,
        { conversationId: 'conv-1', page: 1, pageSize: 10 },
        'user-1',
      );
      expect(result.messages.list[0].id).toBe('msg-1');
      expect(result.members).toHaveLength(1); // excluding authUserId
      expect(result.members[0].isDmEnabled).toBe(false);
    });
  });

  describe('group room membership', () => {
    const client = {} as any;

    beforeEach(() => {
      gateway.joinConversationRoom = jest
        .fn()
        .mockResolvedValue(undefined) as any;
      gateway.leaveConversationRoom = jest
        .fn()
        .mockResolvedValue(undefined) as any;
    });

    it('should join the approved user to the group room before broadcasting', async () => {
      commandBus.execute.mockResolvedValue({ status: 'ACTIVE' });

      await gateway.approveGroupJoinRequest(
        client,
        { conversationId: 'conv-1', userId: 'user-2' } as any,
        'admin-1',
      );

      expect(gateway.joinConversationRoom).toHaveBeenCalledWith(
        'user-2',
        'conv-1',
      );
      expect(gateway.broadcast).toHaveBeenCalledWith(
        client,
        ['conversation-conv-1'],
        expect.anything(),
      );
    });

    it('should notify and remove a member from the group room', async () => {
      conversationRepository.getConversationById.mockResolvedValue({
        id: 'conv-1',
      } as any);
      commandBus.execute.mockResolvedValue({});

      await gateway.removeGroupMember(
        client,
        { conversationId: 'conv-1', userId: 'user-2' } as any,
        'admin-1',
      );

      expect(gateway.broadcast).toHaveBeenCalledWith(
        client,
        ['conversation-conv-1'],
        expect.anything(),
      );
      expect(gateway.leaveConversationRoom).toHaveBeenCalledWith(
        'user-2',
        'conv-1',
      );
    });

    it('should notify the leaving user and drop them from the group room', async () => {
      conversationRepository.getConversationById.mockResolvedValue({
        id: 'conv-1',
      } as any);
      commandBus.execute.mockResolvedValue({
        promotedAdminId: null,
        conversationDeleted: false,
      });

      await gateway.leaveGroup(
        client,
        { conversationId: 'conv-1' } as any,
        'user-2',
      );

      expect(gateway.broadcast).toHaveBeenCalledWith(
        client,
        ['conversation-conv-1'],
        expect.anything(),
      );
      expect(gateway.leaveConversationRoom).toHaveBeenCalledWith(
        'user-2',
        'conv-1',
      );
    });

    it('should join added members to the group room', async () => {
      commandBus.execute.mockResolvedValue([
        { userId: 'user-2' },
        { userId: 'user-3' },
      ]);

      await gateway.addGroupMembers(
        client,
        { conversationId: 'conv-1', userIds: ['user-2', 'user-3'] } as any,
        'admin-1',
      );

      expect(gateway.joinConversationRoom).toHaveBeenCalledWith(
        'user-2',
        'conv-1',
      );
      expect(gateway.joinConversationRoom).toHaveBeenCalledWith(
        'user-3',
        'conv-1',
      );
      expect(gateway.broadcast).toHaveBeenCalledWith(
        client,
        ['conversation-conv-1', 'user-user-2', 'user-user-3'],
        expect.anything(),
      );
    });
  });

  describe('hasUnreadMessages', () => {
    it('should return the unread flag from the query bus', async () => {
      queryBus.execute.mockResolvedValue(true);

      const result = await gateway.hasUnreadMessages('user-1');

      expect(result).toEqual({ hasUnread: true });
    });

    it('should return false when there are no unread messages', async () => {
      queryBus.execute.mockResolvedValue(false);

      const result = await gateway.hasUnreadMessages('user-1');

      expect(result).toEqual({ hasUnread: false });
    });
  });

  describe('getUnreadCount', () => {
    it('should return the total unread count from the query bus', async () => {
      queryBus.execute.mockResolvedValue(5);

      const result = await gateway.getUnreadCount('user-1');

      expect(result).toEqual({ total: 5 });
    });
  });

  describe('markMessageAsSeen', () => {
    it('should throw if not a member', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        members: [{ userId: 'user-2' }],
      });
      await expect(
        gateway.markMessageAsSeen(
          {} as any,
          { conversationId: 'conv-1', messageId: 'msg-1' },
          'user-1',
        ),
      ).rejects.toThrow(WsException);
    });

    it('should execute command and broadcast', async () => {
      queryBus.execute.mockResolvedValue({
        id: 'conv-1',
        members: [{ userId: 'user-1' }, { userId: 'user-2' }],
      });
      commandBus.execute.mockResolvedValue({});

      await gateway.markMessageAsSeen(
        {} as any,
        { conversationId: 'conv-1', messageId: 'msg-1' },
        'user-1',
      );
      expect(commandBus.execute).toHaveBeenCalled();
      expect(gateway.broadcast).toHaveBeenCalled();
    });
  });
});
