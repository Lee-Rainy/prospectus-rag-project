import { IngestionService } from './ingestion.service';

describe('IngestionService (Drizzle)', () => {
  const fileStorage = { save: jest.fn() };
  const queue = { add: jest.fn() };
  const findFirst = jest.fn();
  const db = { query: { documents: { findFirst } } };

  beforeEach(() => jest.clearAllMocks());

  it('skips an already completed document', async () => {
    fileStorage.save.mockResolvedValue({
      contentHash: 'hash1',
      filePath: 'a.pdf',
      size: 10,
    });
    findFirst.mockResolvedValue({
      id: 'doc1',
      source: 'a.pdf',
      contentHash: 'hash1',
      filePath: 'a.pdf',
      mimeType: 'application/pdf',
      fileSize: 10,
      version: 1,
      status: 'COMPLETED',
    });
    const service = new IngestionService(
      fileStorage as never,
      db as never,
      queue as never,
    );
    await expect(
      service.enqueue({ originalname: 'a.pdf' } as Express.Multer.File),
    ).resolves.toMatchObject({
      documentId: 'doc1',
      status: 'SKIPPED',
    });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('rejects an empty upload', async () => {
    const service = new IngestionService(
      fileStorage as never,
      db as never,
      queue as never,
    );
    await expect(service.enqueue(undefined as never)).rejects.toThrow(
      '没有检测到上传文件',
    );
  });
});
