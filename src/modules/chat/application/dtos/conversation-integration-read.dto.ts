import { PaginationMeta } from '@common/pagination/pagination.interface';
import { MessageReadDto } from '@modules/chat/application/dtos/message-read.dto';

export interface MessageSearchHitReadDto {
  id: string;
  conversationId: string;
  senderId: string;
  snippet: string;
  createdAt: string;
}

export interface ConversationMessageAnchor {
  id: string;
  createdAt: Date;
}

export interface IntegrationConversationMessagePage {
  data: MessageReadDto[];
  meta: PaginationMeta & { anchorMessageId: string | null };
}
