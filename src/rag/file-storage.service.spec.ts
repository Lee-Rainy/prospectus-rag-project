import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { FileStorageService } from './file-storage.service';

describe('FileStorageService', () => {
  let service: FileStorageService;
  let tempDir: string;

  const configService = { get: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    tempDir = join(tmpdir(), `file-storage-${randomUUID()}`);
    configService.get.mockImplementation((key: string) =>
      key === 'UPLOAD_DIR' ? tempDir : undefined,
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FileStorageService,
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<FileStorageService>(FileStorageService);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('computeHash 稳定且与内容一一对应', () => {
    const a = service.computeHash(Buffer.from('hello'));
    const b = service.computeHash(Buffer.from('hello'));
    const c = service.computeHash(Buffer.from('world'));

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(64);
  });

  it('save 以 hash 落盘，且相同内容幂等', async () => {
    const file = {
      originalname: 'a.pdf',
      buffer: Buffer.from('hello'),
    } as Express.Multer.File;

    const first = await service.save(file);
    const second = await service.save(file);

    expect(first.contentHash).toBe(second.contentHash);
    expect(first.filePath).toContain(first.contentHash);

    const content = await fs.readFile(first.filePath);
    expect(content.toString()).toBe('hello');
  });
});
