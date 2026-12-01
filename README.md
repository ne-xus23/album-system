# 拾光相册 · 电子相册系统

南京师范大学　面向对象设计　第四小组

一套能真正跑起来的电子相册：注册登录、建相册、传照片、写评论、回收站，加上管理员用的类别和用户管理。主前端在 `frontend/`（React + Vite + TypeScript），后端 Spring Boot 3，数据库默认用 H2（免安装），要切 MySQL 也有现成脚本和配置。仓库里的 `web/` 是早期原生静态页（legacy），只留着兼容 GitHub Pages 静态演示，不再打进后端 jar。

**在线试一下**：<https://ne-xus23.github.io/album-system/>

不用装任何东西，点开就能登录、建相册、传照片、写评论。管理员账号 `admin@shiguang.local` / `admin123`。

> 这是**演示版**：GitHub Pages 只能放静态页面，跑不了 Java，所以数据存在你自己浏览器的 localStorage 里——能完整走通全部流程，但换台电脑就看不到了。要真存文件、多端同步，按下面「跑起来」在本地起后端。

## 界面

| 登录 | 我的相册 |
| --- | --- |
| ![登录](docs/screenshots/01-login.png) | ![我的相册](docs/screenshots/02-albums.png) |

| 相册里的照片墙 | 照片详情与评论 |
| --- | --- |
| ![照片墙](docs/screenshots/03-album-detail.png) | ![照片详情](docs/screenshots/04-photo.png) |

| 上传 | 回收站 |
| --- | --- |
| ![上传](docs/screenshots/05-upload.png) | ![回收站](docs/screenshots/06-recycle.png) |

| 后台·用户管理 | 后台·类别管理 |
| --- | --- |
| ![用户管理](docs/screenshots/07-admin-users.png) | ![类别管理](docs/screenshots/08-categories.png) |

截图里的照片是脚本生成的占位图，仓库不带真实照片数据；`server/data/` 已在 `.gitignore` 里，clone 下来是干净的库。

## 跑起来

想连真后端（数据落磁盘、能多端访问），按下面顺序先构建主前端，再打包启动后端。

环境要求：JDK 21、Maven 3.9+、Node.js 18+。第一次构建会下载依赖，国内建议给 Maven 带上 `-s settings.xml` 走阿里云镜像。

```bash
cd frontend
npm ci
npm run build

cd ../server
mvn -s settings.xml clean package -DskipTests
java -jar target/album-server-1.0.0.jar
```

打开 <http://localhost:8080>。

开发时想前后端分开热更新，可以一个终端起后端，另一个终端起 Vite 开发服务（自动代理 `/api` 到 8080）：

```bash
cd server && mvn -s settings.xml spring-boot:run
# 另一个终端
cd frontend && npm run dev
```

**两个现成账号**

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 管理员 | admin@shiguang.local | admin123 |
| 普通用户（演示号） | test@a.com | 123456（也可自行注册） |

第一次启动会自动建库、建表，写入管理员、演示普通账号、四个默认类别以及一本公开示例相册。数据落在 `server/data/`：`album.mv.db` 是库，`uploads/` 是照片文件。

## 功能

**账号**
- 注册：邮箱唯一、昵称 2–20 字、密码 6–32 位，前后端都校验，注册后自动登录
- 登录：密码存 SHA-256 摘要（邮箱当盐，恒定时间比对），不存明文；登录轮换会话 ID，会话 7 天
- 找回密码：两步流程，先申请 6 位数字验证码（10 分钟有效、最多试错 5 次、60 秒内不重发），演示环境把验证码打印到服务端控制台日志（`[模拟邮件]`），核验通过后重置密码；管理员账号不支持自助重置
- 改昵称、改密码、退出；修改或重置密码后，该账号其他在线会话会在下次请求时失效

**相册**
- 新建、编辑（改名 / 换类别 / 切换「仅自己可见」与「公开可见」）、删除（软删并同步将相册内照片移入回收站）、换封面
- 支持「我的相册」与「公开广场」切换，公开相册可复制分享链接供朋友浏览与评论（未登录打开链接会在登录后自动跳回）
- 按类别筛选，顶部统计相册数、照片数、回收站张数
- 卡片上的张数读的是相册表的冗余字段，不临时 count

**照片**
- 多选上传，支持拖拽；单张 10 MB 以内、单次请求 60 MB 以内，只收 jpg/jpeg/png/gif
- 上传时逐个校验扩展名与真实图片内容，坏的记原因跳过，好的照常入库
- 服务端用 JDK 自带 ImageIO 生成 480px 宽缩略图；`/api/files/**` 校验登录与照片归属/公开权限，非本人访问私密或回收站照片返回 404
- 照片详情：大图、尺寸、大小、上传时间、上一张/下一张（支持任意张数翻页）
- 删除进回收站，30 天内可恢复（若原相册已删除，恢复照片时自动一并恢复相册），到期由定时任务清理

