import { PaginatedResult } from '@common/pagination/pagination.interface';
import { MessageSearchHitReadDto } from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetIntegrationConversationListQuery } from './get-integration-conversation-list.query';

@QueryHandler(GetIntegrationConversationListQuery)
export class GetIntegrationConversationListHandler implements IQueryHandler<
  GetIntegrationConversationListQuery,
  PaginatedResult<MessageSearchHitReadDto>
> {
  constructor(
    private readonly conversationIntegrationRepository: ConversationIntegrationRepositoryPort,
  ) {}

  async execute(
    query: GetIntegrationConversationListQuery,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    return this.conversationIntegrationRepository.getDirectConversationList(
      query.pagination,
    );
  }
}
