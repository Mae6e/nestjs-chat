import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PaginatedResult } from '@common/pagination/pagination.interface';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { ResponseMessage } from '@common/http/decorators/response-message.decorator';
import {
  IntegrationConversationMessagePage,
  MessageSearchHitReadDto,
} from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { GetIntegrationConversationListQuery } from '@modules/chat/application/queries/get-integration-conversation-list/get-integration-conversation-list.query';
import { GetIntegrationConversationMessagesQuery } from '@modules/chat/application/queries/get-integration-conversation-messages/get-integration-conversation-messages.query';
import { SearchIntegrationMessagesQuery } from '@modules/chat/application/queries/search-integration-messages/search-integration-messages.query';
import { ChatIntegrationScope } from '@modules/chat/application/ports/chat-integration-auth.port';
import { IntegrationPaginationQueryDto } from '@modules/chat/presentation/http/dtos/integration-pagination.dto';
import {
  GetIntegrationConversationMessagesQueryDto,
  IntegrationConversationListBaseResponseDto,
  IntegrationConversationMessagesBaseResponseDto,
  IntegrationMessageSearchBaseResponseDto,
  SearchIntegrationMessagesQueryDto,
} from '@modules/chat/presentation/http/dtos/conversation-integration.dto';
import { RequireIntegrationScopes } from '@modules/chat/presentation/http/decorators/require-integration-scopes.decorator';
import { ChatIntegrationGuard } from '@modules/chat/presentation/http/guards/chat-integration.guard';
import { IntegrationScopeGuard } from '@modules/chat/presentation/http/guards/integration-scope.guard';

@Controller('/v1/chat/integration')
@ApiTags('Chat Integration')
@ApiBearerAuth('Token')
@UseGuards(ChatIntegrationGuard, IntegrationScopeGuard)
@RequireIntegrationScopes(ChatIntegrationScope.MESSAGES_READ)
@ApiUnauthorizedResponse({
  description: 'Missing or invalid service integration token',
})
@ApiForbiddenResponse({ description: 'chat.messages.read scope is required' })
export class ChatConversationIntegrationController {
  constructor(private readonly queryBus: QueryBus) {}

  @ApiOperation({
    summary: 'List direct conversations by latest activity',
    description:
      'Returns direct conversations that have at least one non-deleted message, ordered by newest activity first. Each item is a message-search hit describing the conversation’s latest message. Group conversations are excluded.',
  })
  @ApiOkResponse({ type: IntegrationConversationListBaseResponseDto })
  @ResponseMessage('Conversations retrieved successfully')
  @Get('conversations')
  async getConversations(
    @Query() query: IntegrationPaginationQueryDto,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    const pagination = PaginationHelper.parse(query.page, query.pageSize);

    return this.queryBus.execute(
      new GetIntegrationConversationListQuery(pagination),
    );
  }

  @ApiOperation({
    summary: 'Search chat messages',
    description:
      'Returns a paginated list of non-deleted direct-conversation messages whose text matches the search term. Group conversations are excluded. Matching is case-insensitive and uses PostgreSQL `ILIKE` backed by a `pg_trgm` GIN index. Each hit contains the message ID, conversation ID, sender, and a snippet around the match. Use the message ID as `anchorMessageId` on the conversation messages endpoint to open the conversation at that message.',
  })
  @ApiOkResponse({ type: IntegrationMessageSearchBaseResponseDto })
  @ResponseMessage('Messages retrieved successfully')
  @Get('messages/search')
  async searchMessages(
    @Query() query: SearchIntegrationMessagesQueryDto,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    const pagination = PaginationHelper.parse(query.page, query.pageSize);

    return this.queryBus.execute(
      new SearchIntegrationMessagesQuery(query.search.trim(), pagination),
    );
  }

  @ApiOperation({
    summary: 'Get conversation messages, optionally anchored to a message',
    description:
      'Returns the conversation message history, newest first. When `anchorMessageId` is provided, the page containing that message is returned (it takes precedence over `page`) and `meta.anchorMessageId` echoes the message to highlight. Only non-deleted messages are returned.',
  })
  @ApiParam({ name: 'conversationId', description: 'UUIDv7 conversation ID' })
  @ApiOkResponse({ type: IntegrationConversationMessagesBaseResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversation or anchor message does not exist',
  })
  @ResponseMessage('Conversation messages retrieved successfully')
  @Get('conversations/:conversationId/messages')
  async getConversationMessages(
    @Param('conversationId', new ParseUUIDPipe({ version: '7' }))
    conversationId: string,
    @Query() query: GetIntegrationConversationMessagesQueryDto,
  ): Promise<IntegrationConversationMessagePage> {
    const pagination = PaginationHelper.parse(query.page, query.pageSize);

    return this.queryBus.execute(
      new GetIntegrationConversationMessagesQuery(
        conversationId,
        pagination,
        query.anchorMessageId,
      ),
    );
  }
}