**评论**
- 只有一层：主楼 + 回复，回复不能再回复；支持跨账号评论公开相册中的照片
- 评论作者、照片主人和管理员都能删；删除主楼时自动级联清理其下的回复

**后台**（`role = 1`）
- 类别：增、编辑（名称与排序号）、删除；有正常相册用着的类别删不掉，已软删相册的引用自动置空
- 用户：按昵称/邮箱搜索、分页、停用、启用；停用后在线会话下次请求立刻返回 401 失效；不能停用自己或其他管理员

## 技术栈

| 层 | 选型 |
| --- | --- |
| 主前端 | React 19 + TypeScript + Vite + Tailwind CSS（源码在 `frontend/`） |
| 旧版前端（legacy） | 原生 HTML / CSS / ES6（在 `web/`，仅保留给 GitHub Pages 静态演示） |
| 控制器 | Spring MVC，统一返回 `{code, message, data}` |
| 服务 | Spring `@Service`，事务开在服务方法上 |
| 持久 | `JdbcTemplate` 手写 SQL，SQL 只出现在 `repository/jdbc` |
| 存储 | `StoragePort` 接口 + 本地磁盘实现，可换 MinIO |
| 数据库 | H2（MySQL 兼容模式）；生产用 MySQL 8，脚本在 `db/` |

分层是按 package 切的，依赖只往下走：

```
web  →  service  →  repository  →  jdbc / storage
```

换 ORM 只动 `repository/jdbc` 这一层，`service` 一行不用改。

## 目录

```
.
├─ frontend/           主前端（React + Vite + TypeScript），构建产物 frontend/dist/ 打进 jar
├─ index.html          Pages 入口，只做一次跳转到 web/（见下方说明）
├─ web/                旧版原生前端（legacy，保留供 GitHub Pages 静态演示兼容）
├─ server/             Spring Boot 后端
│  ├─ src/main/java/com/shiguang/album/
│  │  ├─ domain/       实体
│  │  ├─ repository/   接口 + jdbc 实现
│  │  ├─ service/      业务与事务
│  │  ├─ web/          控制器
│  │  ├─ storage/      存储端口与实现
│  │  ├─ auth/         会话、密码、验证码存储、拦截器
│  │  └─ config/       拦截器注册、CORS、初始化数据
│  └─ src/main/resources/
│     ├─ application.yml
│     ├─ application-mysql.yml
│     └─ schema-h2.sql
├─ db/mysql-schema.sql MySQL 8 建表脚本
└─ docs/               需求报告、答辩 PPT、讲稿
```

根目录那个 `index.html` 只有一个 `location.replace("web/")`。因为 GitHub Pages 的"分支发布"只允许从仓库根或 `/docs` 出站，而前端源码在 `web/`，所以让它转一次身。本地跑后端时这个文件用不到。

## 演示模式是怎么做的

GitHub Pages 只能托管静态文件，Java 后端跑不了。为了让链接点开就能用，`web/mock.js` 把 25 个接口在浏览器里重新实现了一遍，数据放 localStorage——页面代码一行都没改。

判定在 `api.js` 里，三种情况自动进演示模式：域名是 `*.github.io`、直接用 `file://` 打开、或者地址加 `?demo=1`。本地跑真后端时这三条都不成立，请求照常发到 8080，`mock.js` 根本不会下载：

```js
App.demo = location.protocol === "file:" || /\.github\.io$/.test(location.hostname) || demoFlag;
```

上传在演示版里由 canvas 压到长边 1100px、质量 0.72 再存本地，所以能真的传图、真的刷新还在，但浏览器存储只有几 MB，塞满了会提示去回收站彻底删几张。

要在本地看演示版效果：`cd web && python -m http.server 8080`，然后开 <http://localhost:8080/?demo=1>。

## 接口

