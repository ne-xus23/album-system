-- 拾光相册 · MySQL 8.0 建表脚本
-- 本地演示默认用 H2（见 server/src/main/resources/schema-h2.sql），
-- 生产或答辩要求 MySQL 时，执行本脚本并把 application.yml 的 datasource 换过来。

CREATE DATABASE IF NOT EXISTS shiguang_album
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE shiguang_album;

CREATE TABLE IF NOT EXISTS t_user (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  email       VARCHAR(120) NOT NULL,
  nickname    VARCHAR(40)  NOT NULL,
  pwd_hash    CHAR(64)     NOT NULL COMMENT 'SHA-256(邮箱:密码:盐)',
  avatar_key  VARCHAR(120) DEFAULT NULL,
  role        TINYINT      NOT NULL DEFAULT 0 COMMENT '0 普通 1 管理员',
  status      TINYINT      NOT NULL DEFAULT 1 COMMENT '0 停用 1 正常',
  created_at  DATETIME     NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户';

CREATE TABLE IF NOT EXISTS t_category (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  name       VARCHAR(40) NOT NULL,
  sort_no    INT         NOT NULL DEFAULT 0,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_category_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='相册类别';

CREATE TABLE IF NOT EXISTS t_album (
  id             BIGINT      NOT NULL AUTO_INCREMENT,
  owner_id       BIGINT      NOT NULL,
  name           VARCHAR(60) NOT NULL,
  category_id    BIGINT      DEFAULT NULL,
  cover_photo_id BIGINT      DEFAULT NULL COMMENT '冗余引用，故意不加外键',
  photo_count    INT         NOT NULL DEFAULT 0 COMMENT '冗余计数',
  visibility     TINYINT     NOT NULL DEFAULT 0 COMMENT '0 私密 1 公开',
  invite_code    VARCHAR(6)  DEFAULT NULL COMMENT '6 位邀请码，公开相册才有，全局唯一',
  status         TINYINT     NOT NULL DEFAULT 0 COMMENT '0 正常 1 已删',
  created_at     DATETIME    NOT NULL,
  updated_at     DATETIME    NOT NULL,
  PRIMARY KEY (id),
  KEY idx_album_owner (owner_id, status),
  KEY idx_album_public (visibility, status, updated_at),
  UNIQUE KEY uk_album_invite (invite_code),
  CONSTRAINT fk_album_owner FOREIGN KEY (owner_id) REFERENCES t_user (id),
  CONSTRAINT fk_album_category FOREIGN KEY (category_id) REFERENCES t_category (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='相册';

CREATE TABLE IF NOT EXISTS t_photo (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  album_id      BIGINT       NOT NULL,
  owner_id      BIGINT       NOT NULL,
  file_key      VARCHAR(120) NOT NULL COMMENT '原图存储 key',
  thumb_key     VARCHAR(120) DEFAULT NULL COMMENT '缩略图 key（上传时同步生成）',
  original_name VARCHAR(200) NOT NULL,
  size_bytes    BIGINT       NOT NULL,
  width         INT          DEFAULT NULL,
  height        INT          DEFAULT NULL,
  shot_at       DATETIME     DEFAULT NULL,
  status        TINYINT      NOT NULL DEFAULT 0 COMMENT '0 正常 1 回收站',
  deleted_at    DATETIME     DEFAULT NULL,
  created_at    DATETIME     NOT NULL,
  album_category_id BIGINT   DEFAULT NULL COMMENT '相册内类别（逻辑关联 t_album_category.id）',
  zone          TINYINT      NOT NULL DEFAULT 0 COMMENT '0 主区 1 成员区',
  review        TINYINT      NOT NULL DEFAULT 0 COMMENT '0 已通过 1 待审核',
  PRIMARY KEY (id),
  UNIQUE KEY uk_photo_key (file_key),
  KEY idx_photo_album (album_id, created_at),
  KEY idx_photo_status (status, deleted_at),
  KEY idx_photo_thumb (thumb_key),
  KEY idx_photo_zone (album_id, zone, status),
  CONSTRAINT fk_photo_album FOREIGN KEY (album_id) REFERENCES t_album (id),
  CONSTRAINT fk_photo_owner FOREIGN KEY (owner_id) REFERENCES t_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='照片';

CREATE TABLE IF NOT EXISTS t_comment (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  photo_id   BIGINT       NOT NULL,
  user_id    BIGINT       NOT NULL,
  parent_id  BIGINT       DEFAULT NULL COMMENT '非空表示回复，只支持一层',
  content    VARCHAR(500) NOT NULL,
  status     TINYINT      NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL,
  PRIMARY KEY (id),
  KEY idx_comment_photo (photo_id, created_at),
  CONSTRAINT fk_comment_photo FOREIGN KEY (photo_id) REFERENCES t_photo (id),
  CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES t_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='评论';

CREATE TABLE IF NOT EXISTS t_login_log (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  user_id    BIGINT      NOT NULL,
  ip         VARCHAR(45) DEFAULT NULL,
  ua         VARCHAR(200) DEFAULT NULL,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  KEY idx_login_user (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='登录日志';


CREATE TABLE IF NOT EXISTS t_album_member (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  album_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  nickname   VARCHAR(40) DEFAULT NULL,
  role       TINYINT     NOT NULL DEFAULT 3 COMMENT '2 管理员 3 成员 4 访客',
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_album_member (album_id, user_id),
  KEY idx_album_member_user (user_id),
  CONSTRAINT fk_album_member_album FOREIGN KEY (album_id) REFERENCES t_album (id),
  CONSTRAINT fk_album_member_user FOREIGN KEY (user_id) REFERENCES t_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='相册成员（一作不在这里，就是 t_album.owner_id）';

CREATE TABLE IF NOT EXISTS t_album_category (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  album_id   BIGINT      NOT NULL,
  name       VARCHAR(20) NOT NULL,
  sort_no    INT         NOT NULL DEFAULT 0,
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_album_category (album_id, name),
  CONSTRAINT fk_album_category_album FOREIGN KEY (album_id) REFERENCES t_album (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='相册内类别';

CREATE TABLE IF NOT EXISTS t_photo_like (
  id         BIGINT      NOT NULL AUTO_INCREMENT,
  photo_id   BIGINT      NOT NULL,
  user_id    BIGINT      NOT NULL,
  kind       VARCHAR(8)  NOT NULL COMMENT 'like 点赞 / fav 收藏',
  created_at DATETIME    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_photo_like (photo_id, user_id, kind),
  KEY idx_photo_like_user (user_id, kind),
  CONSTRAINT fk_photo_like_photo FOREIGN KEY (photo_id) REFERENCES t_photo (id),
  CONSTRAINT fk_photo_like_user FOREIGN KEY (user_id) REFERENCES t_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='点赞与收藏';
