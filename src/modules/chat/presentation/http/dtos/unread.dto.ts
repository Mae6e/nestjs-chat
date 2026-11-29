import { ApiProperty } from '@nestjs/swagger';

export class HasUnreadMessagesResponse {
  @ApiProperty({
    description:
      'Whether the current user has at least one unread message in any active conversation.',
    example: true,
  })
  hasUnread: boolean;
}

export class UnreadCountResponse {
  @ApiProperty({
    description:
      "Total number of unread messages across the current user's active direct conversations.",
    example: 12,
  })
  total: number;
}
