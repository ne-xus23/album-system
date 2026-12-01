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
  visibility     INTEGER     NOT NULL DEFAULT 0,        -- 0 私密（仅一作可见）1 公开（可凭邀请码加入）
  invite_code    TEXT,                                  -- 6 位 [a-zA-Z0-9]，公开相册才有，全局唯一
  status         INTEGER     NOT NULL DEFAULT 0,        -- 0 正常 1 已删除（回收站）
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sg_albums_owner ON sg_albums (owner_id, status);

-- 老库补列：先有表后加字段的环境跑这一段
ALTER TABLE sg_albums ADD COLUMN IF NOT EXISTS visibility INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sg_albums ADD COLUMN IF NOT EXISTS invite_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uk_sg_albums_invite ON sg_albums (invite_code) WHERE invite_code IS NOT NULL;

-- ---------------------------------------------------------------- 相册成员
-- 一作不在这张表里，就是 sg_albums.owner_id 本人；这里只放管理员 / 成员 / 访客。
CREATE TABLE IF NOT EXISTS sg_album_members (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  album_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  nickname   TEXT,
  role       INTEGER     NOT NULL DEFAULT 3,   -- 2 管理员 3 成员 4 访客
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sg_album_members ON sg_album_members (album_id, user_id);
CREATE INDEX IF NOT EXISTS idx_sg_album_members_user ON sg_album_members (user_id);

-- ---------------------------------------------------------------- 相册内类别
-- 和全局 sg_categories 不是一回事：只属于一本相册，一作和管理员自己管。
CREATE TABLE IF NOT EXISTS sg_album_categories (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  album_id   BIGINT      NOT NULL,
  name       TEXT        NOT NULL,
  sort_no    INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sg_album_categories ON sg_album_categories (album_id, name);

-- ---------------------------------------------------------------- 照片
CREATE TABLE IF NOT EXISTS sg_photos (
  id                 BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  album_id           BIGINT      NOT NULL,
  owner_id           BIGINT      NOT NULL,   -- 上传者
  original_name      TEXT        NOT NULL,
  data               TEXT        NOT NULL,   -- data:image/jpeg;base64,... 长边 1280 / 质量 0.72
  thumb              TEXT,                   -- 同上，长边 420 / 质量 0.62，列表只查这一列
  width              INTEGER,
  height             INTEGER,
  size_bytes         BIGINT,
  album_category_id  BIGINT,                 -- 属于相册里哪个类别，可空
  zone               INTEGER     NOT NULL DEFAULT 0,  -- 0 相册主区 1 成员区
  review             INTEGER     NOT NULL DEFAULT 0,  -- 0 已通过 1 待审核（成员上传默认待审）
  status             INTEGER     NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at         TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sg_photos_album ON sg_photos (album_id, status, id DESC);
ALTER TABLE sg_photos ADD COLUMN IF NOT EXISTS album_category_id BIGINT;
ALTER TABLE sg_photos ADD COLUMN IF NOT EXISTS zone INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sg_photos ADD COLUMN IF NOT EXISTS review INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_sg_photos_zone ON sg_photos (album_id, zone, status);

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

-- 点赞 / 收藏：一张照片一个人一种态度只留一条，kind = 'like' | 'fav'
CREATE TABLE IF NOT EXISTS sg_photo_like (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  photo_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  kind       TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_sg_photo_like ON sg_photo_like (photo_id, user_id, kind);
CREATE INDEX IF NOT EXISTS idx_sg_photo_like_user ON sg_photo_like (user_id, kind);
GRANT SELECT, INSERT, UPDATE, DELETE ON sg_photo_like TO anon, authenticated;
ALTER TABLE sg_photo_like ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sg_photo_like_all ON sg_photo_like;
CREATE POLICY sg_photo_like_all ON sg_photo_like FOR ALL USING (true) WITH CHECK (true);
