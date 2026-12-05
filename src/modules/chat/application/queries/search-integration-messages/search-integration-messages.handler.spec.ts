import { Test, TestingModule } from '@nestjs/testing';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import { SearchIntegrationMessagesHandler } from './search-integration-messages.handler';
import { SearchIntegrationMessagesQuery } from './search-integration-messages.query';

describe('SearchIntegrationMessagesHandler', () => {
  let handler: SearchIntegrationMessagesHandler;
  let conversationIntegrationRepository: jest.Mocked<ConversationIntegrationRepositoryPort>;

  beforeEach(async () => {
    conversationIntegrationRepository = {
      searchMessages: jest.fn(),
    } as unknown as jest.Mocked<ConversationIntegrationRepositoryPort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchIntegrationMessagesHandler,
        {
          provide: ConversationIntegrationRepositoryPort,
          useValue: conversationIntegrationRepository,
        },
      ],
    }).compile();

    handler = module.get(SearchIntegrationMessagesHandler);
  });

  it('returns paginated message search hits', async () => {
    const pagination = PaginationHelper.parse(2, 10);
    conversationIntegrationRepository.searchMessages.mockResolvedValue({
      data: [
        {
          id: 'message-1',
          conversationId: 'conversation-1',
          senderId: 'user-1',
          snippet: '…the invoice is ready…',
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
    });

    const result = await handler.execute(
      new SearchIntegrationMessagesQuery('invoice', pagination),
    );

    expect(
      conversationIntegrationRepository.searchMessages,
    ).toHaveBeenCalledWith('invoice', pagination);
    expect(result.data[0]).toMatchObject({
      id: 'message-1',
      conversationId: 'conversation-1',
      senderId: 'user-1',
    });
    expect(result.meta.total).toBe(11);
  });
});
