import { Test, TestingModule } from '@nestjs/testing';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import {
  ConversationNotFoundException,
  MessageNotFoundException,
} from '@modules/chat/domain/chat.exceptions';
import { GetIntegrationConversationMessagesHandler } from './get-integration-conversation-messages.handler';
import { GetIntegrationConversationMessagesQuery } from './get-integration-conversation-messages.query';

describe('GetIntegrationConversationMessagesHandler', () => {
  let handler: GetIntegrationConversationMessagesHandler;
  let conversationIntegrationRepository: jest.Mocked<ConversationIntegrationRepositoryPort>;

  beforeEach(async () => {
    conversationIntegrationRepository = {
      conversationExists: jest.fn(),
      findMessageInConversation: jest.fn(),
      countMessagesNewerThan: jest.fn(),
      getConversationMessagePage: jest.fn(),
    } as unknown as jest.Mocked<ConversationIntegrationRepositoryPort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetIntegrationConversationMessagesHandler,
        {
          provide: ConversationIntegrationRepositoryPort,
          useValue: conversationIntegrationRepository,
        },
      ],
    }).compile();

    handler = module.get(GetIntegrationConversationMessagesHandler);
  });

  it('rejects an unknown conversation', async () => {
    conversationIntegrationRepository.conversationExists.mockResolvedValue(
      false,
    );

    await expect(
      handler.execute(
        new GetIntegrationConversationMessagesQuery(
          'conversation-1',
          PaginationHelper.parse(1, 25),
        ),
      ),
    ).rejects.toBeInstanceOf(ConversationNotFoundException);
  });

  it('rejects an anchor message that is not in the conversation', async () => {
    conversationIntegrationRepository.conversationExists.mockResolvedValue(
      true,
    );
    conversationIntegrationRepository.findMessageInConversation.mockResolvedValue(
      null,
    );

    await expect(
      handler.execute(
        new GetIntegrationConversationMessagesQuery(
          'conversation-1',
          PaginationHelper.parse(1, 25),
          'message-1',
        ),
      ),
    ).rejects.toBeInstanceOf(MessageNotFoundException);
  });

  it('returns the page containing the anchor message', async () => {
    const pagination = PaginationHelper.parse(1, 10);
    const anchor = { id: 'message-14', createdAt: new Date() };

    conversationIntegrationRepository.conversationExists.mockResolvedValue(
      true,
    );
    conversationIntegrationRepository.findMessageInConversation.mockResolvedValue(
      anchor,
    );
    conversationIntegrationRepository.countMessagesNewerThan.mockResolvedValue(
      13,
    );
    conversationIntegrationRepository.getConversationMessagePage.mockResolvedValue(
      {
        data: [
          {
            id: 'message-14',
            text: 'Message',
            type: 'TEXT',
            senderId: 'user-1',
            createdAt: new Date().toISOString(),
          },
        ],
        meta: {
          page: 2,
          pageSize: 10,
          total: 20,
          totalPages: 2,
          hasNext: false,
          hasPrevious: true,
        },
      },
    );

    const result = await handler.execute(
      new GetIntegrationConversationMessagesQuery(
        'conversation-1',
        pagination,
        anchor.id,
      ),
    );

    expect(
      conversationIntegrationRepository.getConversationMessagePage,
    ).toHaveBeenCalledWith('conversation-1', {
      page: 2,
      pageSize: 10,
      offset: 10,
      limit: 10,
    });
    expect(result.meta.anchorMessageId).toBe('message-14');
    expect(result.data[0].id).toBe('message-14');
  });

  it('returns the requested page when no anchor is provided', async () => {
    const pagination = PaginationHelper.parse(2, 10);

    conversationIntegrationRepository.conversationExists.mockResolvedValue(
      true,
    );
    conversationIntegrationRepository.getConversationMessagePage.mockResolvedValue(
      {
        data: [],
        meta: {
          page: 2,
          pageSize: 10,
          total: 10,
          totalPages: 1,
          hasNext: false,
          hasPrevious: true,
        },
      },
    );

    const result = await handler.execute(
      new GetIntegrationConversationMessagesQuery('conversation-1', pagination),
    );

    expect(
      conversationIntegrationRepository.getConversationMessagePage,
    ).toHaveBeenCalledWith('conversation-1', pagination);
    expect(result.meta.anchorMessageId).toBeNull();
  });
});
