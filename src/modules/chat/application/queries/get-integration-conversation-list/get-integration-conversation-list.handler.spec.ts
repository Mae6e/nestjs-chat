import { Test, TestingModule } from '@nestjs/testing';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import { GetIntegrationConversationListHandler } from './get-integration-conversation-list.handler';
import { GetIntegrationConversationListQuery } from './get-integration-conversation-list.query';

describe('GetIntegrationConversationListHandler', () => {
  let handler: GetIntegrationConversationListHandler;
  let conversationIntegrationRepository: jest.Mocked<ConversationIntegrationRepositoryPort>;

  beforeEach(async () => {
    conversationIntegrationRepository = {
      getDirectConversationList: jest.fn(),
    } as unknown as jest.Mocked<ConversationIntegrationRepositoryPort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetIntegrationConversationListHandler,
        {
          provide: ConversationIntegrationRepositoryPort,
          useValue: conversationIntegrationRepository,
        },
      ],
    }).compile();

    handler = module.get(GetIntegrationConversationListHandler);
  });

  it('returns paginated direct conversations with their latest message', async () => {
    const pagination = PaginationHelper.parse(2, 10);
    conversationIntegrationRepository.getDirectConversationList.mockResolvedValue(
      {
        data: [
          {
            id: 'message-1',
            conversationId: 'conversation-1',
            senderId: 'user-1',
            snippet: 'Latest message',
            createdAt: new Date().toISOString(),
          },
        ],
        meta: {
          page: 2,
          pageSize: 10,
          total: 11,
          totalPages: 2,
          hasNext: false,
          hasPrevious: true,
        },
      },
    );

    const result = await handler.execute(
      new GetIntegrationConversationListQuery(pagination),
    );

    expect(
      conversationIntegrationRepository.getDirectConversationList,
    ).toHaveBeenCalledWith(pagination);
    expect(result.data[0].id).toBe('message-1');
    expect(result.data[0].conversationId).toBe('conversation-1');
    expect(result.meta.total).toBe(11);
  });
});
