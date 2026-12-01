-- 拾光相册 · 云端库（PostgreSQL）建表脚本
-- 线上共享版（https://shiguang-album-08195.app.workbuddy.host）用的就是这套表。
--
-- 和本地那套的关系：字段一一对应，见 README「云端这点是怎么接的」里的对照表。
-- 主要差别是照片：本地存文件 key，云端把压缩后的图以 base64 存在 data/thumb 两个 text 字段里。
--
-- 用法：在云服务控制台的 SQL 执行器里整段跑一遍即可，重复执行安全（全部 IF NOT EXISTS）。
-- 注意：主键是 GENERATED ALWAYS AS IDENTITY，插入时不要带 id，否则报错。

-- ---------------------------------------------------------------- 账号
CREATE TABLE IF NOT EXISTS sg_users (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email      TEXT        NOT NULL UNIQUE,
  nickname   TEXT        NOT NULL,
  pwd_hash   TEXT        NOT NULL,            -- SHA-256(email:password) 的十六进制，不存明文
  role       INTEGER     NOT NULL DEFAULT 0,  -- 0 普通 1 管理员
  status     INTEGER     NOT NULL DEFAULT 1,  -- 0 停用 1 正常
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- 类别
-- 不预置任何数据：类别由用户在页面上自己建（首版曾预置「日常/旅行」，按反馈改成空）
CREATE TABLE IF NOT EXISTS sg_categories (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT        NOT NULL UNIQUE,
  sort_no    INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- 相册
CREATE TABLE IF NOT EXISTS sg_albums (
  id             BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id       BIGINT      NOT NULL,
  owner_name     TEXT,                                  -- 冗余昵称，列表少一次 join
  name           TEXT        NOT NULL,
  category_id    BIGINT,                                -- 可为空：允许「未分类」
  cover_photo_id BIGINT,
  status         INTEGER     NOT NULL DEFAULT 0,        -- 0 正常 1 已删除（回收站）
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sg_albums_owner ON sg_albums (owner_id, status);

-- ---------------------------------------------------------------- 照片
CREATE TABLE IF NOT EXISTS sg_photos (
  id            BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  album_id      BIGINT      NOT NULL,
  owner_id      BIGINT      NOT NULL,
  original_name TEXT        NOT NULL,
  data          TEXT        NOT NULL,       -- data:image/jpeg;base64,... 长边 1280 / 质量 0.72
  thumb         TEXT,                       -- 同上，长边 420 / 质量 0.62，列表只查这一列
  width         INTEGER,
  height        INTEGER,
  size_bytes    BIGINT,
  status        INTEGER     NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sg_photos_album ON sg_photos (album_id, status, id DESC);

-- ---------------------------------------------------------------- 评论
CREATE TABLE IF NOT EXISTS sg_comments (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  photo_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  user_name  TEXT,
  parent_id  BIGINT,                       -- 为空是主楼，否则是回复
  content    TEXT        NOT NULL,
  status     INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sg_comments_photo ON sg_comments (photo_id, id);

-- ---------------------------------------------------------------- 权限
-- 前端拿 publishable key 直连 PostgREST，所以 anon/authenticated 都要能读写。
-- 安全边界靠两层：① 服务端按 Origin 校验（只有发布域名和 localhost 能进来）；
--               ② 写操作的 owner_id 校验在前端做——课程项目够用，真上线要换服务端会话。
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

ALTER TABLE sg_users      ENABLE ROW LEVEL SECURITY;
ALTER TABLE sg_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE sg_albums     ENABLE ROW LEVEL SECURITY;
ALTER TABLE sg_photos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE sg_comments   ENABLE ROW LEVEL SECURITY;

-- PostgreSQL 没有 CREATE POLICY IF NOT EXISTS，先删后建才幂等
DROP POLICY IF EXISTS sg_users_all      ON sg_users;
DROP POLICY IF EXISTS sg_categories_all ON sg_categories;
DROP POLICY IF EXISTS sg_albums_all     ON sg_albums;
DROP POLICY IF EXISTS sg_photos_all     ON sg_photos;
DROP POLICY IF EXISTS sg_comments_all   ON sg_comments;

CREATE POLICY sg_users_all      ON sg_users      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY sg_categories_all ON sg_categories FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY sg_albums_all     ON sg_albums     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY sg_photos_all     ON sg_photos     FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY sg_comments_all   ON sg_comments   FOR ALL USING (true) WITH CHECK (true);
