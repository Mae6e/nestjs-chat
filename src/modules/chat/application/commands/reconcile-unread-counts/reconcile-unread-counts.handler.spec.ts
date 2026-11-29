import { Test, TestingModule } from '@nestjs/testing';
import { ConversationRepositoryPort } from '@modules/chat/application/ports/conversation-repository.port';
import { ReconcileUnreadCountsHandler } from './reconcile-unread-counts.handler';

describe('ReconcileUnreadCountsHandler', () => {
  let handler: ReconcileUnreadCountsHandler;
  let commandRepo: jest.Mocked<ConversationRepositoryPort>;

  beforeEach(async () => {
    commandRepo = {
      reconcileUnreadCounts: jest.fn(),
    } as unknown as jest.Mocked<ConversationRepositoryPort>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReconcileUnreadCountsHandler,
        { provide: ConversationRepositoryPort, useValue: commandRepo },
      ],
    }).compile();

    handler = module.get<ReconcileUnreadCountsHandler>(
      ReconcileUnreadCountsHandler,
    );
  });

  it('should return the number of corrected rows', async () => {
    commandRepo.reconcileUnreadCounts.mockResolvedValue(3);

    const result = await handler.execute();

    expect(result).toBe(3);
    expect(commandRepo.reconcileUnreadCounts).toHaveBeenCalledTimes(1);
  });
});
