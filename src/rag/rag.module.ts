import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { RagController } from './rag.controller';
import { IngestionService } from './ingestion.service';
import { IngestionProcessor } from './ingestion.processor';
import { ParserService } from './parser.service';
import { NormalizeService } from './normalize.service';
import { DocumentBlockService } from './document-block.service';
import { ChunkService } from './chunk.service';
import { EmbeddingService } from './embedding.service';
import { VectorStoreService } from './vector-store.service';
import { FileStorageService } from './file-storage.service';
import { INGESTION_QUEUE } from './rag.constants';

@Module({
  imports: [BullModule.registerQueue({ name: INGESTION_QUEUE })],
  controllers: [RagController],
  providers: [
    IngestionService,
    IngestionProcessor,
    ParserService,
    NormalizeService,
    DocumentBlockService,
    ChunkService,
    EmbeddingService,
    VectorStoreService,
    FileStorageService,
  ],
})
export class RagModule {}
