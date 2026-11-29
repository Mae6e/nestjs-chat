import { Test, TestingModule } from '@nestjs/testing';
import { ConversationReadRepositoryPort } from '@modules/chat/application/ports/conversation-read-repository.port';
import { GetUnreadCountHandler } from './get-unread-count.handler';
import { GetUnreadCountQuery } from './get-unread-count.query';

describe('GetUnreadCountHandler', () => {
  let handler: GetUnreadCountHandler;
  let queryRepo: jest.Mocked<ConversationReadRepositoryPort>;

  beforeEach(async () => {
    queryRepo = {
      countUnreadDirectMessages: jest.fn(),
    } as unknown as jest.Mocked<ConversationReadRepositoryPort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GetUnreadCountHandler,
        { provide: ConversationReadRepositoryPort, useValue: queryRepo },
      ],
    }).compile();

    handler = module.get<GetUnreadCountHandler>(GetUnreadCountHandler);
  });

  it('should return the total unread direct message count', async () => {
    queryRepo.countUnreadDirectMessages.mockResolvedValue(7);

    const result = await handler.execute(new GetUnreadCountQuery('user-1'));

    expect(result).toBe(7);
    expect(queryRepo.countUnreadDirectMessages).toHaveBeenCalledWith('user-1');
  });

  it('should return 0 when there is nothing unread', async () => {
    queryRepo.countUnreadDirectMessages.mockResolvedValue(0);

    const result = await handler.execute(new GetUnreadCountQuery('user-1'));

    expect(result).toBe(0);
  });
});
