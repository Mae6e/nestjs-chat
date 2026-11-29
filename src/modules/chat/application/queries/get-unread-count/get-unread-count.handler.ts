import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ConversationReadRepositoryPort } from '@modules/chat/application/ports/conversation-read-repository.port';
import { GetUnreadCountQuery } from './get-unread-count.query';

@QueryHandler(GetUnreadCountQuery)
export class GetUnreadCountHandler implements IQueryHandler<
  GetUnreadCountQuery,
  number
> {
  constructor(private readonly queryRepo: ConversationReadRepositoryPort) {}

  async execute(query: GetUnreadCountQuery): Promise<number> {
    return this.queryRepo.countUnreadDirectMessages(query.userId);
  }
}
