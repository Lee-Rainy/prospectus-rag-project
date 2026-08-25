import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ParserFileType, ParserResult, ParseInput } from './parser.types';
import { extname } from 'path';
import { promises as fs } from 'fs';
import { DocxLoader } from '@langchain/community/document_loaders/fs/docx';
import { CSVLoader } from '@langchain/community/document_loaders/fs/csv';
// import { TextLoader } from '@langchain/classic/document_loaders/fs/text';
import { Document } from '@langchain/core/documents';
import { PDFParse } from 'pdf-parse';

@Injectable()
export class ParserService {
  private readonly logger = new Logger(ParserService.name);
  private readonly mimeTypeMap = {
    'application/pdf': ParserFileType.PDF,
    'text/plain': ParserFileType.TXT,
    'text/markdown': ParserFileType.MARKDOWN,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      ParserFileType.DOCX,
    'text/csv': ParserFileType.CSV,
    'application/json': ParserFileType.JSON,
  };

  private getFileType(originalname: string, mimetype: string): ParserFileType {
    /**
     * 优先使用 MIME 类型。
     */
    const mimeType = this.mimeTypeMap[mimetype];

    if (mimeType) {
      return mimeType;
    }

    const extension = extname(originalname).toLowerCase();

    switch (extension) {
      case '.pdf':
        return ParserFileType.PDF;

      case '.txt':
        return ParserFileType.TXT;

      case '.md':
        return ParserFileType.MARKDOWN;

      case '.docx':
        return ParserFileType.DOCX;

      case '.csv':
        return ParserFileType.CSV;

      case '.json':
        return ParserFileType.JSON;

      default:
        throw new BadRequestException(`不支持的文件类型: ${extension}`);
    }
  }

  private async parseJson(filePath: string): Promise<Document[]> {
    /**
     * 读取 JSON 文件。
     */
    const content = await fs.readFile(filePath, 'utf-8');

    try {
      const json = JSON.parse(content);

      const formatted = JSON.stringify(json, null, 2);

      return [
        new Document({
          pageContent: formatted,
          metadata: {
            type: 'json',
          },
        }),
      ];
    } catch {
      throw new BadRequestException('JSON 文件格式错误');
    }
  }

  private async loadDocuments(fileType: ParserFileType, filePath: string) {
    switch (fileType) {
      case ParserFileType.PDF: {
        const parser = new PDFParse({ url: filePath });

        const textResult = await parser.getText();
        const tableResult = await parser.getTable();
        const pageCount = Math.max(
          textResult.pages?.length ?? 0,
          tableResult.pages?.length ?? 0,
        );

        const documents: Document[] = [];

        for (let page = 1; page <= pageCount; page++) {
          // 文本按页拆分，对齐 PDFLoader 的 splitPages 行为
          const pageText = textResult.getPageText(page);

          if (pageText.trim()) {
            documents.push(
              new Document({
                pageContent: pageText,
                metadata: { page, type: 'text' },
              }),
            );
          }

          // 该页的表格单独抽成 Markdown 表格 Document
          const pageTables =
            tableResult.pages.find((item) => item.num === page)?.tables ?? [];

          for (const table of pageTables) {
            const markdown = this.tableArrayToMarkdown(table);

            if (markdown) {
              documents.push(
                new Document({
                  pageContent: markdown,
                  metadata: { page, type: 'table' },
                }),
              );
            }
          }
        }

        // for (let i = 0; i < tableResult.pages.length; i++) {
        //   const page = tableResult.pages[i].num;
        //   const pageTables = tableResult.pages[i].tables;
        //   this.logger.debug(`Page ${page} has ${pageTables.length} tables.`);
        //   pageTables.forEach((table) => {
        //     this.logger.debug(
        //       `Adding table from page ${page}: ${JSON.stringify(table)}`,
        //     );
        //     documents.push({
        //       pageContent: JSON.stringify(table),
        //       metadata: { page, type: 'table' },
        //     });
        //   });
        // }

        return documents;
      }

      case ParserFileType.CSV: {
        const loader = new CSVLoader(filePath);
        return loader.load();
      }

      case ParserFileType.JSON: {
        return this.parseJson(filePath);
      }

      default:
        throw new BadRequestException(`不支持该文件类型: ${fileType}`);
    }
  }

  /**
   * 将 pdf-parse 提取出的二维表格数组转换为 Markdown 表格。
   *
   * 第一行作为表头；列数取所有行的最大值，不足的列用空字符串补齐。
   */
  private tableArrayToMarkdown(table: Array<Array<string>>): string {
    const rows = table.filter((row) => row.some((cell) => cell.trim()));

    if (rows.length === 0) {
      return '';
    }

    const colCount = Math.max(...rows.map((row) => row.length));

    const formatRow = (row: Array<string>): string => {
      const cells = Array.from(
        { length: colCount },
        (_, index) => row[index]?.trim() ?? '',
      );

      return `| ${cells.join(' | ')} |`;
    };

    const mdRows = rows.map(formatRow);
    const separator = `| ${Array(colCount).fill('---').join(' | ')} |`;

    return [mdRows[0], separator, ...mdRows.slice(1)].join('\n');
  }

  private processMetadata(
    documents: Document[],
    input: ParseInput,
    fileType: ParserFileType,
  ): Document[] {
    return documents.map((document, index) => {
      return new Document({
        pageContent: document.pageContent,
        metadata: {
          ...document.metadata,
          source: input.originalname,
          fileType,
          mimetype: input.mimetype,
          fileSize: input.size,
          documentIndex: index,
        },
      });
    });
  }

  async parse(input: ParseInput): Promise<ParserResult> {
    if (!input) {
      throw new BadRequestException('没有检测到上传文件');
    }

    if (!input.filePath) {
      throw new BadRequestException('文件路径不存在');
    }

    this.logger.log(`开始解析文件: ${input.originalname}`);

    const fileType = this.getFileType(input.originalname, input.mimetype);
    this.logger.log(`文件类型: ${fileType}`);

    const documents = await this.loadDocuments(fileType, input.filePath);
    const processedDocuments = this.processMetadata(documents, input, fileType);

    this.logger.log(
      `文件解析完成: ${input.originalname}, Document 数量: ${processedDocuments.length}`,
    );

    return {
      documents: processedDocuments,
      fileType,
      filename: input.originalname,
      mimetype: input.mimetype,
      size: input.size,
    };
  }
}
