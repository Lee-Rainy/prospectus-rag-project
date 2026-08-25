import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/document.schema';

export const DRIZZLE = Symbol('DRIZZLE');
export const PG_POOL = Symbol('PG_POOL');
export type Database = NodePgDatabase<typeof schema>;

@Injectable()
class DatabaseLifecycle implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseLifecycle.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleInit(): Promise<void> {
    const result = await this.pool.query<{
      database: string;
      schema: string;
      documents: string | null;
    }>(`
      select
        current_database() as database,
        current_schema() as schema,
        to_regclass('public.documents')::text as documents
    `);
    const connection = result.rows[0];

    if (!connection.documents) {
      throw new Error(
        `数据库 ${connection.database} 的 public schema 中不存在 documents 表，请先执行 Drizzle migration`,
      );
    }

    this.logger.log(
      `Drizzle connected: database=${connection.database}, schema=${connection.schema}, documents=${connection.documents}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Pool({
          connectionString:
            config.get<string>('DATABASE_URL') ??
            'postgresql://postgres:postgres@localhost:5432/nest_ai',
          options: '-c search_path=public',
        }),
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
    DatabaseLifecycle,
  ],
  exports: [DRIZZLE],
})
export class DbModule {}
