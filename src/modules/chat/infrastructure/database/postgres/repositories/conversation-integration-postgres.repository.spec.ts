import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DatabaseType } from '@infrastructure/database/database-type.enum';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { ConversationType } from '@modules/chat/domain/enums/conversation-type.enum';
import { Conversation } from '@modules/chat/infrastructure/database/postgres/entities/conversation.entity';
import { Message } from '@modules/chat/infrastructure/database/postgres/entities/message.entity';
import { ConversationIntegrationPostgresRepository } from './conversation-integration-postgres.repository';

describe('ConversationIntegrationPostgresRepository', () => {
  let repository: ConversationIntegrationPostgresRepository;
  let messageQueryBuilder: any;
  let conversationQueryBuilder: any;
  let messageRepository: any;
  let conversationRepository: any;
  let dataSource: any;

  const createQueryBuilder = () => ({
    withDeleted: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getCount: jest.fn(),
    getMany: jest.fn(),
    getOne: jest.fn(),
    getExists: jest.fn(),
  });

  beforeEach(async () => {
    messageQueryBuilder = createQueryBuilder();
    conversationQueryBuilder = createQueryBuilder();
    messageRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(messageQueryBuilder),
    };
    conversationRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(conversationQueryBuilder),
    };

    dataSource = {
      query: jest.fn(),
      getRepository: jest.fn((entity: unknown) => {
        if (entity === Message) return messageRepository;
        if (entity === Conversation) return conversationRepository;
        throw new Error('Unexpected repository');
      }),
    } as unknown as DataSource;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversationIntegrationPostgresRepository,
        {
          provide: getDataSourceToken(DatabaseType.POSTGRES),
          useValue: dataSource,
        },
      ],
    }).compile();

    repository = module.get(ConversationIntegrationPostgresRepository);
  });

  it('searches with ILIKE and returns snippets', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    messageQueryBuilder.getCount.mockResolvedValue(1);
    messageQueryBuilder.getMany.mockResolvedValue([
      {
        id: 'message-1',
        text: 'The invoice is ready for review.',
        type: 'TEXT',
        sender_id: 'member-1',
        conversation_id: 'conversation-1',
        created_at: createdAt,
        sender: { user_id: 'user-1' },
      },
    ]);
    const pagination = PaginationHelper.parse(1, 25);

    const result = await repository.searchMessages('invoice', pagination);

    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      "message.text ILIKE :pattern ESCAPE '\\'",
      { pattern: '%invoice%' },
    );
    expect(messageQueryBuilder.withDeleted).toHaveBeenCalled();
    expect(messageQueryBuilder.innerJoin).toHaveBeenCalledWith(
      'message.conversation',
      'conversation',
    );
    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      'conversation.type = :conversationType',
      { conversationType: ConversationType.DIRECT },
    );
    expect(messageQueryBuilder.offset).toHaveBeenCalledWith(0);
    expect(messageQueryBuilder.limit).toHaveBeenCalledWith(25);
    expect(result.data[0]).toEqual({
      id: 'message-1',
      conversationId: 'conversation-1',
      senderId: 'user-1',
      snippet: 'The invoice is ready for review.',
      createdAt: createdAt.toISOString(),
    });
    expect(result.meta.total).toBe(1);
  });

  it('restricts the search count to direct conversations', async () => {
    messageQueryBuilder.getCount.mockResolvedValue(0);

    const result = await repository.searchMessages(
      'invoice',
      PaginationHelper.parse(1, 25),
    );

    expect(messageQueryBuilder.innerJoin).toHaveBeenCalledWith(
      'message.conversation',
      'conversation',
    );
    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      'conversation.type = :conversationType',
      { conversationType: ConversationType.DIRECT },
    );
    expect(result.data).toEqual([]);
  });

  it('escapes ILIKE wildcards in the search term', async () => {
    messageQueryBuilder.getCount.mockResolvedValue(0);

    await repository.searchMessages('100%_done', PaginationHelper.parse(1, 25));

    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      "message.text ILIKE :pattern ESCAPE '\\'",
      { pattern: '%100\\%\\_done%' },
    );
  });

  it('lists direct conversations by their latest message', async () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    dataSource.query
      .mockResolvedValueOnce([{ total: 1 }])
      .mockResolvedValueOnce([
        {
          conversationId: 'conversation-1',
          messageId: 'message-2',
          senderId: 'user-1',
          messageText: 'The latest message',
          messageCreatedAt: createdAt,
        },
      ]);

    const result = await repository.getDirectConversationList(
      PaginationHelper.parse(1, 25),
    );

    expect(dataSource.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('COUNT(*)'),
      [ConversationType.DIRECT],
    );
    expect(dataSource.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('JOIN LATERAL'),
      [ConversationType.DIRECT, 0, 25],
    );
    expect(result.data[0]).toEqual({
      id: 'message-2',
      conversationId: 'conversation-1',
      senderId: 'user-1',
      snippet: 'The latest message',
      createdAt: createdAt.toISOString(),
    });
    expect(result.meta.total).toBe(1);
  });

  it('returns an empty direct conversation page when none exist', async () => {
    dataSource.query.mockResolvedValueOnce([{ total: 0 }]);

    const result = await repository.getDirectConversationList(
      PaginationHelper.parse(1, 25),
    );

    expect(dataSource.query).toHaveBeenCalledTimes(1);
    expect(result.data).toEqual([]);
  });

  it('checks whether a conversation exists, including soft-deleted rows', async () => {
    conversationQueryBuilder.getExists.mockResolvedValue(true);

    await expect(repository.conversationExists('conversation-1')).resolves.toBe(
      true,
    );

    expect(conversationQueryBuilder.withDeleted).toHaveBeenCalled();
    expect(conversationQueryBuilder.where).toHaveBeenCalledWith(
      'conversation.id = :conversationId',
      { conversationId: 'conversation-1' },
    );
  });

  it('finds an anchor message inside a conversation', async () => {
    const createdAt = new Date();
    messageQueryBuilder.getOne.mockResolvedValue({
      id: 'message-1',
      created_at: createdAt,
    });

    const result = await repository.findMessageInConversation(
      'conversation-1',
      'message-1',
    );

    expect(result).toEqual({ id: 'message-1', createdAt });
    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      'message.conversation_id = :conversationId',
      { conversationId: 'conversation-1' },
    );
    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      'message.deleted_at IS NULL',
    );
  });

  it('counts messages newer than the anchor using the same ordering', async () => {
    const createdAt = new Date();
    messageQueryBuilder.getCount.mockResolvedValue(5);

    const result = await repository.countMessagesNewerThan('conversation-1', {
      id: 'message-1',
      createdAt,
    });

    expect(result).toBe(5);
    expect(messageQueryBuilder.andWhere).toHaveBeenCalledWith(
      '(message.created_at > :createdAt OR (message.created_at = :createdAt AND message.id > :id))',
      { createdAt, id: 'message-1' },
    );
  });

  it('returns a paginated conversation message page', async () => {
    const createdAt = new Date();
    messageQueryBuilder.getCount.mockResolvedValue(1);
    messageQueryBuilder.getMany.mockResolvedValue([
      {
        id: 'message-1',
        text: 'Message',
        type: 'TEXT',
        sender_id: 'member-1',
        created_at: createdAt,
        sender: { user_id: 'user-1' },
      },
    ]);
    const pagination = PaginationHelper.parse(2, 10);

    const result = await repository.getConversationMessagePage(
      'conversation-1',
      pagination,
    );

    expect(messageQueryBuilder.offset).toHaveBeenCalledWith(10);
    expect(messageQueryBuilder.limit).toHaveBeenCalledWith(10);
    expect(result.data[0]).toEqual({
      id: 'message-1',
      text: 'Message',
      type: 'TEXT',
      senderId: 'user-1',
      createdAt: createdAt.toISOString(),
    });
    expect(result.meta.page).toBe(2);
  });
});
