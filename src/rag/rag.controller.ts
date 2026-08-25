import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IngestionService } from './ingestion.service';

@Controller('rag')
export class RagController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post('ingest')
  @UseInterceptors(FileInterceptor('file'))
  async ingest(@UploadedFile() file: Express.Multer.File) {
    return this.ingestionService.enqueue(file);
  }
}
