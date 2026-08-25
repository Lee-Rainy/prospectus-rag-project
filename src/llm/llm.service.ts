import { ChatOpenAI } from '@langchain/openai';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class LlmService {
  private readonly model: ChatOpenAI;

  constructor(private readonly configService: ConfigService) {
    this.model = new ChatOpenAI({
      model: this.configService.getOrThrow<string>('AI_MODEL'),
      apiKey: this.configService.getOrThrow<string>('AI_API_KEY'),
      // rag离散参数
      temperature: 0.2,
      configuration: {
        baseURL: this.configService.getOrThrow<string>('AI_BASE_URL'),
      },
    });
  }

  getModel(): ChatOpenAI {
    return this.model;
  }
}
