import { Test, TestingModule } from '@nestjs/testing';
import { RagController } from './rag.controller';
import { IngestionService } from './ingestion.service';

// 避免在测试里加载真实的 IngestionService（其依赖 PrismaService / Queue）
jest.mock('./ingestion.service', () => ({ IngestionService: class {} }));

describe('RagController', () => {
  let controller: RagController;

  const ingestionService = { enqueue: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RagController],
      providers: [{ provide: IngestionService, useValue: ingestionService }],
    }).compile();

    controller = module.get<RagController>(RagController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
