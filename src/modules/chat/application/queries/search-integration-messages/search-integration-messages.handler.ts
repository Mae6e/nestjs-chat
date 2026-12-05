import { PaginatedResult } from '@common/pagination/pagination.interface';
import { MessageSearchHitReadDto } from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { SearchIntegrationMessagesQuery } from './search-integration-messages.query';

@QueryHandler(SearchIntegrationMessagesQuery)
export class SearchIntegrationMessagesHandler implements IQueryHandler<
  SearchIntegrationMessagesQuery,
  PaginatedResult<MessageSearchHitReadDto>
> {
  constructor(
    private readonly conversationIntegrationRepository: ConversationIntegrationRepositoryPort,
  ) {}

  async execute(
    query: SearchIntegrationMessagesQuery,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    return this.conversationIntegrationRepository.searchMessages(
      query.search,
      query.pagination,
    );
  }
}
