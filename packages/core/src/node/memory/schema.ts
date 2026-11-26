/**
 * openmemory schema —— `src/openmemory/schema/*.sql` 的**逐字镜像**。
 *
 * 为什么是逐字，而不是"等价的一份 DDL"
 * ==================================
 * 同一个 SQLite 文件会被 Python（stdlib `sqlite3`）与 TypeScript（`node:sqlite`）
 * 各自打开。两份"语义等价"的 DDL 只要有一处差异——某个 NOT NULL、某个索引、
 * 甚至触发器里的一个字符——两侧看到的世界就不同了，而**没有任何测试会红**：
 * 库已经建好了，读的一方只是少看到一点东西。
 *
 * 所以规矩是：这里放的是 `schema/*.sql` 的原文，`openmemory/tests/test_sql_parity.py`
 * 逐字节比对。要改 DDL，先改 `.sql`，再把这里的字符串替换成新原文（注释也一起）。
 *
 * 这个文件只用于**建库**（测试、以及将来可能的"TS 侧初始化"）。生产路径上
 * OpenBuddy 是**只读**的：它校验 `meta.schema_version`，不符就明确报错，
 * 绝不擅自迁移（见 `db.ts`）。
 */

/** 当前代码期望的 schema 版本 = 迁移脚本个数（与 `db.expected_schema_version()` 同义）。 */
export const SCHEMA_VERSION = 2;

/**
 * v1：三层表结构。原文见 `src/openmemory/schema/001_init.sql`。
 *
 * 两侧(宿主)共用的约定都写在 SQL 注释里，因为那是唯一两边都读到的地方。
 */
export const SCHEMA_V1_SQL = String.raw`
-- openmemory schema v1 —— 唯一真相。
--
-- 三层：event(L0 数据) / info(L1 信息) / knowledge(L2 知识)。
-- TypeScript 侧 (openbuddy/packages/core/src/node/memory/schema.ts) 是本文
-- 的逐字镜像；tests/test_sql_parity.py 守着两者字节一致。
--
-- 约定：
--   * 所有实体表用确定性 id（内容哈希），写入一律 INSERT OR IGNORE / UPSERT，
--     因此摄取天然幂等，重跑不产生重复行。
--   * 时间戳一律 REAL（epoch 秒）。
--   * scope = 'global' | 'project:<workspace_hash>'；project 列只存 hash。

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ── L0 数据：append-only 原始事件 ────────────────────────────────
CREATE TABLE IF NOT EXISTS event (
  id          TEXT PRIMARY KEY,
  source      TEXT NOT NULL,
  source_id   TEXT NOT NULL,
  ts          REAL NOT NULL,
  kind        TEXT NOT NULL,
  actor       TEXT,
  session     TEXT,
  project     TEXT,
  text        TEXT,
  payload     TEXT,
  ingested_at REAL NOT NULL,
  UNIQUE (source, source_id)
);
CREATE INDEX IF NOT EXISTS event_project_ts ON event (project, ts);
CREATE INDEX IF NOT EXISTS event_session ON event (session, ts);

-- ── L1 信息：结构化整理，带 provenance ──────────────────────────
CREATE TABLE IF NOT EXISTS info (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  project    TEXT,
  session    TEXT,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  tags       TEXT,
  confidence REAL NOT NULL DEFAULT 0.5,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS info_kind_project ON info (kind, project);

CREATE TABLE IF NOT EXISTS info_source (
  info_id  TEXT NOT NULL,
  event_id TEXT NOT NULL,
  PRIMARY KEY (info_id, event_id)
);
CREATE INDEX IF NOT EXISTS info_source_by_event ON info_source (event_id);

-- 可移植倒排索引：不依赖 FTS5（SQLite 编译选项因宿主而异），
-- 由 tokens.py / tokens.ts 的同一分词规则填充，两侧检索结果一致。
CREATE TABLE IF NOT EXISTS info_term (
  term    TEXT NOT NULL,
  info_id TEXT NOT NULL,
  PRIMARY KEY (term, info_id)
);
CREATE INDEX IF NOT EXISTS info_term_by_info ON info_term (info_id);

-- ── L2 知识：稳定 key 的事实，按 (scope,key) 主键 O(1) 命中 ───────
CREATE TABLE IF NOT EXISTS knowledge (
  scope      TEXT NOT NULL,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  kind       TEXT NOT NULL,
  confidence REAL NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  info_id    TEXT,
  source     TEXT NOT NULL,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL,
  PRIMARY KEY (scope, key)
);
CREATE INDEX IF NOT EXISTS knowledge_kind ON knowledge (scope, kind);

-- supersede 历史：旧值不丢，可回滚、可审计
CREATE TABLE IF NOT EXISTS knowledge_history (
  scope          TEXT NOT NULL,
  key            TEXT NOT NULL,
  version        INTEGER NOT NULL,
  value          TEXT NOT NULL,
  info_id        TEXT,
  retired_at     REAL NOT NULL,
  retired_reason TEXT NOT NULL,
  PRIMARY KEY (scope, key, version)
);

-- ── 摄取游标（观测用；幂等由 event 的 UNIQUE 兜底）───────────────
CREATE TABLE IF NOT EXISTS cursor (
  stream      TEXT PRIMARY KEY,
  last_ts     REAL NOT NULL DEFAULT 0,
  last_offset INTEGER NOT NULL DEFAULT 0,
  last_id     TEXT,
  updated_at  REAL NOT NULL
);
`;

/**
 * v2：把"L0 数据不可改写"从约定变成数据库级事实（BEFORE UPDATE/DELETE 触发器）。
 * 原文见 `src/openmemory/schema/002_append_only.sql`。
 */
export const SCHEMA_V2_SQL = String.raw`
-- openmemory schema v2 —— 把"L0 数据不可改写"从约定变成数据库级事实。
--
-- 为什么用触发器而不是"我们没写 UPDATE 方法"
-- ==========================================
-- 同一个库文件会被两个宿主（Python / TypeScript）各自用自己的驱动打开。
-- "不要改历史"如果只是某一侧代码的自觉，另一侧一句 UPDATE 就能把原始日志
-- 抹掉，而 L1/L2 的每一条都是从那批日志推出来的——历史被改，记忆就再也
-- 不可审计。触发器写在库文件里，跨进程、跨语言都拦得住。
--
-- 白名单式的豁免：没有任何豁免。要修数据，请在**迁移里**显式 DROP TRIGGER、
-- 改、再重建 —— 让"动历史"这件事本身在版本历史里留下一行。
--
-- 只守 event 表。knowledge_history 用的是 INSERT OR REPLACE（REPLACE 在
-- 冲突时会先删行），套上 DELETE 守卫会把自己的写入路径也拦死。

CREATE TRIGGER IF NOT EXISTS event_no_update
BEFORE UPDATE ON event
BEGIN
  SELECT RAISE(ABORT, 'event is append-only: L0 raw log must never be rewritten');
END;

CREATE TRIGGER IF NOT EXISTS event_no_delete
BEFORE DELETE ON event
BEGIN
  SELECT RAISE(ABORT, 'event is append-only: L0 raw log must never be deleted');
END;
`;

/** 按序应用；下标 + 1 即 `meta.schema_version` 的值。 */
export const MIGRATIONS: readonly string[] = [SCHEMA_V1_SQL, SCHEMA_V2_SQL];
