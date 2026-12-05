import { IntegrationConversationMessagePage } from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import {
  ConversationNotFoundException,
  MessageNotFoundException,
} from '@modules/chat/domain/chat.exceptions';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetIntegrationConversationMessagesQuery } from './get-integration-conversation-messages.query';

@QueryHandler(GetIntegrationConversationMessagesQuery)
export class GetIntegrationConversationMessagesHandler implements IQueryHandler<
  GetIntegrationConversationMessagesQuery,
  IntegrationConversationMessagePage
> {
  constructor(
    private readonly conversationIntegrationRepository: ConversationIntegrationRepositoryPort,
  ) {}

  async execute(
    query: GetIntegrationConversationMessagesQuery,
  ): Promise<IntegrationConversationMessagePage> {
    const { conversationId, anchorMessageId } = query;

    const conversationExists =
      await this.conversationIntegrationRepository.conversationExists(
        conversationId,
      );

    if (!conversationExists) {
      throw new ConversationNotFoundException(conversationId);
    }

    let pagination = query.pagination;
    let resolvedAnchorMessageId: string | null = null;

    if (anchorMessageId) {
      const anchor =
        await this.conversationIntegrationRepository.findMessageInConversation(
          conversationId,
          anchorMessageId,
        );

      if (!anchor) {
        throw new MessageNotFoundException(anchorMessageId);
      }

      const newerMessages =
        await this.conversationIntegrationRepository.countMessagesNewerThan(
          conversationId,
          anchor,
        );

      const page = Math.floor(newerMessages / pagination.limit) + 1;
      pagination = {
        ...pagination,
        page,
        offset: (page - 1) * pagination.limit,
      };
      resolvedAnchorMessageId = anchor.id;
    }

    const result =
      await this.conversationIntegrationRepository.getConversationMessagePage(
        conversationId,
        pagination,
      );

    return {
      data: result.data,
      meta: {
        ...result.meta,
        anchorMessageId: resolvedAnchorMessageId,
      },
    };
  }
}
