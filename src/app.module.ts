import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { LlmService } from './llm/llm.service';
import { LlmModule } from './llm/llm.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RagService } from './rag/rag.service';
import { RagModule } from './rag/rag.module';
import { BullModule } from '@nestjs/bullmq';
import { DbModule } from './db/db.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST') ?? '127.0.0.1',
          port: Number(config.get<string>('REDIS_PORT') ?? 6379),
        },
      }),
    }),
    DbModule,
    LlmModule,
    RagModule,
  ],
  controllers: [AppController],
  providers: [AppService, LlmService, RagService],
})
export class AppModule {}
