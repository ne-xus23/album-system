-- 拾光相册 · 云端库示例数据（可选）
--
-- 只给「线上演示环境」用。正式使用请不要跑：空表才是默认状态，
-- 类别和相册都应该由用户在页面上自己建（这是改版时明确的一条需求）。
--
-- 先跑 cloud-pg-schema.sql，再跑这一份。密码是 SHA-256(email:password)，可用下面的命令自己算：
--   node -e "console.log(require('crypto').createHash('sha256').update('邮箱:密码').digest('hex'))"

-- ---------------------------------------------------------------- 账号
INSERT INTO sg_users (email, nickname, pwd_hash, role, status)
VALUES
  ('admin@shiguang.local', '管理员',
   'da1b10dfa152f3de1bfc8c2d7206e78f6ff56ed2097f0773681923a888d94444', 1, 1),  -- admin123
  ('test@a.com', '小毛',
   '024fb2d4a0d0bb75a8c6079b7236ec48871c6920a64bdd36c9424cab9d1ecec7', 0, 1)   -- 123456
ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------- 类别
INSERT INTO sg_categories (name, sort_no)
VALUES ('日常', 1), ('旅行', 2)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------- 相册
-- 照片不在这里灌：云端把图存成 base64，几十 KB 一行的 SQL 没法看。
-- 想看满的相册，登录后自己传两张就行。
INSERT INTO sg_albums (owner_id, owner_name, name, category_id, status)
SELECT u.id, u.nickname, a.name, c.id, 0
FROM (VALUES ('镜头里的日常', '日常'), ('路上的光', '旅行')) AS a(name, cat)
JOIN sg_users u      ON u.email = 'admin@shiguang.local'
LEFT JOIN sg_categories c ON c.name = a.cat
WHERE NOT EXISTS (SELECT 1 FROM sg_albums x WHERE x.name = a.name AND x.owner_id = u.id);
