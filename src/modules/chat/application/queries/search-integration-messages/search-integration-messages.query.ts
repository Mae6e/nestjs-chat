import { PaginationOptions } from '@common/pagination/pagination.interface';

export class SearchIntegrationMessagesQuery {
  constructor(
    public readonly search: string,
    public readonly pagination: PaginationOptions,
  ) {}
}
