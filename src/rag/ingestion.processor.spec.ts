import { Document } from '@langchain/core/documents';
import { IngestionProcessor } from './ingestion.processor';

jest.mock('./chunk.service', () => ({ ChunkService: class {} }));

describe('IngestionProcessor (Drizzle)', () => {
  it('runs ingestion and persists processing states', async () => {
    const states: unknown[] = [];
    const db = {
      query: {
        documents: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'doc1',
            source: 'a.pdf',
            filePath: 'a.pdf',
            mimeType: 'application/pdf',
            fileSize: 10,
          }),
        },
      },
      update: jest.fn(() => ({
        set: (value: unknown) => ({
          where: async () => {
            states.push(value);
          },
        }),
      })),
    };
    const parsed = new Document({ pageContent: 'valid content', metadata: {} });
    const parser = {
      parse: jest.fn().mockResolvedValue({ documents: [parsed] }),
    };
    const blocks = {
      toBlocks: jest
        .fn()
        .mockReturnValue([
          { content: 'valid content', metadata: {}, type: 'TEXT' },
        ]),
    };
    const normalize = {
      normalizeDocument: jest.fn((doc) => doc),
      qualityCheck: jest.fn(() => ({ valid: true })),
    };
    const chunk = {
      chunkDocuments: jest
        .fn()
        .mockResolvedValue([{ content: 'chunk', metadata: {} }]),
    };
    const vectors = { indexDocument: jest.fn().mockResolvedValue(undefined) };
    const processor = new IngestionProcessor(
      parser as never,
      blocks as never,
      normalize as never,
      chunk as never,
      vectors as never,
      db as never,
    );

    await expect(
      processor.process({ data: { documentId: 'doc1' } } as never),
    ).resolves.toEqual({ chunkCount: 1 });
    expect(states).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'PROCESSING' }),
        expect.objectContaining({ status: 'COMPLETED' }),
      ]),
    );
    expect(vectors.indexDocument).toHaveBeenCalledWith(
      'doc1',
      'a.pdf',
      expect.any(Array),
    );
  });
});
