import {
  bigint,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

export const documentStatus = pgEnum('document_status', [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
]);

export type DocumentStatus = (typeof documentStatus.enumValues)[number];

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    source: text('source').notNull(),
    contentHash: text('content_hash').notNull(),
    filePath: text('file_path').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: bigint('file_size', { mode: 'number' }).notNull(),
    version: integer('version').notNull(),
    status: documentStatus('status').notNull().default('PENDING'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('documents_source_content_hash_key').on(
      table.source,
      table.contentHash,
    ),
    uniqueIndex('documents_source_version_key').on(table.source, table.version),
  ],
);

export type StoredDocument = typeof documents.$inferSelect;

export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    embedding: vector('embedding', { dimensions: 1024 }).notNull(),
    content: text('content').notNull(),
  },
  (table) => [
    uniqueIndex('document_chunks_document_chunk_key').on(
      table.documentId,
      table.chunkIndex,
    ),
    index('document_chunks_document_id_idx').on(table.documentId),
    index('document_chunks_embedding_idx').using(
      'hnsw',
      table.embedding.op('vector_cosine_ops'),
    ),
  ],
);
