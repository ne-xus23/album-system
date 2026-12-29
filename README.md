# 拾光相册 · 电子相册系统

南京师范大学　面向对象设计　第四小组

一套能真正跑起来的电子相册：注册登录、建相册、传照片、写评论、回收站，加上管理员用的类别和用户管理。前端是原生 HTML/CSS/JS，后端 Spring Boot，数据库默认用 H2（免安装），要 MySQL 也有现成脚本。

**在线试一下**：<https://shiguang-album-08195.app.workbuddy.host/?sharecode=QRYE4NG32J>

不用装任何东西，点开就能注册、建相册、传照片、写评论。**照片、相册、评论都在共享云端库里，手机登录看到的是同一份。**

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 管理员 | admin@shiguang.local | admin123 |
| 普通用户 | test@a.com | 123456 |

> 上面那个链接是**云端共享版**：前端托管在云服务给的域名上，数据走 PostgreSQL，换设备、换浏览器登录都是同一份数据。链接要带上 `?sharecode=` 才能打开，第一次访问后会记住。
>
> 另有一个**单机演示版**放在 GitHub Pages（<https://ne-xus23.github.io/album-system/>）。那一份连着不用后端也能点，但数据只存在当前浏览器里——因为云端库的跨域白名单只放行自己的发布域名和 localhost，`github.io` 会被 403 挡掉，所以 Pages 上强制走本地数据层（`web/api.js` 里 `App.demo` 那一行）。

## 界面

| 登录 | 我的相册 |
| --- | --- |
| ![登录](docs/screenshots/01-login.jpg) | ![我的相册](docs/screenshots/02-albums.jpg) |

| 相册里的照片墙 | 照片详情与评论 |
| --- | --- |
| ![照片墙](docs/screenshots/03-album-detail.jpg) | ![照片详情](docs/screenshots/04-photo.jpg) |

| 上传 | 回收站 |
| --- | --- |
| ![上传](docs/screenshots/05-upload.jpg) | ![回收站](docs/screenshots/06-recycle.jpg) |

| 后台·用户管理 | 后台·类别管理 |
| --- | --- |
| ![用户管理](docs/screenshots/07-admin-users.jpg) | ![类别管理](docs/screenshots/08-categories.jpg) |

| 云端共享版（线上，无「单机」横幅） |
| --- |
| ![云端登录页](docs/screenshots/09-cloud-login.png) |

截图用的是仓库里 `web/img/` 的示例图，`server/data/` 已在 `.gitignore` 里，clone 下来是干净的库，没有真实照片。

## 跑起来

仓库里已经带好了可直接运行的东西：`server/target/album-server-1.0.0.jar`（后端）、`server/data/`（演示用的 H2 库 `album.mv.db` 和示例照片 `uploads/`）、`.vscode/`（运行配置）。解压后不用装 Maven 就能跑，需要本机有 JDK 17 以上和 Node.js。

**最省事：VS Code 按 F5**

用 VS Code 打开项目根目录，按 F5（或「运行和调试」里选「运行拾光相册（后端 8081 + 界面 8080）」）。终端里会看到后端日志，约 10 秒后出现「界面已就绪」并自动打开 <http://localhost:8080>；停止时在终端按 `Ctrl+C`。

**或者命令行**

```bash
node .vscode/dev-run.js
```

它会在 8081 启动 jar（连 `server/data` 里的 H2 库，并打开 H2 控制台 `/h2-console`），在 8080 托管 `web/` 页面并把 `/api` 反代到 8081。两个端口都只监听本机。

**两个现成账号**（演示库里已有）：管理员 `admin@shiguang.local` / `admin123`，普通用户 `test@a.com` / `123456`。

**想重新打包成 jar**（改了后端代码之后）需要 Maven，第一次构建会下载依赖，国内建议带上 `-s settings.xml` 走阿里云镜像：

```bash
cd server
mvn -s settings.xml clean package -DskipTests
```

打包完把 `server/target/album-server-1.0.0.jar` 更新回来即可，`node .vscode/dev-run.js` 会用到它。

