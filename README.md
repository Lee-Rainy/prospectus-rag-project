# Prospectus RAG

基于 NestJS 的招股书文档摄取与向量检索服务。当前版本已经完成文档上传、异步处理、结构识别、分块、向量化和 pgvector 入库；向量检索能力已在服务层实现，但尚未暴露问答 API，也尚未把检索结果接入 LLM 生成回答。

## 技术栈

- NestJS 11 / TypeScript
- BullMQ + Redis：异步文档摄取
- PostgreSQL 16 + pgvector：文档状态、Chunk 与向量存储
- Drizzle ORM / Drizzle Kit：数据访问与迁移
- LangChain OpenAI-compatible client：LLM 与 Embedding 接口
- Chonkie：文本语义分块与表格按行分块

## 当前 RAG 流程

```text
POST /rag/ingest（multipart/form-data）
  ↓
文件按 SHA-256 命名并保存到 UPLOAD_DIR
  ↓
按「原始文件名 + 内容哈希」去重，并在 documents 中维护版本和状态
  ↓
任务写入 Redis / BullMQ（document-ingestion）
  ↓
解析文件，补充 source、fileType、page 等 metadata
  ↓
识别文本块与表格块
  ↓
文本规范化与质量检查，过滤空白、过短或异常内容
  ↓
文本：SemanticChunker；表格：TableChunker（按行）
  ↓
调用 SiliconFlow 兼容的 Embedding API（默认 BAAI/bge-m3，1024 维）
  ↓
写入 PostgreSQL document_chunks，并建立 HNSW 余弦索引
```

具体行为：

- 相同文件名且内容哈希相同：已完成的文档返回 `SKIPPED`；正在处理的文档返回 `QUEUED`；失败的文档会重新入队。
- 同一文件名但内容变化：创建递增版本。
- 任务状态依次为 `PENDING`、`PROCESSING`、`COMPLETED` 或 `FAILED`。
- PDF 会按页提取正文，并将表格单独转换为 Markdown 表格。
- 当前解析器实际可处理 `PDF`、`CSV`、`JSON`。类型枚举中虽包含 `TXT`、`Markdown`、`DOCX`，但对应 loader 尚未接入，上传后会处理失败。
- `VectorStoreService.searchByText(query, k)` 已支持文本向量检索，默认返回 4 条、最多 100 条；目前没有对应 HTTP 路由。
- `LlmService` 已配置聊天模型，但尚未参与摄取或检索流程。

## 环境要求

- Node.js 20+
- pnpm
- Docker 与 Docker Compose（推荐用于启动 PostgreSQL/pgvector 和 Redis）

## 环境变量

在项目根目录创建 `.env`。真实 `.env` 已被 `.gitignore` 忽略，不要提交 API Key。

```dotenv
NODE_ENV=development
PORT=3000

# OpenAI-compatible chat model；当前尚未接入最终问答链，但应用启动时仍会校验
AI_API_KEY=your-chat-api-key
AI_BASE_URL=https://your-provider.example/v1
AI_MODEL=your-chat-model

# SiliconFlow/OpenAI-compatible embedding endpoint
SILICONFLOW_API_KEY=your-embedding-api-key
SILICONFLOW_BASE_URL=https://api.siliconflow.cn/v1
SILICONFLOW_EMBEDDING_MODEL=BAAI/bge-m3

# 应用与 Drizzle 实际使用这一项
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/nest_ai

# 以下 PG_* 当前仅用于人工记录，代码不会读取；应与 DATABASE_URL 保持一致
PG_HOST=127.0.0.1
PG_PORT=5432
PG_USER=postgres
PG_PASSWORD=postgres
PG_DATABASE=nest_ai

REDIS_HOST=127.0.0.1
REDIS_PORT=6379
UPLOAD_DIR=storage/uploads
```

配置注意事项：

- 必填：`AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL`、`SILICONFLOW_API_KEY`、`SILICONFLOW_BASE_URL`。
- 可选：`DATABASE_URL` 默认 `postgresql://postgres:postgres@localhost:5432/nest_ai`，`PORT` 默认 `3000`，`SILICONFLOW_EMBEDDING_MODEL` 默认 `BAAI/bge-m3`，Redis 默认 `127.0.0.1:6379`，`UPLOAD_DIR` 默认 `storage/uploads`。
- 数据库字段固定为 `vector(1024)`，Embedding 模型必须输出 1024 维向量；更换模型时需同时修改 schema 并生成迁移。
- `docker-compose.yml` 中数据库账号为 `postgres/postgres`、数据库名为 `nest_ai`，端口为 `5432`。

## 本地启动

```bash
pnpm install

# 启动 PostgreSQL/pgvector 与 Redis
docker compose up -d

# 创建/更新数据库结构
pnpm db:migrate

# 启动开发服务
pnpm start:dev
```

应用启动时会检查 `public.documents` 表；未执行迁移会直接启动失败。

## 上传文档

请求字段名必须为 `file`：

```bash
curl -X POST http://localhost:3000/rag/ingest \
  -F "file=@./example.pdf"
```

示例响应：

```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "documentId": "550e8400-e29b-41d4-a716-446655440000",
  "contentHash": "...",
  "status": "PENDING"
}
```

接口只表示任务已入队。处理完成与否需查看 `documents.status` 或服务日志；当前尚无任务状态查询接口。

## 数据库命令

```bash
# 根据 schema 生成迁移
pnpm db:generate

# 执行迁移
pnpm db:migrate

# 打开 Drizzle Studio
pnpm db:studio
```

## 测试与构建

```bash
pnpm test
pnpm test:e2e
pnpm test:cov
pnpm lint
pnpm build
pnpm start:prod
```

生产启动前需要先执行 `pnpm build`，`start:prod` 运行编译后的 `dist/main`。

## 主要目录

```text
src/
├─ db/                 # Drizzle 连接、生命周期检查与 schema
├─ llm/                # OpenAI-compatible 聊天模型配置
└─ rag/
   ├─ rag.controller   # 上传入口
   ├─ ingestion.*      # 去重、版本管理、入队与后台处理
   ├─ parser.service   # PDF/CSV/JSON 解析
   ├─ document-block.* # 文本/表格识别
   ├─ normalize.*      # 清洗与质量检查
   ├─ chunk.*          # 语义分块与表格分块
   ├─ embedding.*      # Embedding API
   └─ vector-store.*   # pgvector 写入与相似度检索
```

## 尚未完成

- 对外的检索/问答接口
- Retrieval → Prompt → LLM 的生成链及引用返回
- 文档状态查询、删除与重新处理接口
- TXT、Markdown、DOCX 的实际解析支持
- 环境变量 schema 校验（当前由各服务在运行时读取）
