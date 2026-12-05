import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '@modules/chat/domain/enums/chat-type.enum';
import { IntegrationPaginationQueryDto } from '@modules/chat/presentation/http/dtos/integration-pagination.dto';
import { IntegrationPaginationMetaDto } from '@modules/chat/presentation/http/dtos/report-integration.dto';

export class SearchIntegrationMessagesQueryDto extends IntegrationPaginationQueryDto {
  @ApiProperty({
    description:
      'Case-insensitive message text search. Must be at least 2 characters; the pg_trgm GIN index is most effective from 3 characters up.',
    example: 'invoice',
    minLength: 2,
    maxLength: 100,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  search: string;
}

export class GetIntegrationConversationMessagesQueryDto extends IntegrationPaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Message ID to open the conversation at. When provided, the page containing the message is returned and `meta.anchorMessageId` is set; it takes precedence over `page`.',
    format: 'uuid',
  })
  @IsOptional()
  @IsUUID()
  anchorMessageId?: string;
}

export class IntegrationMessageSearchHitDto {
  @ApiProperty({ description: 'Message ID.' })
  id: string;

  @ApiProperty({ description: 'Conversation ID the message belongs to.' })
  conversationId: string;

  @ApiProperty({ description: 'Platform user ID of the message sender.' })
  senderId: string;

  @ApiProperty({
    description: 'Message excerpt around the matched term.',
    example: '…the invoice was sent yesterday…',
  })
  snippet: string;

  @ApiProperty()
  createdAt: string;
}

export class IntegrationConversationMessageDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  text: string;

  @ApiProperty({ enum: MessageType })
  type: string;

  @ApiProperty({
    description: 'Platform user ID of the message sender.',
  })
  senderId: string;

  @ApiProperty()
  createdAt: string;
}

export class IntegrationConversationMessagesMetaDto extends IntegrationPaginationMetaDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      'Message ID the returned page was anchored to, or null when no anchor was requested.',
  })
  anchorMessageId: string | null;
}

export class IntegrationMessageSearchBaseResponseDto {
  @ApiProperty({ example: true })
  succeed: boolean;

  @ApiProperty({ example: 'Messages retrieved successfully' })
  message: string;

  @ApiProperty({ type: [IntegrationMessageSearchHitDto] })
  data: IntegrationMessageSearchHitDto[];

  @ApiProperty({ type: IntegrationPaginationMetaDto })
  meta: IntegrationPaginationMetaDto;
}

export class IntegrationConversationListBaseResponseDto {
  @ApiProperty({ example: true })
  succeed: boolean;

  @ApiProperty({ example: 'Conversations retrieved successfully' })
  message: string;

  @ApiProperty({
    type: [IntegrationMessageSearchHitDto],
    description:
      'One message-search hit per conversation, describing its latest message.',
  })
  data: IntegrationMessageSearchHitDto[];

  @ApiProperty({ type: IntegrationPaginationMetaDto })
  meta: IntegrationPaginationMetaDto;
}

export class IntegrationConversationMessagesBaseResponseDto {
  @ApiProperty({ example: true })
  succeed: boolean;

  @ApiProperty({ example: 'Conversation messages retrieved successfully' })
  message: string;

  @ApiProperty({ type: [IntegrationConversationMessageDto] })
  data: IntegrationConversationMessageDto[];

  @ApiProperty({ type: IntegrationConversationMessagesMetaDto })
  meta: IntegrationConversationMessagesMetaDto;
}
