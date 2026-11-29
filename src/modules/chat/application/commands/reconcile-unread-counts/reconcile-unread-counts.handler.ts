import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { ConversationRepositoryPort } from '@modules/chat/application/ports/conversation-repository.port';
import { ReconcileUnreadCountsCommand } from './reconcile-unread-counts.command';

@CommandHandler(ReconcileUnreadCountsCommand)
export class ReconcileUnreadCountsHandler implements ICommandHandler<
  ReconcileUnreadCountsCommand,
  number
> {
  constructor(private readonly commandRepo: ConversationRepositoryPort) {}

  async execute(): Promise<number> {
    return this.commandRepo.reconcileUnreadCounts();
  }
}
