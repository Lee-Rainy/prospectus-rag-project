import { Test, TestingModule } from '@nestjs/testing';
import { DocumentBlockService } from './document-block.service';
import { Document } from '@langchain/core/documents';
import { ChunkType } from './chunk.types';

describe('DocumentBlockService', () => {
  let service: DocumentBlockService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DocumentBlockService],
    }).compile();

    service = module.get<DocumentBlockService>(DocumentBlockService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('普通文本识别为 TEXT', () => {
    const blocks = service.toBlocks([
      new Document({
        pageContent: '这是招标公告正文内容。',
        metadata: { documentIndex: 0 },
      }),
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe(ChunkType.TEXT);
  });

  it('Markdown 表格识别为 TABLE', () => {
    const table = [
      '| 序号 | 名称 | 金额 |',
      '| --- | --- | --- |',
      '| 1 | A | 100 |',
      '| 2 | B | 200 |',
    ].join('\n');

    const blocks = service.toBlocks([
      new Document({ pageContent: table, metadata: { documentIndex: 0 } }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TABLE);
    expect(blocks[0].content).toBe(table);
  });

  it('HTML 表格识别为 TABLE', () => {
    const html =
      '<table><tr><th>名称</th></tr><tr><td>A</td></tr></table>';

    const blocks = service.toBlocks([
      new Document({ pageContent: html, metadata: { documentIndex: 0 } }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TABLE);
  });

  it('空格/制表符对齐的纯文本表格识别为 TABLE 并转为 Markdown', () => {
    const table = [
      '项目名称\t单位\t数量',
      '服务器\t台\t10',
      '交换机\t台\t20',
    ].join('\n');

    const blocks = service.toBlocks([
      new Document({ pageContent: table, metadata: { documentIndex: 0 } }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TABLE);
    expect(blocks[0].content).toContain('|');
    expect(blocks[0].content).toContain('---');
  });

  it('普通多行正文不误判为表格', () => {
    const text = [
      '本项目为公开招标，欢迎具备资质的企业参与投标。',
      '投标人应具有独立法人资格，财务状况良好。',
      '本项目不接受联合体投标。',
    ].join('\n');

    const blocks = service.toBlocks([
      new Document({ pageContent: text, metadata: { documentIndex: 0 } }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TEXT);
  });

  it('空文档被过滤', () => {
    const blocks = service.toBlocks([
      new Document({ pageContent: '   ', metadata: { documentIndex: 0 } }),
      new Document({ pageContent: '有效文本', metadata: { documentIndex: 1 } }),
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0].content).toBe('有效文本');
  });

  it('metadata 透传', () => {
    const blocks = service.toBlocks([
      new Document({
        pageContent: '文本',
        metadata: { source: 'a.pdf', documentIndex: 0 },
      }),
    ]);

    expect(blocks[0].metadata).toEqual({ source: 'a.pdf', documentIndex: 0 });
  });

  it('信任 metadata.type 标记为 table', () => {
    const blocks = service.toBlocks([
      new Document({
        pageContent: '这不是标准表格的文本',
        metadata: { type: 'table', page: 1 },
      }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TABLE);
  });

  it('信任 metadata.type 标记为 text', () => {
    const blocks = service.toBlocks([
      new Document({
        pageContent: '| A | B |\n| --- | --- |\n| 1 | 2 |',
        metadata: { type: 'text', page: 1 },
      }),
    ]);

    expect(blocks[0].type).toBe(ChunkType.TEXT);
  });
});
