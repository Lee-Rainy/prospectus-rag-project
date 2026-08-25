import { Injectable } from '@nestjs/common';
import { OpenAIEmbeddings } from '@langchain/openai';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmbeddingService {
  private readonly embeddings: OpenAIEmbeddings;

  constructor(private readonly configService: ConfigService) {
    this.embeddings = new OpenAIEmbeddings({
      apiKey: this.configService.getOrThrow<string>('SILICONFLOW_API_KEY'),
      model:
        this.configService.get<string>('SILICONFLOW_EMBEDDING_MODEL') ??
        'BAAI/bge-m3',
      configuration: {
        baseURL: this.configService.getOrThrow<string>('SILICONFLOW_BASE_URL'),
      },
    });
  }

  embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embeddings.embedDocuments(texts);
  }

  embedQuery(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }
}