演示库删掉 `server/data/` 后重启会自动重新建库建表：只写入管理员账号，**类别不预置**，用的时候自己在页面上建；照片文件落在 `uploads/`，库里只存 key。

## 功能

**账号**
- 注册：邮箱唯一、昵称 2–20 字、密码 6–32 位，前后端都校验
- 登录：密码存 SHA-256 摘要（邮箱当盐），不存明文；会话 7 天
- 找回密码：演示版不发邮件，填邮箱直接重置
- 改昵称、改密码、退出

**相册**
- 新建、改名、删除（软删）、换封面
- 主界面左边那条竖排大图标是**全站大类别**，比相册内的小类别更大、带图标，一眼能分开
- 大类别**只有全站管理员能建能删**；普通用户看到的只是一排能点的导航块，没有「＋」和删除叉
- 相册内的小类别归这本相册的**一作和管理员**维护，两套类别互不影响
- 新建相册时可以不选类别，之后点卡片上的类别小标（或封面左上角的标签图标）随时改到别的类别
- 按类别筛选，顶部统计相册数、照片数、类别数、回收站张数
- 卡片上的张数读的是相册表的冗余字段，不临时 count

**相册权限（一作 / 管理员 / 成员 / 访客）**
- 建相册的人就是「一作」，一本书只有**一个**一作。其余人凭邀请码进来，选「访客」或「成员」
- **私密 / 公开**：私密只有一作能看；公开才能生成邀请码，转回私密时旧码自动失效
- **邀请码**：6 位，每位从 `a-z A-Z 0-9` 里随机，各相册唯一；一作和管理员都能生成 / 重置
- 主界面顶栏「添加邀请码」：输入别人的码，选身份就进去了；「我参与的」标签页专门放这些相册
- **成员区**：成员上传的照片先落在相册每个类别的成员区（角标「待审核」），一作或管理员点「同意进相册」才进主区
- 成员只能删自己传在成员区的照片，而且是**直接删、不进回收站**；主区的照片只有一作和管理员能删
- 一作可以把成员设成**管理员**（数量不限），也可以把一作**转移**给别人（自己降为普通成员）
- 成员面板里能改身份、移除、转一作；访客除了看图什么都做不了
- 权限判断收敛在 `AlbumAccessService`（后端）和 `perms()`（前端两套数据层）各一处，页面只读返回的 15 个布尔值

**相册内类别**
- 每本相册有自己的一套类别，和主界面那套全局类别是两回事
- 相册详情页顶上是一条**深色**类别条，刻意和主界面的浅色胶囊区分开；点「＋类别」加，悬停出现删除
- 删相册内类别不会删照片，照片退回「未归类」

**相册管理后台**
- 侧栏「管理」进入：四个统计（我管理的 / 我是一作 / 我是管理员 / 待我审核）+ 一张表
- 表里列相册、我的身份、可见性、邀请码、成员数、待审核、更新时间，点进去就是该相册

**照片**
- 多选上传，支持拖拽；单张 10 MB 以内，只收 jpg/png/gif/webp
- 上传时逐个校验，坏的记原因跳过，好的照常入库
- 服务端用 JDK 自带 ImageIO 生成 480px 宽缩略图
- 照片详情：大图、尺寸、大小、上传时间、上一张/下一张
- **改名 / 移动相册**：详情页「编辑」里改文件名，或把这张照片挪到我的另一本相册（评论跟着走）
- **点赞 / 收藏**：两个按钮，再点一次取消；照片和列表都带计数
- **收藏页**：`favorites.html` 集中放我收藏过的照片，点卡片直接进详情
- **灯箱**：点大图进入，可放大缩小、左右旋转、自动播放下一张，右下角显示「第 n / 共 m 张」
- 删除进回收站，30 天内可恢复，到期由定时任务清理

**回收站**
- 勾选恢复，或一键**全部恢复**
- 一键**清空**：二次确认后才真删，删完照片和它的点赞/收藏记录一起清掉

