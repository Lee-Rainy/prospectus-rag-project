import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { extname, join, resolve } from 'path';
import { promises as fs } from 'fs';

/**
 * 落盘结果
 */
export interface StoredFile {
  /**
   * 文件内容 SHA-256
   */
  contentHash: string;

  /**
   * 本地落盘路径（`<hash><ext>`）
   */
  filePath: string;

  /**
   * 文件字节数
   */
  size: number;
}

/**
 * 以 content hash 作为文件名将上传文件持久化到本地目录，
 * 相同内容只保留一份（幂等落盘）。
 */
@Injectable()
export class FileStorageService {
  private readonly logger = new Logger(FileStorageService.name);
  private readonly uploadDir: string;

  constructor(private readonly configService: ConfigService) {
    this.uploadDir = resolve(
      this.configService.get<string>('UPLOAD_DIR') ?? 'storage/uploads',
    );
  }

  /**
   * 计算 Buffer 的 SHA-256。
   */
  computeHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * 将上传文件写入本地目录。
   *
   * 幂等：文件已存在则跳过写盘（相同内容不会重复落盘）。
   */
  async save(file: Express.Multer.File): Promise<StoredFile> {
    const buffer = await this.readBuffer(file);
    const contentHash = this.computeHash(buffer);
    const extension = extname(file.originalname).toLowerCase();
    const filePath = join(this.uploadDir, `${contentHash}${extension}`);

    await fs.mkdir(this.uploadDir, { recursive: true });

    try {
      await fs.writeFile(filePath, buffer, { flag: 'wx' });
      this.logger.debug(`文件已落盘: ${filePath}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
      this.logger.debug(`文件已存在，跳过写盘: ${filePath}`);
    }

    return { contentHash, filePath, size: buffer.length };
  }

  /**
   * 读取本地文件内容。
   */
  async read(filePath: string): Promise<Buffer> {
    return fs.readFile(filePath);
  }

  private async readBuffer(file: Express.Multer.File): Promise<Buffer> {
    // memoryStorage：file.buffer 即完整内容
    if (file.buffer) {
      return file.buffer;
    }

    // diskStorage：file.path 已存在文件
    if (file.path) {
      return fs.readFile(file.path);
    }

    throw new BadRequestException('无法读取上传文件');
  }
}
