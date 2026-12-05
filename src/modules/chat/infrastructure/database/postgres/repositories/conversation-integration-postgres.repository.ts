import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DatabaseType } from '@infrastructure/database/database-type.enum';
import {
  PaginatedResult,
  PaginationOptions,
} from '@common/pagination/pagination.interface';
import { PaginationHelper } from '@common/pagination/pagination.helper';
import { MessageReadDto } from '@modules/chat/application/dtos/message-read.dto';
import {
  ConversationMessageAnchor,
  MessageSearchHitReadDto,
} from '@modules/chat/application/dtos/conversation-integration-read.dto';
import { ConversationIntegrationRepositoryPort } from '@modules/chat/application/ports/conversation-integration-repository.port';
import { ConversationType } from '@modules/chat/domain/enums/conversation-type.enum';
import { Conversation } from '@modules/chat/infrastructure/database/postgres/entities/conversation.entity';
import { Message } from '@modules/chat/infrastructure/database/postgres/entities/message.entity';

const SNIPPET_CONTEXT_BEFORE = 60;
const SNIPPET_CONTEXT_AFTER = 100;

@Injectable()
export class ConversationIntegrationPostgresRepository implements ConversationIntegrationRepositoryPort {
  constructor(
    @InjectDataSource(DatabaseType.POSTGRES)
    private readonly dataSource: DataSource,
  ) {}

