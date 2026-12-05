import {
  PaginatedResult,
  PaginationOptions,
} from '@common/pagination/pagination.interface';
import {
  ConversationMessageAnchor,
  MessageSearchHitReadDto,
} from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { MessageReadDto } from '@modules/chat/application/dtos/message-read.dto';

export abstract class ConversationIntegrationRepositoryPort {
  abstract searchMessages(
    search: string,
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>>;

  /**
   * Lists direct conversations ordered by their latest non-deleted message,
   * newest first. Each item is a message-search hit describing the latest
   * message.
   */
  abstract getDirectConversationList(
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>>;

  abstract conversationExists(conversationId: string): Promise<boolean>;

  abstract findMessageInConversation(
    conversationId: string,
    messageId: string,
  ): Promise<ConversationMessageAnchor | null>;

  abstract countMessagesNewerThan(
    conversationId: string,
    anchor: ConversationMessageAnchor,
  ): Promise<number>;

  abstract getConversationMessagePage(
    conversationId: string,
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageReadDto>>;
}
