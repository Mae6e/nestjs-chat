import { PaginationOptions } from '@common/pagination/pagination.interface';

export class GetIntegrationConversationMessagesQuery {
  constructor(
    public readonly conversationId: string,
    public readonly pagination: PaginationOptions,
    public readonly anchorMessageId?: string,
  ) {}
}
