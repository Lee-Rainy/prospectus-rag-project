import { Test, TestingModule } from '@nestjs/testing';
import { SemanticChunker, TableChunker } from '@chonkiejs/core';
import { ChunkService } from './chunk.service';
import { EmbeddingService } from './embedding.service';
import { ChunkType } from './chunk.types';
import { DocumentBlock } from './document-block.types';

jest.mock('@chonkiejs/core', () => ({
  SemanticChunker: { create: jest.fn() },
  TableChunker: { create: jest.fn() },
}));

const makeChunk = (text: string) => ({
  text,
  tokenCount: text.length,
  startIndex: 0,
  endIndex: text.length,
});

describe('ChunkService', () => {
  let service: ChunkService;
  let embeddingService: { embedDocuments: jest.Mock };

  beforeEach(async () => {
    jest.clearAllMocks();

    const semanticCreate = jest.mocked(SemanticChunker.create);
    const tableCreate = jest.mocked(TableChunker.create);

    semanticCreate.mockResolvedValue({
      chunk: jest.fn(async (text: string) => [makeChunk(text)]),
    } as unknown as SemanticChunker);

    tableCreate.mockResolvedValue({
      chunk: jest.fn((text: string) => [makeChunk(text)]),
    } as unknown as TableChunker);

    embeddingService = {
      embedDocuments: jest.fn(async (texts: string[]) =>
        texts.map(() => [0.1, 0.2, 0.3]),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChunkService,
        { provide: EmbeddingService, useValue: embeddingService },
      ],
    }).compile();

    service = module.get<ChunkService>(ChunkService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('TABLE 块走 tableChunker 并合并来源 metadata', async () => {
    const block: DocumentBlock = {
      content: ['| 项目 | 金额 |', '| --- | --- |', '| A | 1 |'].join('\n'),
      type: ChunkType.TABLE,
      metadata: { source: 'x.pdf', fileType: 'pdf', documentIndex: 0 },
    };

    const chunks = await service.chunkDocuments([block]);

    expect(jest.mocked(TableChunker.create)).toHaveBeenCalled();
    expect(jest.mocked(SemanticChunker.create)).not.toHaveBeenCalled();
    expect(chunks).toHaveLength(1);
    expect(chunks[0].type).toBe(ChunkType.TABLE);
    expect(chunks[0].metadata).toMatchObject({
      source: 'x.pdf',
      fileType: 'pdf',
      isTable: true,
      chunkIndex: 0,
      chunker: 'chonkie-table',
    });
  });

  it('TEXT 块走 semanticChunker 并合并来源 metadata', async () => {
    const block: DocumentBlock = {
      content: '公司主要从事半导体业务。公司产品远销海外市场。',
      type: ChunkType.TEXT,
      metadata: { source: 'a.txt', documentIndex: 0 },
    };

    const chunks = await service.chunkDocuments([block]);

    expect(jest.mocked(SemanticChunker.create)).toHaveBeenCalled();
    expect(chunks).toHaveLength(1);
    expect(chunks[0].type).toBe(ChunkType.TEXT);
    expect(chunks[0].metadata).toMatchObject({
      source: 'a.txt',
      isTable: false,
      chunkIndex: 0,
      chunker: 'chonkie-semantic',
    });
  });

  it('多个块时 chunkIndex 全局连续', async () => {
    const blocks: DocumentBlock[] = [
      { content: '这是普通文本内容。', type: ChunkType.TEXT, metadata: { documentIndex: 0 } },
      {
        content: ['| A | B |', '| --- | --- |', '| 1 | 2 |'].join('\n'),
        type: ChunkType.TABLE,
        metadata: { documentIndex: 1 },
      },
    ];

    const chunks = await service.chunkDocuments(blocks);

    expect(chunks.map((c) => c.metadata.chunkIndex)).toEqual([0, 1]);
  });
});
