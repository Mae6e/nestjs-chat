import { PaginationOptions } from '@common/pagination/pagination.interface';

export class GetIntegrationConversationListQuery {
  constructor(public readonly pagination: PaginationOptions) {}
}
