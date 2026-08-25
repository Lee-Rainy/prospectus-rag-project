import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function main() {
  try {
    const db = drizzle(pool);

    const result = await db.execute(sql`
      SELECT
        current_database() AS database,
        current_user AS username,
        current_schema() AS schema,
        to_regclass('public.documents') AS documents,
        to_regclass('public.document_chunks') AS document_chunks
    `);

    console.table(result.rows);
  } catch (error) {
    console.error('Drizzle 数据库连接失败：', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
