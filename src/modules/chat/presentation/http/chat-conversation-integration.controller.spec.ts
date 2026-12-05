import { Test, TestingModule } from '@nestjs/testing';
import { QueryBus } from '@nestjs/cqrs';
import { ChatConversationIntegrationController } from './chat-conversation-integration.controller';
import { ChatIntegrationGuard } from './guards/chat-integration.guard';
import { IntegrationScopeGuard } from './guards/integration-scope.guard';
import { SearchIntegrationMessagesQuery } from '@modules/chat/application/queries/search-integration-messages/search-integration-messages.query';
import { GetIntegrationConversationMessagesQuery } from '@modules/chat/application/queries/get-integration-conversation-messages/get-integration-conversation-messages.query';
import { GetIntegrationConversationListQuery } from '@modules/chat/application/queries/get-integration-conversation-list/get-integration-conversation-list.query';

describe('ChatConversationIntegrationController', () => {
  let controller: ChatConversationIntegrationController;
  let queryBus: jest.Mocked<QueryBus>;

  beforeEach(async () => {
    queryBus = { execute: jest.fn() } as unknown as jest.Mocked<QueryBus>;

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ChatConversationIntegrationController],
      providers: [{ provide: QueryBus, useValue: queryBus }],
    })
      .overrideGuard(ChatIntegrationGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(IntegrationScopeGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(ChatConversationIntegrationController);
  });

  it('lists direct conversations with sanitized pagination', async () => {
    queryBus.execute.mockResolvedValue({ data: [], meta: {} });

    await controller.getConversations({ page: 2, pageSize: 10 });

    const query = queryBus.execute.mock
      .calls[0][0] as GetIntegrationConversationListQuery;
    expect(query.pagination).toEqual({
      page: 2,
      pageSize: 10,
      offset: 10,
      limit: 10,
    });
  });

  it('searches messages with sanitized pagination', async () => {
    queryBus.execute.mockResolvedValue({ data: [], meta: {} });

    await controller.searchMessages({
      search: 'invoice',
      page: 2,
      pageSize: 10,
    });

    const query = queryBus.execute.mock
      .calls[0][0] as SearchIntegrationMessagesQuery;
    expect(query.search).toBe('invoice');
    expect(query.pagination).toEqual({
      page: 2,
      pageSize: 10,
      offset: 10,
      limit: 10,
    });
  });

  it('defaults search pagination to the first page of 25', async () => {
    queryBus.execute.mockResolvedValue({ data: [], meta: {} });

    await controller.searchMessages({ search: 'invoice' });

    const query = queryBus.execute.mock
      .calls[0][0] as SearchIntegrationMessagesQuery;
    expect(query.pagination).toEqual({
      page: 1,
      pageSize: 25,
      offset: 0,
      limit: 25,
    });
  });

  it('requests an anchored conversation page', async () => {
    queryBus.execute.mockResolvedValue({ data: [], meta: {} });

    await controller.getConversationMessages('conversation-1', {
      anchorMessageId: 'message-1',
      page: 3,
      pageSize: 20,
    });

    const query = queryBus.execute.mock
      .calls[0][0] as GetIntegrationConversationMessagesQuery;
    expect(query.conversationId).toBe('conversation-1');
    expect(query.anchorMessageId).toBe('message-1');
    expect(query.pagination).toEqual({
      page: 3,
      pageSize: 20,
      offset: 40,
      limit: 20,
    });
  });
});