**空间用量**
- 设置页一张卡：已用空间、占配额百分比、照片数、相册数、点赞数、收藏数
- 用到 85% 以上进度条变黄提醒

**评论**
- 只有一层：主楼 + 回复，回复不能再回复，单条最多 500 字
- **谁能看到这张照片，谁就能看到它下面的评论**；评论带上评论人昵称和头像字
- 照片页右上角的分享按钮复制链接，发给别人，他登录后打开就是同一张图和同一串评论
- 只读的访客看得到评论但发不了：输入框和发送按钮都是禁用态
- 自己的评论能删；站管、以及这本相册的一作和管理员也能删

**后台**（`role = 1`）
- **管的是全站，不是本机**：云端共享版里后台看到的是所有人的相册、照片、用户，不是只自己那点数据
- 概览卡六项：相册数、照片数、占用空间、回收站张数、全站点赞数、全站收藏数
- 类别：增、改名、改排序号、删除；有相册也不会拦，相册退回「未分类」
- 类别页顶部四个数：类别总数、有相册的类别、空类别、被归类的相册
- 用户：按昵称/邮箱搜索（Ctrl K 聚焦）、按「全部 / 正常 / 已停用 / 管理员」筛、分页、停用/启用
- **管理员可以加人**：在用户列表里把某个账号设为管理员，也能再取消；管理员和自己不能被停用
- **基础管理员只有一个**：`admin@shiguang.local` 那一行标「基础管理员」，不能停用、不能降级，避免把自己锁在门外
- 普通账号直接打开后台页，看到的是一张「要管理员账号」的说明卡，不是空表

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | 原生 HTML / CSS / ES6，无框架，`fetch` 调接口 |
| 控制器 | Spring MVC，统一返回 `{code, message, data}` |
| 服务 | Spring `@Service`，事务开在服务方法上 |
| 持久 | `JdbcTemplate` 手写 SQL，SQL 只出现在 `repository/jdbc` |
| 存储 | `StoragePort` 接口 + 本地磁盘实现，可换 MinIO |
| 数据库 | H2（MySQL 兼容模式）；生产用 MySQL 8，脚本在 `db/` |
| 线上库 | WorkBuddy 云服务（PostgreSQL），前端直连，见「数据存哪儿」 |

分层是按 package 切的，依赖只往下走：

```
web  →  service  →  repository  →  jdbc / storage
```

换 ORM 只动 `repository/jdbc` 这一层，`service` 一行不用改。

## 目录

```
.
├─ index.html          Pages 入口，只做一次跳转到 web/（见下方说明）
├─ web/                前端 14 个页面
│  ├─ index.html       站内首页，按三块列出全部页面
│  ├─ login / register / forgot   账号入口
│  ├─ albums / album-detail / photo / upload / recycle / settings
│  ├─ favorites        我收藏的照片
│  ├─ manage           我的相册管理（我管理的 / 我参与的 / 待我审核）
│  ├─ admin-categories / admin-users
│  ├─ api.js           请求封装、提示、格式化、运行模式判定
│  ├─ cloud.js         云端数据层：连共享库，线上这套跑的就是它
│  ├─ cloud-config.js  云服务地址与公开 key
│  ├─ mock.js          单机数据层：?demo=1 时用 localStorage 顶上
│  ├─ vendor/          云 SDK（本地一份，不依赖 CDN）
│  └─ style.css        全部样式
├─ .vscode/            一键本地运行：launch.json（F5）+ dev-run.js + serve_ui.js
├─ server/             Spring Boot 后端
│  ├─ src/main/java/com/shiguang/album/
│  │  ├─ domain/       实体（Album / AlbumMember / AlbumCategory / Photo …）
│  │  ├─ repository/   接口 + jdbc 实现（AlbumShareRepository 管成员与相册内类别）
│  │  ├─ service/      业务与事务（AlbumAccessService 是权限唯一出口）
│  │  ├─ web/          控制器
│  │  ├─ storage/      存储端口与实现
│  │  ├─ auth/         会话、密码、拦截器
│  │  └─ config/       拦截器注册、初始化数据
│  ├─ src/main/resources/schema-h2.sql
│  ├─ target/album-server-1.0.0.jar   现成的后端 jar，java -jar 直接能跑
│  ├─ data/album.mv.db + uploads/     演示库与示例照片（H2 文件库）
│  └─ run-server.bat   直接跑 jar（默认 8080）
├─ db/                 建表脚本
│  ├─ mysql-schema.sql MySQL 8 版（本地后端可选）
│  ├─ cloud-pg-schema.sql  云端 PostgreSQL 建表 + 索引 + 权限
│  └─ cloud-pg-seed.sql    云端示例账号与相册（演示环境可选）
└─ docs/               云端版说明、界面截图
```

