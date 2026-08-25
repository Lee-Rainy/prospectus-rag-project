import { VectorStoreService } from './vector-store.service';

describe('VectorStoreService (Drizzle)', () => {
  it('replaces a document chunks in one transaction', async () => {
    const where = jest.fn().mockResolvedValue(undefined);
    const values = jest.fn().mockResolvedValue(undefined);
    const tx = {
      delete: jest.fn(() => ({ where })),
      insert: jest.fn(() => ({ values })),
    };
    const db = { transaction: jest.fn((callback) => callback(tx)) };
    const embeddings = {
      embedDocuments: jest.fn().mockResolvedValue([[0.1, 0.2]]),
    };
    const service = new VectorStoreService(db as never, embeddings as never);

    await service.indexDocument('doc1', 'a.pdf', [
      { content: 'chunk', metadata: { page: 1 } },
    ]);
    expect(tx.delete).toHaveBeenCalled();
    expect(values).toHaveBeenCalledWith([
      expect.objectContaining({ documentId: 'doc1', embedding: [0.1, 0.2] }),
    ]);
  });

  it('validates embedding count', async () => {
    const db = { transaction: jest.fn() };
    const embeddings = { embedDocuments: jest.fn().mockResolvedValue([]) };
    const service = new VectorStoreService(db as never, embeddings as never);
    await expect(
      service.indexDocument('doc1', 'a.pdf', [{ content: 'chunk' }]),
    ).rejects.toThrow('数量与 chunk 数量不一致');
  });
});
