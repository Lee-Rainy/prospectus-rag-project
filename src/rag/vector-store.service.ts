import { Inject, Injectable } from '@nestjs/common';
import { cosineDistance, eq, sql } from 'drizzle-orm';
import { DRIZZLE } from '../db/db.module';
import type { Database } from '../db/db.module';
import { documentChunks } from '../db/schema/document.schema';
import { EmbeddingService } from './embedding.service';

export interface StoredDocument {
  content: string;
  metadata?: Record<string, unknown>;
  embedding: number[];
}
export interface SearchResult {
  content: string;
  metadata: Record<string, unknown>;
  similarity: number;
}
export interface IndexChunk {
  content: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class VectorStoreService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly embeddingService: EmbeddingService,
  ) {}

  async addDocuments(docs: StoredDocument[]): Promise<void> {
    if (!docs.length) return;
    const fallbackDocumentId = docs[0].metadata?.documentId;
    if (typeof fallbackDocumentId !== 'string')
      throw new Error('addDocuments requires metadata.documentId');
    await this.db.insert(documentChunks).values(
      docs.map((doc, index) => ({
        documentId: String(doc.metadata?.documentId ?? fallbackDocumentId),
        source: String(doc.metadata?.source ?? ''),
        chunkIndex: Number(doc.metadata?.chunkIndex ?? index),
        content: doc.content,
        metadata: doc.metadata ?? {},
        embedding: doc.embedding,
      })),
    );
  }

  async indexDocument(
    documentId: string,
    source: string,
    chunks: IndexChunk[],
  ): Promise<void> {
    if (!chunks.length) return;
    const vectors = await this.embeddingService.embedDocuments(
      chunks.map((chunk) => chunk.content),
    );
    if (vectors.length !== chunks.length)
      throw new Error('嵌入向量数量与 chunk 数量不一致');
    await this.db.transaction(async (tx) => {
      await tx
        .delete(documentChunks)
        .where(eq(documentChunks.documentId, documentId));
      await tx.insert(documentChunks).values(
        chunks.map((chunk, index) => ({
          documentId,
          source,
          chunkIndex: index,
          content: chunk.content,
          metadata: {
            documentId,
            source,
            chunkIndex: index,
            ...chunk.metadata,
          },
          embedding: vectors[index],
        })),
      );
    });
  }

  async similaritySearch(embedding: number[], k = 4): Promise<SearchResult[]> {
    const distance = cosineDistance(documentChunks.embedding, embedding);
    const rows = await this.db
      .select({
        content: documentChunks.content,
        metadata: documentChunks.metadata,
        similarity: sql<number>`1 - (${distance})`,
      })
      .from(documentChunks)
      .orderBy(distance)
      .limit(Math.max(1, Math.min(Math.trunc(k), 100)));
    return rows.map((row) => ({
      ...row,
      metadata: row.metadata ?? {},
      similarity: Number(row.similarity),
    }));
  }

  async searchByText(query: string, k = 4): Promise<SearchResult[]> {
    return this.similaritySearch(
      await this.embeddingService.embedQuery(query),
      k,
    );
  }
}
