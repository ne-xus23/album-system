-- 拾光相册 · H2 版建表（MODE=MySQL，语法与 MySQL 对齐，去掉了 charset 子句）
-- 生产 MySQL 版见 db/mysql-schema.sql

CREATE TABLE IF NOT EXISTS t_user (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  email       VARCHAR(120) NOT NULL,
  nickname    VARCHAR(40)  NOT NULL,
  pwd_hash    CHAR(64)     NOT NULL,
  avatar_key  VARCHAR(120),
  role        TINYINT      NOT NULL DEFAULT 0,
  status      TINYINT      NOT NULL DEFAULT 1,
  created_at  DATETIME     NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_user_email UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS t_category (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  name       VARCHAR(40) NOT NULL,
  sort_no    INT         NOT NULL DEFAULT 0,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_category_name UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS t_album (
  id             BIGINT      NOT NULL AUTO_INCREMENT,
  owner_id       BIGINT      NOT NULL,
  name           VARCHAR(60) NOT NULL,
  category_id    BIGINT,
  cover_photo_id BIGINT,
  photo_count    INT         NOT NULL DEFAULT 0,
  visibility     TINYINT     NOT NULL DEFAULT 0,
  invite_code    VARCHAR(6),
  status         TINYINT     NOT NULL DEFAULT 0,
  created_at     DATETIME    NOT NULL,
  updated_at     DATETIME    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_album_owner FOREIGN KEY (owner_id) REFERENCES t_user (id),
  CONSTRAINT fk_album_category FOREIGN KEY (category_id) REFERENCES t_category (id)
);
ALTER TABLE t_album ADD COLUMN IF NOT EXISTS visibility TINYINT NOT NULL DEFAULT 0;
ALTER TABLE t_album ADD COLUMN IF NOT EXISTS invite_code VARCHAR(6);
CREATE INDEX IF NOT EXISTS idx_album_owner ON t_album (owner_id, status);
CREATE INDEX IF NOT EXISTS idx_album_public ON t_album (visibility, status, updated_at);

CREATE TABLE IF NOT EXISTS t_photo (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  album_id      BIGINT       NOT NULL,
  owner_id      BIGINT       NOT NULL,
  file_key      VARCHAR(120) NOT NULL,
  thumb_key     VARCHAR(120),
  original_name VARCHAR(200) NOT NULL,
  size_bytes    BIGINT       NOT NULL,
  width         INT,
  height        INT,
  shot_at       DATETIME,
  album_category_id BIGINT,
  zone          TINYINT      NOT NULL DEFAULT 0,
  review        TINYINT      NOT NULL DEFAULT 0,
  status        TINYINT      NOT NULL DEFAULT 0,
  deleted_at    DATETIME,
  created_at    DATETIME     NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_photo_key UNIQUE (file_key),
  CONSTRAINT fk_photo_album FOREIGN KEY (album_id) REFERENCES t_album (id),
  CONSTRAINT fk_photo_owner FOREIGN KEY (owner_id) REFERENCES t_user (id)
);
CREATE INDEX IF NOT EXISTS idx_photo_album ON t_photo (album_id, created_at);
CREATE INDEX IF NOT EXISTS idx_photo_status ON t_photo (status, deleted_at);
CREATE INDEX IF NOT EXISTS idx_photo_thumb ON t_photo (thumb_key);
ALTER TABLE t_photo ADD COLUMN IF NOT EXISTS album_category_id BIGINT;
ALTER TABLE t_photo ADD COLUMN IF NOT EXISTS zone TINYINT NOT NULL DEFAULT 0;
ALTER TABLE t_photo ADD COLUMN IF NOT EXISTS review TINYINT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_photo_zone ON t_photo (album_id, zone, status);

CREATE TABLE IF NOT EXISTS t_album_member (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  album_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  nickname   VARCHAR(40),
  role       TINYINT     NOT NULL DEFAULT 3,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_album_member UNIQUE (album_id, user_id),
  CONSTRAINT fk_album_member_album FOREIGN KEY (album_id) REFERENCES t_album (id),
  CONSTRAINT fk_album_member_user FOREIGN KEY (user_id) REFERENCES t_user (id)
);
CREATE INDEX IF NOT EXISTS idx_album_member_user ON t_album_member (user_id);

CREATE TABLE IF NOT EXISTS t_album_category (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  album_id   BIGINT      NOT NULL,
  name       VARCHAR(20) NOT NULL,
  sort_no    INT         NOT NULL DEFAULT 0,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_album_category UNIQUE (album_id, name),
  CONSTRAINT fk_album_category_album FOREIGN KEY (album_id) REFERENCES t_album (id)
);

CREATE TABLE IF NOT EXISTS t_comment (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  photo_id   BIGINT       NOT NULL,
  user_id    BIGINT       NOT NULL,
  parent_id  BIGINT,
  content    VARCHAR(500) NOT NULL,
  status     TINYINT      NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_comment_photo FOREIGN KEY (photo_id) REFERENCES t_photo (id),
  CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES t_user (id)
);
CREATE INDEX IF NOT EXISTS idx_comment_photo ON t_comment (photo_id, created_at);

CREATE TABLE IF NOT EXISTS t_login_log (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  user_id    BIGINT      NOT NULL,
  ip         VARCHAR(45),
  ua         VARCHAR(200),
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_login_user ON t_login_log (user_id, created_at);

-- 点赞 / 收藏：一张照片一个人一种态度只留一条，kind = 'like' | 'fav'
CREATE TABLE IF NOT EXISTS t_photo_like (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  photo_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  kind       VARCHAR(8)  NOT NULL,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_photo_like UNIQUE (photo_id, user_id, kind),
  CONSTRAINT fk_photo_like_photo FOREIGN KEY (photo_id) REFERENCES t_photo (id),
  CONSTRAINT fk_photo_like_user FOREIGN KEY (user_id) REFERENCES t_user (id)
);
CREATE INDEX IF NOT EXISTS idx_photo_like_user ON t_photo_like (user_id, kind);