  async searchMessages(
    search: string,
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    const term = search.trim();
    const pattern = `%${this.escapeLikePattern(term)}%`;
    const messageRepository = this.dataSource.getRepository(Message);

    // Search is limited to direct conversations, so the count query joins
    // chat.conversations as well. The partial pg_trgm GIN index still filters
    // the message text before the join.
    const total = await messageRepository
      .createQueryBuilder('message')
      // Soft-deleted conversations remain searchable for moderation.
      .withDeleted()
      .innerJoin('message.conversation', 'conversation')
      .where('message.deleted_at IS NULL')
      .andWhere('conversation.type = :conversationType', {
        conversationType: ConversationType.DIRECT,
      })
      .andWhere(`message.text ILIKE :pattern ESCAPE '\\'`, { pattern })
      .getCount();

    if (total === 0) {
      return PaginationHelper.createResult([], total, pagination);
    }

    const messages = await messageRepository
      .createQueryBuilder('message')
      // Keep messages attributable even after the sender membership was
      // soft-deleted. Soft-deleted messages are excluded explicitly below.
      .withDeleted()
      .innerJoinAndSelect('message.sender', 'sender')
      // The conversation is joined only to enforce the DIRECT filter; its
      // columns are not part of the search response.
      .innerJoin('message.conversation', 'conversation')
      .where('message.deleted_at IS NULL')
      .andWhere('conversation.type = :conversationType', {
        conversationType: ConversationType.DIRECT,
      })
      .andWhere(`message.text ILIKE :pattern ESCAPE '\\'`, { pattern })
      .orderBy('message.created_at', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .offset(pagination.offset)
      .limit(pagination.limit)
      .getMany();

    const data: MessageSearchHitReadDto[] = messages.map((message) => ({
      id: message.id,
      conversationId: message.conversation_id,
      senderId: message.sender ? message.sender.user_id : message.sender_id,
      snippet: this.buildSnippet(message.text, term),
      createdAt: message.created_at.toISOString(),
    }));

    return PaginationHelper.createResult(data, total, pagination);
  }

  async getDirectConversationList(
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageSearchHitReadDto>> {
    const totalRows = await this.dataSource.query<Array<{ total: number }>>(
      `SELECT COUNT(*)::int AS "total"
       FROM "chat"."conversations" conversation
       WHERE conversation."type" = $1
         AND conversation."deleted_at" IS NULL
         AND EXISTS (
           SELECT 1
           FROM "chat"."messages" message
           WHERE message."conversation_id" = conversation."id"
             AND message."deleted_at" IS NULL
         )`,
      [ConversationType.DIRECT],
    );
    const total = Number(totalRows[0]?.total ?? 0);

    if (total === 0) {
      return PaginationHelper.createResult([], total, pagination);
    }

    // Pick the latest non-deleted message per conversation with a LATERAL
    // join, then order conversations by that message. The partial
    // (conversation_id, created_at DESC, id DESC) index backs each lookup.
    const rows = await this.dataSource.query<
      Array<{
        conversationId: string;
        messageId: string;
        senderId: string;
        messageText: string;
        messageCreatedAt: Date;
      }>
    >(
      `SELECT
         conversation."id" AS "conversationId",
         latest_message."id" AS "messageId",
         COALESCE(sender."user_id", latest_message."sender_id"::text) AS "senderId",
         latest_message."text" AS "messageText",
         latest_message."created_at" AS "messageCreatedAt"
       FROM "chat"."conversations" conversation
       JOIN LATERAL (
         SELECT message."id", message."text", message."sender_id", message."created_at"
         FROM "chat"."messages" message
         WHERE message."conversation_id" = conversation."id"
           AND message."deleted_at" IS NULL
         ORDER BY message."created_at" DESC, message."id" DESC
         LIMIT 1
       ) latest_message ON TRUE
       LEFT JOIN "chat"."conversation_members" sender
         ON sender."id" = latest_message."sender_id"
       WHERE conversation."type" = $1
         AND conversation."deleted_at" IS NULL
       ORDER BY latest_message."created_at" DESC, latest_message."id" DESC
       OFFSET $2 LIMIT $3`,
      [ConversationType.DIRECT, pagination.offset, pagination.limit],
    );

    const data: MessageSearchHitReadDto[] = rows.map((row) => ({
      id: row.messageId,
      conversationId: row.conversationId,
      senderId: row.senderId,
      snippet: this.buildPreview(row.messageText),
      createdAt: new Date(row.messageCreatedAt).toISOString(),
    }));

    return PaginationHelper.createResult(data, total, pagination);
  }

  async conversationExists(conversationId: string): Promise<boolean> {
    return (
      this.dataSource
        .getRepository(Conversation)
        .createQueryBuilder('conversation')
        // Admin moderation can still inspect a soft-deleted conversation.
        .withDeleted()
        .where('conversation.id = :conversationId', { conversationId })
        .getExists()
    );
  }

  async findMessageInConversation(
    conversationId: string,
    messageId: string,
  ): Promise<ConversationMessageAnchor | null> {
    const message = await this.dataSource
      .getRepository(Message)
      .createQueryBuilder('message')
      .withDeleted()
      .select(['message.id', 'message.created_at'])
      .where('message.id = :messageId', { messageId })
      .andWhere('message.conversation_id = :conversationId', { conversationId })
      .andWhere('message.deleted_at IS NULL')
      .getOne();

    return message ? { id: message.id, createdAt: message.created_at } : null;
  }

  async countMessagesNewerThan(
    conversationId: string,
    anchor: ConversationMessageAnchor,
  ): Promise<number> {
    return this.dataSource
      .getRepository(Message)
      .createQueryBuilder('message')
      .where('message.conversation_id = :conversationId', { conversationId })
      .andWhere('message.deleted_at IS NULL')
      .andWhere(
        '(message.created_at > :createdAt OR (message.created_at = :createdAt AND message.id > :id))',
        { createdAt: anchor.createdAt, id: anchor.id },
      )
      .getCount();
  }

  async getConversationMessagePage(
    conversationId: string,
    pagination: PaginationOptions,
  ): Promise<PaginatedResult<MessageReadDto>> {
    const messageRepository = this.dataSource.getRepository(Message);

    const total = await messageRepository
      .createQueryBuilder('message')
      .where('message.conversation_id = :conversationId', { conversationId })
      .andWhere('message.deleted_at IS NULL')
      .getCount();

    const messages = await messageRepository
      .createQueryBuilder('message')
      // Include soft-deleted conversation members so messages remain
      // attributable after a participant leaves.
      .withDeleted()
      .innerJoinAndSelect('message.sender', 'sender')
      .where('message.conversation_id = :conversationId', { conversationId })
      .andWhere('message.deleted_at IS NULL')
      .orderBy('message.created_at', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .offset(pagination.offset)
      .limit(pagination.limit)
      .getMany();

    const data: MessageReadDto[] = messages.map((message) => ({
      id: message.id,
      text: message.text,
      type: message.type,
      senderId: message.sender ? message.sender.user_id : message.sender_id,
      createdAt: message.created_at.toISOString(),
    }));

    return PaginationHelper.createResult(data, total, pagination);
  }

  private escapeLikePattern(value: string): string {
    // Escape ILIKE metacharacters so a search for "100%" or "foo_bar" is
    // treated as literal text instead of a wildcard pattern.
    return value.replace(/[\\%_]/g, '\\$&');
  }

  private buildPreview(text: string): string {
    const maxLength = SNIPPET_CONTEXT_BEFORE + SNIPPET_CONTEXT_AFTER;
    return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
  }

  private buildSnippet(text: string, term: string): string {
    const matchIndex = text.toLowerCase().indexOf(term.toLowerCase());

    if (matchIndex === -1) {
      const maxLength = SNIPPET_CONTEXT_BEFORE + SNIPPET_CONTEXT_AFTER;
      return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
    }

    const start = Math.max(0, matchIndex - SNIPPET_CONTEXT_BEFORE);
    const end = Math.min(
      text.length,
      matchIndex + term.length + SNIPPET_CONTEXT_AFTER,
    );

    return `${start > 0 ? '…' : ''}${text.slice(start, end)}${
      end < text.length ? '…' : ''
    }`;
  }
}