根目录那个 `index.html` 只有一个 `location.replace("web/")`。因为 GitHub Pages 的"分支发布"只允许从仓库根或 `/docs` 出站，而前端源码在 `web/`，所以让它转一次身。本地跑后端时这个文件用不到。

## 数据存哪儿：三种跑法

同一套前端，按环境自动切换三套数据层，页面代码一行不用改：

| 跑法 | 触发条件 | 数据在哪 | 换设备还能看到吗 |
| --- | --- | --- | --- |
| **云端（发布到云域名时）** | 有 `cloud-config.js`，且不是本地文件 / 不是 github.io | WorkBuddy 云服务里的 PostgreSQL | 能，登录同一账号就是同一份 |
| **本地后端** | 自己起 Spring Boot，访问 `localhost:8080` | H2 文件库 + 本地磁盘 | 不能，但能随便折腾 |
| **单机演示** | 地址带 `?demo=1`，或直接双击 html | 浏览器 localStorage | 不能，只适合没网时演示 |

判定就在 `api.js` 开头，按「本机后端 > 云域名 > 单机」的顺序：

```js
if (localServer && !forcedDemo)      App.mode = "server";  // localhost:8080
else if (useCloud)                   App.mode = "cloud";   // 发布域名，云库
else                                 App.mode = "demo";    // ?demo=1 / 双击 html / github.io
```

不知道当前连的是哪套？登录后去「设置 · 账号信息」看**数据存储**那一行，会直接写出来。

### 云端这套是怎么接的

`web/cloud.js` 把同一批 REST 风格接口重新实现了一遍，底下换成云服务 SDK 的查询语句——和 `mock.js` 是同一个门面（`handle(method, url, body)`），所以 12 个页面完全不知道自己在跟谁说话。

- **账号**：`sg_users` 表，密码存 `SHA-256(email:password)`，不存明文；登录后用 localStorage 记住 `sg_users.id`。
- **照片**：上传时用 canvas 压两档——原图长边 1280px / q0.72 存 `data`，列表用的小图长边 420px / q0.62 存 `thumb`。列表只查 `thumb`，详情才取 `data`，一屏照片不至于把整张表拉下来。
- **权限**：相册和照片的改动（改名、删、设封面、恢复）都校验 `owner_id`；**读**是放开的——只要拿到链接，别人也能看这本相册和照片下的评论，这正是「查看图片的人也能看到评论」那条需求。
- **SDK**：`web/vendor/workbuddy-cloud.js` 是本地一份（71 KB），不走 CDN，现场网络抽风也不至于整页打不开。

云端的表结构和本地 H2 那套是一一对应的：

| 云端表 | 对应本地表 | 说明 |
| --- | --- | --- |
| `sg_users` | `t_user` | 邮箱唯一，`role=1` 是管理员 |
| `sg_categories` | `t_category` | 全局共用，只有管理员能建能删 |
| `sg_albums` | `t_album` | `owner_id` + `cover_photo_id` + `invite_code` |
| `sg_photos` | `t_photo` | 云端把图存 `data`/`thumb` 两个 text 字段，本地存的是文件 key |
| `sg_comments` | `t_comment` | `parent_id` 为空就是主楼 |
| `sg_album_members` | `t_album_member` | 相册内的管理员 / 成员 / 访客；一作不在这张表里 |
| `sg_album_categories` | `t_album_category` | 相册内的小类别 |
| `sg_photo_like` | `t_photo_like` | `(photo_id, user_id, kind)` 唯一，`kind` 是 `like` / `fav` |