统一前缀 `/api`，除登录、注册、找回密码外都要会话。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/register` | 注册并直接登录 |
| POST | `/auth/login` | 登录 |
| POST | `/auth/logout` | 退出 |
| GET | `/auth/me` | 当前用户 |
| PUT | `/auth/profile` | 改昵称 |
| PUT | `/auth/password` | 改密码（刷新当前会话，其余旧会话失效） |
| POST | `/auth/forgot/code` | 发送找回密码 6 位验证码（控制台日志输出，不暴露账号是否存在） |
| POST | `/auth/forgot` | 核验邮箱与 6 位验证码后重置密码（管理员不可用） |
| GET | `/albums` | 我的相册 |
| GET | `/albums/public` | 公开广场相册列表（支持 `categoryId` 筛选） |
| POST | `/albums` | 新建相册（支持 `visibility` 0 私密 / 1 公开） |
| GET | `/albums/{id}` | 相册详情（本人或公开相册可读） |
| PUT | `/albums/{id}` | 编辑相册（改名/换类别/改可见性） |
| DELETE | `/albums/{id}` | 删相册（同步将相册内照片移入回收站） |
| PUT | `/albums/{id}/cover` | 设封面 |
| GET | `/albums/{id}/photos` | 相册内照片，分页 |
| POST | `/albums/{id}/photos` | 上传（multipart，字段名 `files`） |
| GET | `/photos/{id}` | 照片详情 |
| DELETE | `/photos/{id}` | 移入回收站 |
| POST | `/photos/{id}/restore` | 从回收站恢复 |
| DELETE | `/photos/{id}/purge` | 彻底删除 |
| GET | `/recycle` | 回收站列表 |
| GET | `/photos/{id}/comments` | 评论列表 |
| POST | `/photos/{id}/comments` | 发评论/回复 |
| DELETE | `/comments/{id}` | 删评论 |
| GET | `/categories` | 类别列表（筛选用） |
| GET | `/admin/categories` | 类别列表，多带每个类别的相册数 |
| POST/PUT/DELETE | `/admin/categories` | 类别维护 |
| GET | `/admin/users` | 用户列表 |
| PUT | `/admin/users/{id}/status` | 停用/启用 |
| GET | `/files/**` | 读图片，校验登录与照片归属/公开权限 |

## 数据库

六张表：`t_user`、`t_category`、`t_album`、`t_photo`、`t_comment`、`t_login_log`。

几个刻意的取舍：

- 照片文件不进库，`t_photo` 只存 `file_key` 和 `thumb_key`。3 MB 一张塞 BLOB，备份、迁移、主从同步都会被拖慢。
- `t_album.photo_count` 是冗余计数，上传时加一、删除时减一。列表页不用 `count(*)`。
- `t_album.cover_photo_id` 是冗余引用，不加外键，封面照片删了就换一张。
- 删除是软删：改 `status` 和 `deleted_at`，文件不动；彻底删除或到期清理时先删数据库记录，事务提交后再删磁盘文件，避免回滚丢图。

六张表都到第三范式：一格一个值；单列自增主键，没有部分依赖；类别名只存一份，靠 id 关联。

## 换成 MySQL

1. 执行 `db/mysql-schema.sql` 建库建表
2. 打包时带上 `-Pmysql` 把 MySQL 驱动打进 jar（打包前记得先跑 `cd frontend && npm ci && npm run build`）：

```bash
cd server
mvn -s settings.xml -Pmysql clean package -DskipTests
```

3. 用 `mysql` profile 启动，并通过环境变量或命令行参数传入连接信息（`server/src/main/resources/application-mysql.yml` 已关闭 H2 自动建表脚本）：

```bash
MYSQL_HOST=localhost MYSQL_USER=root MYSQL_PASSWORD=你的密码 \
  java -jar target/album-server-1.0.0.jar --spring.profiles.active=mysql
```

## 已知限制

- 上传是一次请求传完，没做分片，也没有断点续传；文件多了会慢。
- 缩略图在上传时同步生成，大图会让那次请求多等几百毫秒。设计上写的是异步，代码里为了少一个线程池先同步做了。
- 找回密码没有接真实 SMTP 邮件服务，6 位验证码打印在服务端控制台日志里，适合本地演示。
- 存储只有本地磁盘一个实现，`StoragePort` 留着，接 MinIO 只差一个适配器。
- 会话存在内存里，重启服务要重新登录。
- 演示版的数据在浏览器 localStorage 里，清缓存或换设备就没了；上传的图会被压到长边 1100px，只适合演示。

## 项目地址

| 用途 | 地址 |
| --- | --- |
| 在线演示，点开就能用 | <https://ne-xus23.github.io/album-system/> |
| 源码仓库 | <https://github.com/ne-xus23/album-system> |
| 打包下载，不想装 git 就走这个 | [Releases · v1.0.0](https://github.com/ne-xus23/album-system/releases/latest) |
| 设计文档 | [`docs/`](docs/) |

## 文档

`docs/` 里有需求分析报告、需求答辩 PPT、设计答辩 PPT 和配套讲稿。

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
- 改前端：主前端源码在 `frontend/`，改完执行 `npm run build` 生成 `frontend/dist/`，再打包后端会自动带进 jar 的 `static/`。`web/` 仅作 legacy 静态页保留，不建议再改。
- 改后端：代码在 `server/src/main/java/com/shiguang/album/`，分层是 `web → service → repository → jdbc`，加接口请照这个方向走，不要反向依赖。
- 遇到问题：开 Issue 说明复现步骤和报错信息。

改数据库表结构时，`schema-h2.sql` 和 `db/mysql-schema.sql` 两份都要同步改，否则换库会挂。