**关于把图存进库**：本地版把文件放磁盘、库里只记 key，这是正常做法；线上是静态托管，没有可写的文件系统，所以退一步把压缩后的图以 base64 存进 `sg_photos.data`。代价是列表查询要挑字段，好处是一张图跟着一条记录走，备份和跨设备都不用额外传文件。要上生产还是该换对象存储。

## 接口

统一前缀 `/api`，除登录、注册、找回密码外都要会话。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/register` | 注册并直接登录 |
| POST | `/auth/login` | 登录 |
| POST | `/auth/logout` | 退出 |
| GET | `/auth/me` | 当前用户 |
| PUT | `/auth/profile` | 改昵称 |
| PUT | `/auth/password` | 改密码 |
| GET | `/albums` | 我的相册 |
| POST | `/albums` | 新建相册 |
| PUT | `/albums/{id}` | 改名/换类别 |
| DELETE | `/albums/{id}` | 删相册 |
| PUT | `/albums/{id}/cover` | 设封面 |
| GET | `/albums/{id}/photos` | 相册内照片，分页 |
| POST | `/albums/{id}/photos` | 上传（multipart，字段名 `files`） |
| GET | `/photos/{id}` | 照片详情 |
| PUT | `/photos/{id}` | 改名 / 移动到别的相册 |
| POST | `/photos/{id}/toggle?kind=like\|fav` | 点赞 / 收藏，同一接口再点一次取消 |
| GET | `/photos/{id}/likes` | 这张照片的赞数、收藏数、我点没点 |
| GET | `/favorites` | 我收藏的照片 |
| DELETE | `/photos/{id}` | 移入回收站 |
| POST | `/photos/{id}/restore` | 从回收站恢复 |
| DELETE | `/photos/{id}/purge` | 彻底删除 |
| GET | `/recycle` | 回收站列表 |
| POST | `/recycle/restore-all` | 回收站全部恢复 |
| DELETE | `/recycle` | 清空回收站（真删） |
| GET | `/stats/storage` | 空间用量与照片/相册/点赞/收藏计数 |
| GET | `/photos/{id}/comments` | 评论列表 |
| POST | `/photos/{id}/comments` | 发评论/回复 |
| DELETE | `/comments/{id}` | 删评论 |
| GET | `/categories` | 类别列表（筛选用） |
| POST | `/categories` | 新建类别（**管理员**） |
| DELETE | `/categories/{id}` | 删类别，用它的相册自动变「未分类」（**管理员**） |
| GET | `/admin/categories` | 类别列表，多带每个类别的相册数 |
| POST/PUT/DELETE | `/admin/categories` | 类别维护（管理员） |
| GET | `/admin/overview` | 全站概览：相册/照片/占用/回收站/点赞/收藏 |
| GET | `/admin/users` | 用户列表，带 `primary` 标记基础管理员 |
| PUT | `/admin/users/{id}/status` | 停用/启用（基础管理员不可停用） |
| PUT | `/admin/users/{id}/role` | 设为 / 取消管理员（基础管理员不可降级） |
| GET | `/files/**` | 读图片，key 由服务端生成 |

## 数据库

九张表：`t_user`、`t_category`、`t_album`、`t_photo`、`t_comment`、`t_album_member`、`t_album_category`、`t_photo_like`、`t_login_log`。

几个刻意的取舍：

- 照片文件不进库，`t_photo` 只存 `file_key` 和 `thumb_key`。3 MB 一张塞 BLOB，备份、迁移、主从同步都会被拖慢。
- `t_album.photo_count` 是冗余计数，上传时加一、删除时减一。列表页不用 `count(*)`。
- `t_album.cover_photo_id` 是冗余引用，不加外键，封面照片删了就换一张。
- 删除是软删：改 `status` 和 `deleted_at`，文件不动；满 30 天才删文件再删记录，顺序不能反。

九张表都到第三范式：一格一个值；单列自增主键，没有部分依赖；类别名只存一份，靠 id 关联。

## 换成 MySQL

1. 执行 `db/mysql-schema.sql`
2. 改 `server/src/main/resources/application.yml`：

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/shiguang_album?useSSL=false&serverTimezone=Asia/Shanghai&characterEncoding=utf8
    driver-class-name: com.mysql.cj.jdbc.Driver
    username: root
    password: 你的密码
  sql:
    init:
      mode: never
```

3. 打包时加 `-Pmysql` 把驱动带进包里：`mvn -s settings.xml -Pmysql clean package -DskipTests`

## 已知限制

- 上传是一次请求传完，没做分片，也没有断点续传；文件多了会慢。
- 缩略图在上传时同步生成，大图会让那次请求多等几百毫秒。设计上写的是异步，代码里为了少一个线程池先同步做了。
- 找回密码没有邮件服务，直接按邮箱重置，只适合演示。
- 存储只有本地磁盘一个实现，`StoragePort` 留着，接 MinIO 只差一个适配器。
- 会话存在内存里，重启服务要重新登录。
- 云端这套没有服务端鉴权：写操作的身份校验在前端做，`sg_photos` 的读权限是公开的。课程项目够用，真上线要换成服务端会话 + 行级权限。
- 单机演示（`?demo=1`）的数据在浏览器 localStorage 里，清缓存就没了；上传的图会被压到长边 1100px。
- 云端把压缩后的图存进数据库，图多了表会变大，长期方案是换对象存储。

## 更新记录

| 日期 | 改了什么 |
| --- | --- |
| 2026-12-29 | **仓库改为开箱即跑**：移除答辩 PPT、讲稿、答辩手册、需求报告等课程文档；提交 `server/target/album-server-1.0.0.jar`、`server/data/` 演示库与示例照片、`.vscode/` 一键运行配置（F5 / `node .vscode/dev-run.js`）；README 的「跑起来」按新方式重写 |
| 2026-12-27 | **对齐答辩审计**：`db/mysql-schema.sql` 的 `t_photo` 补 `album_category_id / zone / review` 三列并清理旧注释；`application.yml` 单次请求上限改为 60MB；`AdminUserView` 补 `isAdmin()`；`theme.css` 补暗色排序框与时间不折行；`manage.html` 面包屑「后台」改「我的相册」；docs 补 39 页结构化分析与设计答辩 PPT、4 分半讲稿、代码答辩手册与答辩问答准备 |
| 2026-12-02 | **岩彩背景 + 灯箱缩放拖动**：skin.js 注入柔光 orb + 敦煌波浪线 + 金箔尘埃背景层；相册卡片状态胶囊（公开/私密·N 张 + 最近更新）、两列网格 featured 跨整行；照片墙改瀑布流 + 封面/序号角标；照片详情加底部缩略图条、右侧玻璃检查器；灯箱支持滚轮缩放、按住拖动平移、左右悬浮箭头切换 |
| 2026-12-02 | **版式对齐组员 React 版**：左侧竖排左轨改成顶部悬浮胶囊导航（logo + 导航 + 设置头像横排），内容区居中 max-w-1380；登录/注册/找回页居中 + 右侧玻璃卡片；相册卡片玻璃化三列、第一张 featured 大卡；加撒金尘埃背景 |
| 2026-12-02 | **换成岩彩视觉**：把组员 React 版（敦煌群青·撒金深色 + 宣纸岩彩浅色）整套皮肤搬进 `web/`，14 页统一换皮，深色为默认、右上角可切浅色；只改外观，功能与数据层不动 |
| 2026-12-02 | **去掉相册「一键打包下载」**：图片都压在库里，前端拼 zip 对大相册又慢又占内存，取图还是逐张点 |
| 2026-12-01 | **六项功能补齐**：照片改名/移动相册、点赞与收藏（带收藏页）、大图灯箱（缩放/旋转/自动播放）、回收站全部恢复与清空、个人空间用量 |
| 2026-12-01 | **后台改成管全站**：共享版里能看到所有人的相册、照片和用户，不再是「只看得见本机」；新增六项数据概览 |
| 2026-12-01 | **管理员体系**：基础管理员 `admin@shiguang.local` 唯一且不可停用/降级，其他账号可加管理员也能取消 |
| 2026-12-01 | **大类别收归全站管理员**：普通用户看不到「＋」和删除叉；版式改成左侧竖排大图标块，和相册内小类别视觉区分 |
| 2026-12-01 | **筛选条重构**：「全部 / 未分类」单独一组，不再和类别挤成一排；相册卡片点类别小标就能换类别，不分类的相册也能随时归类 |
| 2026-12-01 | **后台两页重做**：类别支持改排序号与搜索，用户支持状态筛选、搜索、分页；非管理员访问显示权限说明卡，不再是一张全 0 空表 |
| 2026-12-01 | **类别可以删了**：筛选条每个类别后带 ×，删掉后相册变「未分类」；后台同步这套行为 |
| 2026-12-01 | 运行模式判定补上「本机后端」一档，设置页新增「数据存储」一行，直接看出连的是哪套库 |
| 2026-12-01 | **云端共享版上线**，换设备登录看到同一份数据；补 `db/cloud-pg-*.sql` 与 `docs/云端版说明.md` |
| 2026-12-01 | 登录/注册页改版：左侧换成实拍图，文案改为「记录美好生活 · 留住每一道光」 |
| 2026-12-01 | 照片详情加「复制链接」；评论对所有能查看照片的人可见，删除仍只限作者 |
| 2026-11-30 | 列表/详情页空态卡片可点击，补上「传照片进来」入口 |

## 项目地址

| 用途 | 地址 |
| --- | --- |
| **云端共享版**（换设备登录看同一份数据） | <https://shiguang-album-08195.app.workbuddy.host/?sharecode=QRYE4NG32J> |
| 单机演示版（GitHub Pages，数据只在本机浏览器） | <https://ne-xus23.github.io/album-system/> |
| 源码仓库 | <https://github.com/ne-xus23/album-system> |
| 打包下载，不想装 git 就走这个（含可运行 jar） | <https://github.com/ne-xus23/album-system/archive/refs/heads/main.zip> |
| 项目文档 | [`docs/`](docs/) |

## 文档

`docs/` 只保留跟应用运行、云端部署有关的说明，课程答辩 / 报告类文档不再放进仓库。

- [`docs/云端版说明.md`](docs/云端版说明.md)：云端共享版怎么接、八张表怎么建、跨域白名单实测结论、发布卡在上传时怎么排查
- [`docs/screenshots/`](docs/screenshots/)：README 里引用的界面截图
- `db/cloud-pg-schema.sql` / `db/cloud-pg-seed.sql`：云端 PostgreSQL 建表与示例数据（`db/mysql-schema.sql` 是本地 MySQL 版）

## 小组分工

| 成员 | 负责部分 |
| --- | --- |
| 毛栋 | 整体与体系结构 |
| 尤周 | 类模型 |
| 惠宇 | 注册与登录 |
| 张凌一 | 上传与状态 |
| 刘子玉 | 表结构 |
| 杨宇浩 | 索引与建表 |
| 李少威 | 界面与部署 |

## 一起改

仓库是公开的，谁都能看、能提。

- 只想看看：直接 clone 下来按上面「跑起来」走一遍。
- 想改代码：先 fork，在自己的分支上改，改完提 Pull Request。提交前请确认 `mvn -s settings.xml clean package -DskipTests` 能过。
- 改前端：`web/` 里的页面不用构建，改完刷新浏览器就行；重新打包会自动带进 jar 的 `static/`。
- 改后端：代码在 `server/src/main/java/com/shiguang/album/`，分层是 `web → service → repository → jdbc`，加接口请照这个方向走，不要反向依赖。
- 遇到问题：开 Issue 说明复现步骤和报错信息。

改数据库表结构时，`schema-h2.sql` 和 `db/mysql-schema.sql` 两份都要同步改，否则换库会挂。
