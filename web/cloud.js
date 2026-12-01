/* 拾光相册 · 云端数据层
 *
 * 和 mock.js 对着写：对外还是 handle(method, url, body) 那一套，页面代码一行没改，
 * 里面换成了真正的共享库 —— 换台电脑、换个浏览器登录，看到的是同一份数据。
 *
 * 表结构（public schema）：
 *   sg_users       账号，密码存 SHA-256(email:password)
 *   sg_categories  类别，全局共用，用户自己建
 *   sg_albums      相册，owner_id 是 sg_users.id
 *   sg_photos      照片，data 存原图（base64），thumb 存列表用的小图
 *   sg_comments    评论，user_id 同上
 */
(function () {
  "use strict";

  var CFG = window.SHIGUANG_CLOUD || {};
  var SESSION_KEY = "shiguang.session.v2";
  /* 基础管理员：初始化数据里的那个账号，全站只有一个，不能被停用或取消 */
  var PRIMARY_EMAIL = "admin@shiguang.local";
  var cloud = null;
  var booting = null;

  function err(code, msg) {
    var e = new Error(msg);
    e.code = code;
    return e;
  }

  /* ---------------- 基础 ---------------- */

  function sdk() {
    return new Promise(function (resolve, reject) {
      if (window.WorkBuddyCloud) return resolve(window.WorkBuddyCloud);
      var s = document.createElement("script");
      /* 放在自己站点里，不依赖 CDN：断网/CDN 抽风时也能连上云端 */
      s.src = "vendor/workbuddy-cloud.js";
      s.onload = function () {
        if (window.WorkBuddyCloud) resolve(window.WorkBuddyCloud);
        else reject(new Error("云服务脚本没加载上"));
      };
      s.onerror = function () { reject(new Error("云服务脚本没加载上")); };
      document.head.appendChild(s);
    });
  }

  function ready() {
    if (cloud) return Promise.resolve(cloud);
    if (booting) return booting;
    booting = sdk().then(function (WB) {
      cloud = WB.createWorkBuddyCloud({
        endpoint: CFG.endpoint,
        oauthRelayBaseUrl: CFG.oauthRelayBaseUrl,
        publishableKey: CFG.publishableKey
      });
      return cloud;
    });
    return booting;
  }

  async function db() {
    await ready();
    return cloud.database;
  }

  function apiError(e) {
    var msg = (e && (e.message || e.details || e.hint)) || "云端读写失败";
    if (e && e.code === "23505") return err(409, "这个已经存在了");
    if (e && (e.code === "42P01" || e.code === "42501")) return err(500, "云端表还没准备好，刷新试试");
    return err(500, msg);
  }

  async function rows(builder) {
    var r = await builder;
    if (r.error) throw apiError(r.error);
    return r.data || [];
  }

  async function one(builder) {
    var list = await rows(builder);
    return list.length ? list[0] : null;
  }

  /* ---------------- 时间 ---------------- */

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function fmt(v) {
    if (!v) return "";
    var d = (v instanceof Date) ? v : new Date(v);
    if (isNaN(d.getTime())) return String(v).replace("T", " ").slice(0, 16);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())
      + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }

  function nowIso() { return new Date().toISOString(); }

  /* ---------------- 会话 ---------------- */

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }

  function setSession(u) {
    try {
      if (u) localStorage.setItem(SESSION_KEY, JSON.stringify({ id: u.id }));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* 隐私模式忽略 */ }
  }

  function userView(u) {
    if (!u) return null;
    return {
      id: Number(u.id), email: u.email, nickname: u.nickname,
      role: u.role, admin: u.role === 1, status: u.status, createdAt: fmt(u.created_at),
      primary: String(u.email || "").toLowerCase() === PRIMARY_EMAIL
    };
  }

  async function currentUser() {
    var s = getSession();
    if (!s || !s.id) throw err(401, "请先登录");
    var u = await one((await db()).from("sg_users").select("*").eq("id", s.id));
    if (!u) { setSession(null); throw err(401, "请先登录"); }
    if (u.status !== 1) { setSession(null); throw err(403, "这个账号被停用了"); }
    return u;
  }

  async function currentAdmin() {
    var u = await currentUser();
    if (u.role !== 1) throw err(403, "只有管理员能进这里");
    return u;
  }

  /* ---------------- 密码 ---------------- */

  async function hashPwd(email, pwd) {
    var raw = String(email).trim().toLowerCase() + ":" + pwd;
    var buf = new TextEncoder().encode(raw);
    var out = await crypto.subtle.digest("SHA-256", buf);
    return Array.prototype.map.call(new Uint8Array(out), function (b) {
      return ("0" + b.toString(16)).slice(-2);
    }).join("");
  }

  /* ---------------- 视图 ---------------- */

  function photoView(p, uid, album, comments, nameMap) {
    var url = p.data || p.thumb || "";
    return {
      id: Number(p.id), albumId: Number(p.album_id),
      albumName: album ? album.name : null,
      url: url, thumbUrl: p.thumb || url,
      originalName: p.original_name,
      sizeBytes: p.size_bytes, width: p.width, height: p.height,
      shotAt: null, createdAt: fmt(p.created_at), deletedAt: p.deleted_at ? fmt(p.deleted_at) : null,
      ownerNickname: album ? (album.owner_name || "") : "",
      uploaderId: Number(p.owner_id),
      uploaderName: (nameMap && nameMap[p.owner_id]) || (album && album.owner_name) || "",
      albumCategoryId: p.album_category_id == null ? null : Number(p.album_category_id),
      zone: Number(p.zone) || 0,
      review: Number(p.review) || 0,
      mine: Number(p.owner_id) === Number(uid),
      status: p.status,
      commentCount: comments ? comments.filter(function (c) { return Number(c.photo_id) === Number(p.id); }).length : 0
    };
  }

  function commentView(c, nameMap) {
    return {
      id: Number(c.id), photoId: Number(c.photo_id), userId: Number(c.user_id),
      parentId: c.parent_id == null ? null : Number(c.parent_id),
      content: c.content,
      nickname: (nameMap && nameMap[c.user_id]) || c.user_name || "已注销",
      avatarUrl: null,
      createdAt: fmt(c.created_at)
    };
  }

  function page(list, q) {
    var p = Math.max(1, Number(q.page) || 1);
    var s = Math.min(Math.max(1, Number(q.size) || 12), 60);
    return { items: list.slice((p - 1) * s, p * s), total: list.length, page: p, size: s };
  }

  /* ---------------- 相册角色 ----------------
   * 一作 = sg_albums.owner_id，只有一个人；
   * 其余人放在 sg_album_members：2 管理员 / 3 成员 / 4 访客。
   * 这里所有权限判断都从 role 推，页面只认 role + can，别自己在页面里猜。
   */
  var ROLE_NUM = { admin: 2, member: 3, guest: 4 };
  var ROLE_TEXT = { owner: "一作", admin: "管理员", member: "成员", guest: "访客" };

  function roleName(role) { return ROLE_TEXT[role] || "路人"; }

  function perms(role, album) {
    var isOwner = role === "owner";
    var isAdmin = role === "admin";
    var isMember = role === "member";
    var isGuest = role === "guest";
    var pub = Number(album && album.visibility) === 1;
    return {
      view: isOwner || (pub && !!role),
      editAlbum: isOwner || isAdmin,
      setVisibility: isOwner,
      manageCats: isOwner || isAdmin,
      uploadMain: isOwner || isAdmin,
      uploadMember: isMember,
      comment: isOwner || isAdmin || isMember,
      review: isOwner || isAdmin,
      deleteMain: isOwner || isAdmin,
      deleteOwnMemberPhoto: isMember,
      manageMembers: isOwner || isAdmin,
      grantAdmin: isOwner,
      transfer: isOwner,
      invite: isOwner || isAdmin,
      removeAlbum: isOwner
    };
  }

  async function memberRow(albumId, uid) {
    return one((await db()).from("sg_album_members").select("*")
      .eq("album_id", Number(albumId)).eq("user_id", Number(uid)));
  }

  async function roleOf(album, uid) {
    if (Number(album.owner_id) === Number(uid)) return "owner";
    var mr = await memberRow(album.id, uid);
    if (!mr) return null;
    if (Number(mr.role) === 2) return "admin";
    if (Number(mr.role) === 3) return "member";
    return "guest";
  }

  async function roleMapFor(ids, uid) {
    if (!ids.length) return {};
    var list = await rows((await db()).from("sg_album_members").select("album_id,role")
      .eq("user_id", Number(uid)).in("album_id", ids));
    var map = {};
    list.forEach(function (r) {
      map[r.album_id] = Number(r.role) === 2 ? "admin" : (Number(r.role) === 3 ? "member" : "guest");
    });
    return map;
  }

  /* 读相册前先过这道：私密相册只有一作能进，公开相册要有身份（一作/成员/访客） */
  async function requireAlbum(uid, albumId) {
    var al = await one((await db()).from("sg_albums").select("*").eq("id", Number(albumId)));
    if (!al || Number(al.status) !== 0) throw err(404, "相册不存在");
    var role = await roleOf(al, uid);
    if (!perms(role, al).view) {
      if (Number(al.visibility) !== 1) throw err(403, "这本相册是私密的，只有一作能看");
      throw err(403, "你还不是这本相册的成员，先用邀请码加入");
    }
    return { album: al, role: role };
  }

  /* 生成 6 位邀请码：26 小写 + 26 大写 + 10 数字，逐位随机；查库确认全局唯一 */
  var CODE_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

  function randomCode() {
    var out = "";
    var buf = new Uint32Array(6);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
    else for (var k = 0; k < 6; k++) buf[k] = Math.floor(Math.random() * 4294967296);
    for (var i = 0; i < 6; i++) out += CODE_CHARS[buf[i] % CODE_CHARS.length];
    return out;
  }

  async function uniqueCode() {
    for (var i = 0; i < 12; i++) {
      var c = randomCode();
      var hit = await one((await db()).from("sg_albums").select("id").eq("invite_code", c));
      if (!hit) return c;
    }
    throw err(500, "邀请码生成失败，再试一次");
  }

  function parse(url) {
    var qi = url.indexOf("?");
    var path = qi < 0 ? url : url.slice(0, qi);
    var q = {};
    if (qi >= 0) {
      url.slice(qi + 1).split("&").forEach(function (kv) {
        if (!kv) return;
        var i = kv.indexOf("=");
        var k = i < 0 ? kv : kv.slice(0, i);
        var v = i < 0 ? "" : kv.slice(i + 1);
        q[decodeURIComponent(k)] = decodeURIComponent(v);
      });
    }
    return { path: path, q: q };
  }

  /* 相册视图：cover 从封面照片的 thumb 来，photoCount 现算；再带上当前用户在这本相册里的身份 */
  async function albumViews(list, uid) {
    if (!list.length) return [];
    var D = await db();
    var ids = list.map(function (a) { return Number(a.id); });
    var photos = await rows(D.from("sg_photos").select("id,album_id,thumb,zone,review,status")
      .in("album_id", ids).eq("status", 0));

    var coverIds = list.map(function (a) { return Number(a.cover_photo_id); }).filter(function (x) { return x; });
    var covers = coverIds.length
      ? await rows(D.from("sg_photos").select("id,thumb").in("id", coverIds))
      : [];
    var coverMap = {};
    covers.forEach(function (c) { coverMap[c.id] = c.thumb; });
    var cats = await rows(D.from("sg_categories").select("id,name"));
    var catMap = {};
    cats.forEach(function (c) { catMap[c.id] = c.name; });

    var myRoles = await roleMapFor(ids, uid);
    var mems = await rows(D.from("sg_album_members").select("album_id,role").in("album_id", ids));

    return list.map(function (a) {
      var mine = Number(a.owner_id) === Number(uid);
      var role = mine ? "owner" : (myRoles[a.id] || null);
      var can = perms(role, a);
      var ever = photos.filter(function (p) { return Number(p.album_id) === Number(a.id); });
      var mainN = ever.filter(function (p) { return Number(p.zone) !== 1; }).length;
      var pendingN = ever.filter(function (p) { return Number(p.zone) === 1 && Number(p.review) === 1; }).length;
      var memberN = mems.filter(function (m) { return Number(m.album_id) === Number(a.id); }).length;
      var pub = Number(a.visibility) === 1;
      /* 没设自定义封面就用最新一张主区照片顶上，和本机后端保持一致 */
      var manualThumb = a.cover_photo_id ? (coverMap[a.cover_photo_id] || null) : null;
      var firstMain = ever.filter(function (p) { return Number(p.zone) !== 1; });
      firstMain.sort(function (x, y) { return Number(y.id) - Number(x.id); });
      var coverUrl = manualThumb || (firstMain.length ? (firstMain[0].thumb || null) : null);
      return {
        id: Number(a.id), ownerId: Number(a.owner_id), ownerName: a.owner_name || "",
        name: a.name,
        categoryId: a.category_id == null ? null : Number(a.category_id),
        categoryName: a.category_id == null ? null : (catMap[a.category_id] || null),
        photoCount: mainN,
        pendingCount: pendingN,
        memberCount: memberN,
        coverPhotoId: a.cover_photo_id == null ? null : Number(a.cover_photo_id),
        coverUrl: coverUrl,
        visibility: pub ? 1 : 0,
        inviteCode: (can.invite && pub) ? (a.invite_code || null) : null,
        hasInvite: !!a.invite_code,
        role: role, roleName: roleName(role), can: can,
        mine: mine,
        createdAt: fmt(a.created_at), updatedAt: fmt(a.updated_at)
      };
    });
  }

  /* ---------------- 路由 ---------------- */

  async function handle(method, url, body) {
    body = body || {};
    var u = parse(url);
    var m;
    var D = await db();

    /* ---- 账号 ---- */
    if (u.path === "/api/auth/login" && method === "POST") {
      var email = String(body.email || "").trim().toLowerCase();
      var user = await one(D.from("sg_users").select("*").eq("email", email));
      if (!user) throw err(400, "邮箱或密码不对");
      var h = await hashPwd(email, String(body.password || ""));
      if (user.pwd_hash !== h) throw err(400, "邮箱或密码不对");
      if (user.status !== 1) throw err(403, "这个账号被停用了");
      setSession(user);
      return userView(user);
    }

    if (u.path === "/api/auth/register" && method === "POST") {
      var e2 = String(body.email || "").trim();
      var nick = String(body.nickname || "").trim();
      var pwd = String(body.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e2)) throw err(400, "邮箱格式不对");
      if (nick.length < 2 || nick.length > 20) throw err(400, "昵称写 2 到 20 个字");
      if (pwd.length < 6 || pwd.length > 32) throw err(400, "密码 6 到 32 位");

      var lower = e2.toLowerCase();
      var dup = await one(D.from("sg_users").select("id").eq("email", lower));
      if (dup) throw err(409, "这个邮箱已经注册过了");

      var created = await rows(D.from("sg_users")
        .insert({ email: lower, nickname: nick, pwd_hash: await hashPwd(lower, pwd), role: 0, status: 1 })
        .select());
      var nu = created[0];
      setSession(nu);
      return userView(nu);
    }

    if (u.path === "/api/auth/logout" && method === "POST") {
      setSession(null);
      return null;
    }

    if (u.path === "/api/auth/me" && method === "GET") {
      return userView(await currentUser());
    }

    if (u.path === "/api/auth/profile" && method === "PUT") {
      var cu = await currentUser();
      var n2 = String(body.nickname || "").trim();
      if (n2.length < 2 || n2.length > 20) throw err(400, "昵称写 2 到 20 个字");
      var upd = await rows(D.from("sg_users").update({ nickname: n2 }).eq("id", cu.id).select());
      if (!upd.length) throw err(500, "改不动，刷新再试");
      return userView(upd[0]);
    }

    if (u.path === "/api/auth/password" && method === "PUT") {
      var cu2 = await currentUser();
      if (cu2.pwd_hash !== await hashPwd(cu2.email, String(body.oldPassword || ""))) {
        throw err(400, "原密码不对");
      }
      var np = String(body.newPassword || "");
      if (np.length < 6 || np.length > 32) throw err(400, "新密码 6 到 32 位");
      await rows(D.from("sg_users").update({ pwd_hash: await hashPwd(cu2.email, np) }).eq("id", cu2.id).select());
      return null;
    }

    if (u.path === "/api/auth/forgot" && method === "POST") {
      var e3 = String(body.email || "").trim().toLowerCase();
      var fu = await one(D.from("sg_users").select("id,email").eq("email", e3));
      if (!fu) throw err(404, "没有这个邮箱");
      var np2 = String(body.newPassword || "");
      if (np2.length < 6 || np2.length > 32) throw err(400, "密码 6 到 32 位");
      await rows(D.from("sg_users").update({ pwd_hash: await hashPwd(e3, np2) }).eq("id", fu.id).select());
      return null;
    }

    /* ---- 相册 ---- */
    if (u.path === "/api/albums" && method === "GET") {
      var uid = (await currentUser()).id;
      var mineList = await rows(D.from("sg_albums").select("*").eq("owner_id", uid).eq("status", 0));
      mineList.sort(function (a, b) { return String(b.updated_at) < String(a.updated_at) ? -1 : 1; });
      return albumViews(mineList, uid);
    }

    /* 凭邀请码进来的相册：只列公开的，转私密后自动从列表消失 */
    if (u.path === "/api/albums/joined" && method === "GET") {
      var uj = await currentUser();
      var joins = await rows(D.from("sg_album_members").select("album_id,role").eq("user_id", uj.id));
      if (!joins.length) return [];
      var jids = joins.map(function (x) { return Number(x.album_id); });
      var jl = await rows(D.from("sg_albums").select("*").in("id", jids).eq("status", 0).eq("visibility", 1));
      jl.sort(function (a, b) { return String(b.updated_at) < String(a.updated_at) ? -1 : 1; });
      return albumViews(jl, uj.id);
    }

    if (u.path === "/api/albums" && method === "POST") {
      var me0 = await currentUser();
      var name = String(body.name || "").trim();
      if (!name) throw err(400, "相册名不能空着");
      if (name.length > 30) throw err(400, "相册名最多 30 个字");
      var made = await rows(D.from("sg_albums").insert({
        owner_id: me0.id, owner_name: me0.nickname, name: name,
        category_id: body.categoryId == null ? null : Number(body.categoryId),
        visibility: Number(body.visibility) === 1 ? 1 : 0,
        status: 0
      }).select());
      var views = await albumViews(made, me0.id);
      return views[0];
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)$/))) {
      var aid = Number(m[1]);
      var me1 = await currentUser();
      var got = await requireAlbum(me1.id, aid);
      var al = got.album;
      var can1 = perms(got.role, al);

      if (method === "GET") {
        var v = await albumViews([al], me1.id);
        v[0].role = got.role;
        v[0].roleName = roleName(got.role);
        v[0].can = can1;
        return v[0];
      }

      if (!can1.editAlbum) throw err(403, "只有一作和管理员能改相册");

      if (method === "PUT") {
        var patch = { updated_at: nowIso() };
        if (body.name !== undefined) {
          var nn = String(body.name || "").trim();
          if (!nn) throw err(400, "相册名不能空着");
          if (nn.length > 30) throw err(400, "相册名最多 30 个字");
          patch.name = nn;
        }
        if (body.categoryId !== undefined) {
          patch.category_id = body.categoryId == null ? null : Number(body.categoryId);
        }
        if (body.visibility !== undefined) {
          if (!can1.setVisibility) throw err(403, "只有一作能改公开/私密");
          patch.visibility = Number(body.visibility) === 1 ? 1 : 0;
        }
        var out = await rows(D.from("sg_albums").update(patch).eq("id", aid).select());
        var vv = await albumViews(out, me1.id);
        return vv[0];
      }

      if (method === "DELETE") {
        if (!can1.removeAlbum) throw err(403, "只有一作能删相册");
        await rows(D.from("sg_albums").update({ status: 1, updated_at: nowIso() }).eq("id", aid).select());
        await rows(D.from("sg_photos")
          .update({ status: 1, deleted_at: nowIso() }).eq("album_id", aid).eq("status", 0).select());
        return null;
      }
    }

    /* 当前用户在这本相册里的身份与能力，页面据此决定显示什么 */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/role$/)) && method === "GET") {
      var meRole = await currentUser();
      var gotR = await requireAlbum(meRole.id, m[1]);
      var canR = perms(gotR.role, gotR.album);
      var mrN = await rows(D.from("sg_album_members").select("id").eq("album_id", Number(m[1])));
      var pendR = await rows(D.from("sg_photos").select("id").eq("album_id", Number(m[1]))
        .eq("status", 0).eq("zone", 1).eq("review", 1));
      return {
        role: gotR.role, roleName: roleName(gotR.role), can: canR,
        ownerId: Number(gotR.album.owner_id), ownerName: gotR.album.owner_name || "",
        visibility: Number(gotR.album.visibility) === 1 ? 1 : 0,
        inviteCode: canR.invite ? (gotR.album.invite_code || null) : null,
        memberCount: mrN.length, pendingCount: pendR.length
      };
    }

    /* 生成 / 重新生成邀请码：只有公开相册能给，一作和管理员都能给 */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/invite$/)) && method === "POST") {
      var meI = await currentUser();
      var gotI = await requireAlbum(meI.id, m[1]);
      if (!perms(gotI.role, gotI.album).invite) throw err(403, "只有一作和管理员能生成邀请码");
      if (Number(gotI.album.visibility) !== 1) throw err(400, "私密相册没有邀请码，先改成公开");
      var code = await uniqueCode();
      await rows(D.from("sg_albums").update({ invite_code: code, updated_at: nowIso() })
        .eq("id", Number(m[1])).select());
      return { inviteCode: code };
    }

    /* 成员列表：一作在最前，其余按加入时间 */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/members$/)) && method === "GET") {
      var meM = await currentUser();
      var gotM = await requireAlbum(meM.id, m[1]);
      var canM = perms(gotM.role, gotM.album);
      var ownerUser = await one(D.from("sg_users").select("id,nickname,email").eq("id", gotM.album.owner_id));
      var mrows = await rows(D.from("sg_album_members").select("*").eq("album_id", Number(m[1])));
      var mids = mrows.map(function (x) { return Number(x.user_id); });
      var musers = mids.length ? await rows(D.from("sg_users").select("id,nickname,email").in("id", mids)) : [];
      var umap = {};
      musers.forEach(function (x) { umap[x.id] = x; });
      mrows.sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : 1; });
      var list = [{
        userId: Number(gotM.album.owner_id), nickname: (ownerUser && ownerUser.nickname) || gotM.album.owner_name || "一作",
        email: (canM.manageMembers && ownerUser) ? ownerUser.email : "",
        role: "owner", roleName: "一作", joinedAt: fmt(gotM.album.created_at), isMe: Number(gotM.album.owner_id) === Number(meM.id)
      }];
      mrows.forEach(function (x) {
        var uu = umap[x.user_id];
        var r = Number(x.role) === 2 ? "admin" : (Number(x.role) === 3 ? "member" : "guest");
        list.push({
          userId: Number(x.user_id), nickname: (uu && uu.nickname) || x.nickname || "已注销",
          email: canM.manageMembers && uu ? uu.email : "",
          role: r, roleName: roleName(r), joinedAt: fmt(x.created_at),
          isMe: Number(x.user_id) === Number(meM.id)
        });
      });
      return { items: list, can: canM, me: meM.id };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/members\/(\d+)$/))) {
      var meM2 = await currentUser();
      var gotM2 = await requireAlbum(meM2.id, m[1]);
      var canM2 = perms(gotM2.role, gotM2.album);
      var targetUid = Number(m[2]);
      var targetRow = await memberRow(m[1], targetUid);
      if (!targetRow) throw err(404, "这个人不在这本相册里");
      var tr = Number(targetRow.role);

      if (method === "PUT") {
        if (!canM2.grantAdmin) throw err(403, "只有一作能调整成员身份");
        var want = String(body.role || "");
        if (!ROLE_NUM[want]) throw err(400, "身份只能是管理员、成员或访客");
        if (want === "admin" && Number(targetUid) === Number(gotM2.album.owner_id)) throw err(400, "一作不需要设管理员");
        await rows(D.from("sg_album_members").update({ role: ROLE_NUM[want] }).eq("id", targetRow.id).select());
        return { userId: targetUid, role: want, roleName: roleName(want) };
      }

      if (method === "DELETE") {
        if (!canM2.manageMembers) throw err(403, "只有一作和管理员能移除成员");
        if (tr === 2 && !canM2.grantAdmin) throw err(403, "管理员不能移除其他管理员");
        if (Number(targetUid) === Number(gotM2.album.owner_id)) throw err(400, "不能移除一作");
        await rows(D.from("sg_album_members").delete().eq("id", targetRow.id).select());
        return null;
      }
    }

    /* 转移一作：新一作进主位，原一作默认降为普通成员 */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/transfer$/)) && method === "POST") {
      var meT = await currentUser();
      var gotT = await requireAlbum(meT.id, m[1]);
      if (!perms(gotT.role, gotT.album).transfer) throw err(403, "只有一作能转移身份");
      var toUid = Number(body.userId);
      if (!toUid || toUid === Number(meT.id)) throw err(400, "挑一个其他成员");
      var toRow = await memberRow(m[1], toUid);
      if (!toRow) throw err(404, "这个人不在这本相册里");
      var toUser = await one(D.from("sg_users").select("id,nickname,status").eq("id", toUid));
      if (!toUser || Number(toUser.status) !== 1) throw err(400, "这个账号现在不能用");

      await rows(D.from("sg_album_members").delete().eq("id", toRow.id).select());
      var oldRow = await memberRow(m[1], meT.id);
      if (oldRow) {
        await rows(D.from("sg_album_members").update({ role: 3 }).eq("id", oldRow.id).select());
      } else {
        await rows(D.from("sg_album_members").insert({
          album_id: Number(m[1]), user_id: meT.id, nickname: meT.nickname, role: 3
        }).select());
      }
      await rows(D.from("sg_albums").update({
        owner_id: toUid, owner_name: toUser.nickname, updated_at: nowIso()
      }).eq("id", Number(m[1])).select());
      return { ownerId: toUid, ownerName: toUser.nickname };
    }

    /* ---- 相册内类别：只属于这本相册，和全局类别是两套 ---- */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/categories$/))) {
      var meC = await currentUser();
      var gotC = await requireAlbum(meC.id, m[1]);
      var canC = perms(gotC.role, gotC.album);
      var albumCid = Number(m[1]);

      if (method === "GET") {
        var acl = await rows(D.from("sg_album_categories").select("*").eq("album_id", albumCid));
        acl.sort(function (a, b) { return (Number(a.sort_no) - Number(b.sort_no)) || (Number(a.id) - Number(b.id)); });
        var aph = await rows(D.from("sg_photos").select("album_category_id,zone,status").eq("album_id", albumCid).eq("status", 0));
        return acl.map(function (c) {
          var same = aph.filter(function (p) { return Number(p.album_category_id) === Number(c.id); });
          return {
            id: Number(c.id), albumId: albumCid, name: c.name, sortNo: Number(c.sort_no),
            createdAt: fmt(c.created_at),
            photoCount: same.filter(function (p) { return Number(p.zone) !== 1; }).length,
            memberCount: same.filter(function (p) { return Number(p.zone) === 1; }).length
          };
        });
      }

      if (!canC.manageCats) throw err(403, "只有一作和管理员能管相册类别");

      if (method === "POST") {
        var cn = String(body.name || "").trim();
        if (!cn || cn.length > 10) throw err(400, "类别名写 1 到 10 个字");
        var dup = await one(D.from("sg_album_categories").select("id").eq("album_id", albumCid).eq("name", cn));
        if (dup) throw err(409, "这本相册里已经有这个类别了");
        var maxRow = await rows(D.from("sg_album_categories").select("sort_no").eq("album_id", albumCid));
        var nextSort = maxRow.reduce(function (s, x) { return Math.max(s, Number(x.sort_no) || 0); }, 0) + 1;
        var madeC = await rows(D.from("sg_album_categories").insert({
          album_id: albumCid, name: cn, sort_no: body.sortNo == null ? nextSort : Number(body.sortNo)
        }).select());
        var c1 = madeC[0];
        return { id: Number(c1.id), albumId: albumCid, name: c1.name, sortNo: Number(c1.sort_no), createdAt: fmt(c1.created_at), photoCount: 0, memberCount: 0 };
      }

      if (method === "PUT") {
        var cidIn = Number(body.id);
        var cRow = await one(D.from("sg_album_categories").select("*").eq("id", cidIn).eq("album_id", albumCid));
        if (!cRow) throw err(404, "类别不存在");
        var ncn = String(body.name == null ? cRow.name : body.name).trim();
        if (!ncn || ncn.length > 10) throw err(400, "类别名写 1 到 10 个字");
        var dup2 = await one(D.from("sg_album_categories").select("id").eq("album_id", albumCid).eq("name", ncn));
        if (dup2 && Number(dup2.id) !== cidIn) throw err(409, "这本相册里已经有这个类别了");
        await rows(D.from("sg_album_categories").update({
          name: ncn, sort_no: body.sortNo == null ? Number(cRow.sort_no) : Number(body.sortNo)
        }).eq("id", cidIn).select());
        return { id: cidIn, albumId: albumCid, name: ncn };
      }
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/categories\/(\d+)$/)) && method === "DELETE") {
      var meC2 = await currentUser();
      var gotC2 = await requireAlbum(meC2.id, m[1]);
      if (!perms(gotC2.role, gotC2.album).manageCats) throw err(403, "只有一作和管理员能管相册类别");
      var delCid = Number(m[2]);
      var delC = await one(D.from("sg_album_categories").select("id").eq("id", delCid).eq("album_id", Number(m[1])));
      if (!delC) throw err(404, "类别不存在");
      var used = await rows(D.from("sg_photos").select("id").eq("album_category_id", delCid).eq("status", 0));
      if (used.length) {
        await rows(D.from("sg_photos").update({ album_category_id: null }).eq("album_category_id", delCid).select());
      }
      await rows(D.from("sg_album_categories").delete().eq("id", delCid).select());
      return { moved: used.length };
    }

    /* 设 / 取消封面：取消后自动回落到最新一张主区照片 */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/cover$/)) && (method === "PUT" || method === "DELETE")) {
      var aid2 = Number(m[1]);
      var me2 = await currentUser();
      var got2 = await requireAlbum(me2.id, aid2);
      if (!perms(got2.role, got2.album).editAlbum) throw err(403, "只有一作和管理员能换封面");
      await rows(D.from("sg_albums").update({
        cover_photo_id: method === "DELETE" || body.photoId == null ? null : Number(body.photoId),
        updated_at: nowIso()
      }).eq("id", aid2).select());
      return null;
    }

    /* 相册照片：主区走分页，成员区一次给全（数量通常不多） */
    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/photos$/))) {
      var aid3 = Number(m[1]);
      var me5 = await currentUser();

      if (method === "GET") {
        var gotP = await requireAlbum(me5.id, aid3);
        var canP = perms(gotP.role, gotP.album);
        var pl = await rows(D.from("sg_photos").select("*").eq("album_id", aid3).eq("status", 0));
        var catFilter = u.q.albumCategoryId;
        if (catFilter !== undefined && catFilter !== "") {
          var cf = catFilter === "none" ? null : Number(catFilter);
          pl = pl.filter(function (p) {
            var pc = p.album_category_id == null ? null : Number(p.album_category_id);
            return pc === cf;
          });
        }
        pl.sort(function (a, b) {
          if (a.created_at === b.created_at) return Number(b.id) - Number(a.id);
          return String(a.created_at) < String(b.created_at) ? 1 : -1;
        });
        var main = pl.filter(function (p) { return Number(p.zone) !== 1; });
        var memberZone = pl.filter(function (p) { return Number(p.zone) === 1; });

        var uids = {};
        pl.forEach(function (p) { uids[p.owner_id] = 1; });
        var idList = Object.keys(uids).map(Number);
        var us = idList.length ? await rows(D.from("sg_users").select("id,nickname").in("id", idList)) : [];
        var nm = {};
        us.forEach(function (x) { nm[x.id] = x.nickname; });

        var cs = pl.length
          ? await rows(D.from("sg_comments").select("photo_id").in("photo_id", pl.map(function (p) { return Number(p.id); })))
          : [];
        var pg = page(main.map(function (p) { return photoView(p, me5.id, gotP.album, cs, nm); }), u.q);
        pg.memberItems = memberZone.map(function (p) { return photoView(p, me5.id, gotP.album, cs, nm); });
        pg.pending = memberZone.filter(function (p) { return Number(p.review) === 1; }).length;
        pg.role = gotP.role;
        pg.can = canP;
        return pg;
      }
    }

    /* 成员区照片审核通过：从成员区挪进相册主区（类别不变） */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/approve$/)) && method === "PUT") {
      var meAp = await currentUser();
      var ap = await one(D.from("sg_photos").select("*").eq("id", Number(m[1])));
      if (!ap) throw err(404, "照片不存在");
      var gotAp = await requireAlbum(meAp.id, ap.album_id);
      if (!perms(gotAp.role, gotAp.album).review) throw err(403, "只有一作和管理员能审核");
      if (Number(ap.zone) !== 1) throw err(400, "这张照片不在成员区");
      await rows(D.from("sg_photos").update({ zone: 0, review: 0 }).eq("id", ap.id).select());
      var coverPatch = { updated_at: nowIso() };
      if (!gotAp.album.cover_photo_id) coverPatch.cover_photo_id = Number(ap.id);
      await rows(D.from("sg_albums").update(coverPatch).eq("id", ap.album_id).select());
      return null;
    }

    /* 邀请码加入：6 位，先查相册再定身份 */
    if ((m = u.path.match(/^\/api\/invites\/([A-Za-z0-9]{6})\/join$/)) && method === "POST") {
      var meJ = await currentUser();
      var invite = m[1];
      var jal = await one(D.from("sg_albums").select("*").eq("invite_code", invite));
      if (!jal || Number(jal.status) !== 0) throw err(404, "邀请码不对，或者这本相册已经不在了");
      if (Number(jal.visibility) !== 1) throw err(400, "这本相册已改成私密，邀请码失效了");
      if (Number(jal.owner_id) === Number(meJ.id)) throw err(400, "这是你自己的相册");

      var want2 = body.role === "member" ? "member" : "guest";
      var exists = await memberRow(jal.id, meJ.id);
      if (exists) {
        /* 已经是访客、这次选成员：升级；反过来不降级 */
        if (want2 === "member" && Number(exists.role) === 4) {
          await rows(D.from("sg_album_members").update({ role: 3 }).eq("id", exists.id).select());
        }
        return { albumId: Number(jal.id), role: want2 === "member" ? "member" : (Number(exists.role) === 2 ? "admin" : (Number(exists.role) === 3 ? "member" : "guest")), already: true };
      }
      await rows(D.from("sg_album_members").insert({
        album_id: Number(jal.id), user_id: meJ.id, nickname: meJ.nickname,
        role: ROLE_NUM[want2]
      }).select());
      return { albumId: Number(jal.id), role: want2, already: false };
    }

    /* ---- 照片 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)$/))) {
      var pid = Number(m[1]);
      var me6 = await currentUser();
      var ph = await one(D.from("sg_photos").select("*").eq("id", pid));
      if (!ph) throw err(404, "照片不存在");

      if (method === "GET") {
        if (ph.status !== 0) throw err(404, "照片不在正常状态，可能已经进了回收站");
        var gotPh = await requireAlbum(me6.id, ph.album_id);
        var pc = await rows(D.from("sg_comments").select("photo_id").eq("photo_id", pid));
        return photoView(ph, me6.id, gotPh.album, pc);
      }

      /* 改名 / 移动到自己的另一本相册 */
      if (method === "PUT") {
        if (Number(ph.status) !== 0) throw err(400, "回收站里的照片先恢复再改");
        var gotE = await requireAlbum(me6.id, ph.album_id);
        var canE = perms(gotE.role, gotE.album);
        var ownE = Number(ph.owner_id) === Number(me6.id);

        if (body.name != null) {
          if (!ownE && !canE.editAlbum) throw err(403, "只能给自己的照片改名");
          var nmE = String(body.name).trim();
          if (!nmE) throw err(400, "名字不能空着");
          if (nmE.length > 60) throw err(400, "名字最多 60 个字");
          await rows(D.from("sg_photos").update({ original_name: nmE }).eq("id", pid).select());
        }

        if (body.albumId != null) {
          if (Number(ph.zone) === 1) throw err(400, "成员区的照片要先审核进相册才能移动");
          if (!canE.editAlbum) throw err(403, "只有一作和管理员能移动照片");
          var toId = Number(body.albumId);
          if (toId !== Number(ph.album_id)) {
            var toAlb = await one(D.from("sg_albums").select("*").eq("id", toId));
            if (!toAlb || Number(toAlb.status) !== 0) throw err(404, "目标相册不存在");
            if (Number(toAlb.owner_id) !== Number(me6.id)) throw err(403, "只能挪到自己的相册里");
            await rows(D.from("sg_photos").update({ album_id: toId, album_category_id: null }).eq("id", pid).select());
            var fromId = Number(ph.album_id);
            var fromAlb = gotE.album;
            var patchF = { updated_at: nowIso() };
            if (fromAlb.cover_photo_id != null && Number(fromAlb.cover_photo_id) === pid) {
              var restF = await rows(D.from("sg_photos").select("id").eq("album_id", fromId).eq("status", 0).eq("zone", 0).order("created_at", { ascending: false }).limit(1));
              patchF.cover_photo_id = restF.length ? Number(restF[0].id) : null;
            }
            await rows(D.from("sg_albums").update(patchF).eq("id", fromId).select());
            var patchT = { updated_at: nowIso() };
            if (toAlb.cover_photo_id == null) patchT.cover_photo_id = pid;
            await rows(D.from("sg_albums").update(patchT).eq("id", toId).select());
          }
        }
        return null;
      }

      if (method === "DELETE") {
        if (ph.status !== 0) throw err(400, "这张照片已经在回收站了");
        var gotD = await requireAlbum(me6.id, ph.album_id);
        var canD = perms(gotD.role, gotD.album);

        /* 成员区：成员只能删自己传的，一作和管理员能删任何一张；这里直接真删，不进回收站 */
        if (Number(ph.zone) === 1) {
          var own = Number(ph.owner_id) === Number(me6.id);
          if (!canD.deleteMain && !(own && canD.deleteOwnMemberPhoto)) {
            throw err(403, "成员区的照片只能删自己传的");
          }
          await rows(D.from("sg_comments").delete().eq("photo_id", pid).select());
          await rows(D.from("sg_photo_like").delete().eq("photo_id", pid).select());
          await rows(D.from("sg_photos").delete().eq("id", pid).select());
          if (gotD.album.cover_photo_id != null && Number(gotD.album.cover_photo_id) === pid) {
            await rows(D.from("sg_albums").update({ cover_photo_id: null }).eq("id", gotD.album.id).select());
          }
          return { hard: true };
        }

        /* 主区：一作和管理员可删；成员不能删已经进相册的照片 */
        if (!canD.deleteMain) throw err(403, "成员不能删相册里的照片，只能删自己传在成员区的");
        await rows(D.from("sg_photos").update({ status: 1, deleted_at: nowIso() }).eq("id", pid).select());

        var oa = gotD.album;
        if (oa) {
          var patch2 = { updated_at: nowIso() };
          if (oa.cover_photo_id != null && Number(oa.cover_photo_id) === pid) {
            var rest = await rows(D.from("sg_photos").select("id").eq("album_id", oa.id).eq("status", 0).eq("zone", 0).order("created_at", { ascending: false }).limit(1));
            patch2.cover_photo_id = rest.length ? Number(rest[0].id) : null;
          }
          await rows(D.from("sg_albums").update(patch2).eq("id", oa.id).select());
        }
        return null;
      }
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/restore$/)) && method === "POST") {
      var ph2 = await one(D.from("sg_photos").select("*").eq("id", Number(m[1])));
      if (!ph2) throw err(404, "照片不存在");
      var me7 = await currentUser();
      if (Number(ph2.owner_id) !== Number(me7.id)) throw err(403, "这不是你的照片");
      if (ph2.status !== 1) throw err(400, "这张照片不在回收站");
      await rows(D.from("sg_photos").update({ status: 0, deleted_at: null }).eq("id", ph2.id).select());
      await rows(D.from("sg_albums").update({ updated_at: nowIso() }).eq("id", ph2.album_id).select());
      return null;
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/purge$/)) && method === "DELETE") {
      var ph3 = await one(D.from("sg_photos").select("id,owner_id,status").eq("id", Number(m[1])));
      if (!ph3) throw err(404, "照片不存在");
      var me8 = await currentUser();
      if (Number(ph3.owner_id) !== Number(me8.id)) throw err(403, "这不是你的照片");
      if (ph3.status !== 1) throw err(400, "只有回收站里的照片能彻底删");
      await rows(D.from("sg_comments").delete().eq("photo_id", ph3.id).select());
      await rows(D.from("sg_photo_like").delete().eq("photo_id", ph3.id).select());
      await rows(D.from("sg_photos").delete().eq("id", ph3.id).select());
      return null;
    }

    /* ---- 点赞 / 收藏 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/toggle$/)) && method === "POST") {
      var meL = await currentUser();
      var lpid = Number(m[1]);
      var phL = await one(D.from("sg_photos").select("*").eq("id", lpid));
      if (!phL || Number(phL.status) !== 0) throw err(404, "照片不存在");
      await requireAlbum(meL.id, phL.album_id);
      var kindL = u.q.kind === "fav" ? "fav" : "like";
      var exL = await one(D.from("sg_photo_like").select("id").eq("photo_id", lpid).eq("user_id", meL.id).eq("kind", kindL));
      if (exL) {
        await rows(D.from("sg_photo_like").delete().eq("id", exL.id).select());
      } else {
        await rows(D.from("sg_photo_like").insert({ photo_id: lpid, user_id: meL.id, kind: kindL }).select());
      }
      var allL = await rows(D.from("sg_photo_like").select("id").eq("photo_id", lpid).eq("kind", kindL));
      return { on: !exL, count: allL.length };
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/likes$/)) && method === "GET") {
      var meK = await currentUser();
      var kpid = Number(m[1]);
      var phK = await one(D.from("sg_photos").select("id,album_id,status").eq("id", kpid));
      if (!phK || Number(phK.status) !== 0) throw err(404, "照片不存在");
      await requireAlbum(meK.id, phK.album_id);
      var lk = await rows(D.from("sg_photo_like").select("user_id,kind").eq("photo_id", kpid));
      var mineK = function (k) {
        return lk.some(function (x) { return x.kind === k && Number(x.user_id) === Number(meK.id); });
      };
      return {
        likeCount: lk.filter(function (x) { return x.kind === "like"; }).length,
        favCount: lk.filter(function (x) { return x.kind === "fav"; }).length,
        liked: mineK("like"), faved: mineK("fav")
      };
    }

    if (u.path === "/api/favorites" && method === "GET") {
      var meF = await currentUser();
      var favRows = await rows(D.from("sg_photo_like").select("photo_id").eq("user_id", meF.id).eq("kind", "fav"));
      if (!favRows.length) return [];
      var fids = favRows.map(function (x) { return Number(x.photo_id); });
      var fph = await rows(D.from("sg_photos").select("*").in("id", fids).eq("status", 0));
      var fAlbIds = fph.map(function (p) { return Number(p.album_id); });
      var fAlbs = fAlbIds.length ? await rows(D.from("sg_albums").select("*").in("id", fAlbIds)) : [];
      var fMap = {};
      fAlbs.forEach(function (a) { fMap[a.id] = a; });
      var out = [];
      for (var fi = 0; fi < fph.length; fi++) {
        var fp = fph[fi];
        var fal = fMap[fp.album_id];
        if (!fal || Number(fal.status) !== 0) continue;
        try {
          await requireAlbum(meF.id, fp.album_id);
          out.push(photoView(fp, meF.id, fal, null));
        } catch (e) { /* 没权限看的就不列 */ }
      }
      return out;
    }

    if (u.path === "/api/stats/storage" && method === "GET") {
      var meS = await currentUser();
      var mineP = await rows(D.from("sg_photos").select("id,size_bytes,status,album_id").eq("owner_id", meS.id));
      var mineA = await rows(D.from("sg_albums").select("id,status").eq("owner_id", meS.id).eq("status", 0));
      var mineL = await rows(D.from("sg_photo_like").select("kind").eq("user_id", meS.id));
      return {
        usedBytes: mineP.filter(function (p) { return Number(p.status) === 0; })
          .reduce(function (s, p) { return s + (Number(p.size_bytes) || 0); }, 0),
        quotaBytes: 1024 * 1024 * 1024,
        photoCount: mineP.filter(function (p) { return Number(p.status) === 0; }).length,
        albumCount: mineA.length,
        likeCount: mineL.filter(function (x) { return x.kind === "like"; }).length,
        favCount: mineL.filter(function (x) { return x.kind === "fav"; }).length
      };
    }

    /* ---- 回收站批量 ---- */
    if (u.path === "/api/recycle/restore-all" && method === "POST") {
      var meRA = await currentUser();
      var rl2 = await rows(D.from("sg_photos").select("id,album_id").eq("owner_id", meRA.id).eq("status", 1));
      for (var ri = 0; ri < rl2.length; ri++) {
        await rows(D.from("sg_photos").update({ status: 0, deleted_at: null }).eq("id", rl2[ri].id).select());
        await rows(D.from("sg_albums").update({ updated_at: nowIso() }).eq("id", rl2[ri].album_id).select());
      }
      return { restored: rl2.length };
    }

    if (u.path === "/api/recycle" && method === "DELETE") {
      var meCL = await currentUser();
      var cl2 = await rows(D.from("sg_photos").select("id").eq("owner_id", meCL.id).eq("status", 1));
      for (var ci = 0; ci < cl2.length; ci++) {
        await rows(D.from("sg_comments").delete().eq("photo_id", cl2[ci].id).select());
        await rows(D.from("sg_photo_like").delete().eq("photo_id", cl2[ci].id).select());
        await rows(D.from("sg_photos").delete().eq("id", cl2[ci].id).select());
      }
      return { purged: cl2.length };
    }

    if (u.path === "/api/recycle" && method === "GET") {
      var me9 = await currentUser();
      var gone = await rows(D.from("sg_photos").select("*").eq("owner_id", me9.id).eq("status", 1));
      gone.sort(function (a, b) {
        var x = a.deleted_at || "", y = b.deleted_at || "";
        if (x === y) return Number(b.id) - Number(a.id);
        return x < y ? 1 : -1;
      });
      var albIds = gone.map(function (p) { return Number(p.album_id); });
      var albs = albIds.length ? await rows(D.from("sg_albums").select("*").in("id", albIds)) : [];
      var albMap = {};
      albs.forEach(function (a) { albMap[a.id] = a; });
      var cs2 = gone.length
        ? await rows(D.from("sg_comments").select("photo_id").in("photo_id", gone.map(function (p) { return Number(p.id); })))
        : [];
      var rl = gone.map(function (p) { return photoView(p, me9.id, albMap[p.album_id], cs2); });
      return page(rl, u.q);
    }

    /* ---- 评论 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/comments$/))) {
      var pid3 = Number(m[1]);
      var me10 = await currentUser();
      var phC = await one(D.from("sg_photos").select("album_id,status").eq("id", pid3));
      if (!phC || Number(phC.status) !== 0) throw err(404, "照片不存在");
      var gotCm = await requireAlbum(me10.id, phC.album_id);
      var canCm = perms(gotCm.role, gotCm.album);

      if (method === "GET") {
        /* 只要能看到这张照片，就能看到它的评论 */
        var cl = await rows(D.from("sg_comments").select("*").eq("photo_id", pid3).eq("status", 0));
        cl.sort(function (a, b) {
          if (a.created_at === b.created_at) return Number(a.id) - Number(b.id);
          return String(a.created_at) < String(b.created_at) ? -1 : 1;
        });
        return cl.map(function (c) { return commentView(c); });
      }

      if (method === "POST") {
        if (!canCm.comment) throw err(403, "访客只能看，不能评论");
        var txt = String(body.content || "").trim();
        if (!txt) throw err(400, "写点什么再发");
        if (txt.length > 500) throw err(400, "评论最多 500 字");
        var par = body.parentId == null ? null : Number(body.parentId);
        if (par != null) {
          var top = await one(D.from("sg_comments").select("id,photo_id,parent_id").eq("id", par));
          if (!top) throw err(404, "要回复的评论不见了");
          if (Number(top.photo_id) !== pid3) throw err(400, "评论和照片对不上");
          if (top.parent_id != null) throw err(400, "只支持一层回复");
        }
        var nc = await rows(D.from("sg_comments").insert({
          photo_id: pid3, user_id: me10.id, user_name: me10.nickname,
          parent_id: par, content: txt, status: 0
        }).select());
        return commentView(nc[0]);
      }
    }

    if ((m = u.path.match(/^\/api\/comments\/(\d+)$/)) && method === "DELETE") {
      var cid = Number(m[1]);
      var me11 = await currentUser();
      var cm = await one(D.from("sg_comments").select("*").eq("id", cid));
      if (!cm) throw err(404, "评论不存在");
      var okDel = Number(cm.user_id) === Number(me11.id) || me11.role === 1;
      if (!okDel) {
        /* 相册的一作和管理员也能删这本相册下的评论 */
        var phOw = await one(D.from("sg_photos").select("album_id").eq("id", cm.photo_id));
        if (phOw) {
          var gotOw = await requireAlbum(me11.id, phOw.album_id);
          var canOw = perms(gotOw.role, gotOw.album);
          okDel = canOw.deleteMain;
        }
      }
      if (!okDel) throw err(403, "只能删自己的评论");
      await rows(D.from("sg_comments").delete().eq("parent_id", cid).select());
      await rows(D.from("sg_comments").delete().eq("id", cid).select());
      return null;
    }

    /* ---- 类别 ---- */
    if (u.path === "/api/categories" && method === "GET") {
      await currentUser();
      var cats = await rows(D.from("sg_categories").select("*").order("sort_no", { ascending: true }).order("id", { ascending: true }));
      return cats.map(function (c) {
        return { id: Number(c.id), name: c.name, sortNo: c.sort_no, createdAt: fmt(c.created_at) };
      });
    }

    if (u.path === "/api/categories" && method === "POST") {
      /* 全站类别是公共分类维度，只有平台管理员能加；普通用户请用相册内类别 */
      await currentAdmin();
      var cname = String(body.name || "").trim();
      if (!cname || cname.length > 10) throw err(400, "类别名写 1 到 10 个字");
      var dupc = await one(D.from("sg_categories").select("id").eq("name", cname));
      if (dupc) throw err(409, "这个类别已经有了");
      var made2 = await rows(D.from("sg_categories").insert({
        name: cname, sort_no: Number(body.sortNo) || 0
      }).select());
      var c0 = made2[0];
      return { id: Number(c0.id), name: c0.name, sortNo: c0.sort_no, createdAt: fmt(c0.created_at) };
    }

    /* 删类别：只有平台管理员能删。用着的相册先改成未分类（category_id 置空），相册本身不动。 */
    if ((m = u.path.match(/^\/api\/categories\/(\d+)$/)) && method === "DELETE") {
      await currentAdmin();
      var cidDel = Number(m[1]);
      var catDel = await one(D.from("sg_categories").select("id").eq("id", cidDel));
      if (!catDel) throw err(404, "类别不存在");
      var usedRows = await rows(D.from("sg_albums").select("id").eq("category_id", cidDel));
      if (usedRows.length > 0) {
        await rows(D.from("sg_albums").update({ category_id: null }).eq("category_id", cidDel).select());
      }
      await rows(D.from("sg_categories").delete().eq("id", cidDel).select());
      return { moved: usedRows.length };
    }

    if (u.path === "/api/admin/categories" && method === "GET") {
      await currentAdmin();
      var cs3 = await rows(D.from("sg_categories").select("*").order("sort_no", { ascending: true }).order("id", { ascending: true }));
      var allAlb = await rows(D.from("sg_albums").select("category_id,status").eq("status", 0));
      return cs3.map(function (c) {
        return {
          id: Number(c.id), name: c.name, sortNo: c.sort_no, createdAt: fmt(c.created_at),
          albumCount: allAlb.filter(function (a) { return Number(a.category_id) === Number(c.id); }).length
        };
      });
    }

    if (u.path === "/api/admin/categories" && method === "POST") {
      await currentAdmin();
      return handle("POST", "/api/categories", body);
    }

    if ((m = u.path.match(/^\/api\/admin\/categories\/(\d+)$/))) {
      await currentAdmin();
      var cid2 = Number(m[1]);
      var cat = await one(D.from("sg_categories").select("*").eq("id", cid2));
      if (!cat) throw err(404, "类别不存在");

      if (method === "PUT") {
        var cn2 = String(body.name || "").trim();
        if (!cn2 || cn2.length > 10) throw err(400, "类别名写 1 到 10 个字");
        var dup2 = await one(D.from("sg_categories").select("id").eq("name", cn2));
        if (dup2 && Number(dup2.id) !== cid2) throw err(409, "这个类别已经有了");
        await rows(D.from("sg_categories").update({ name: cn2, sort_no: Number(body.sortNo) || 0 }).eq("id", cid2).select());
        return { id: cid2, name: cn2, sortNo: Number(body.sortNo) || 0, createdAt: fmt(cat.created_at) };
      }

      if (method === "DELETE") {
        var used2 = await rows(D.from("sg_albums").select("id").eq("category_id", cid2));
        if (used2.length > 0) {
          await rows(D.from("sg_albums").update({ category_id: null }).eq("category_id", cid2).select());
        }
        await rows(D.from("sg_categories").delete().eq("id", cid2).select());
        return { moved: used2.length };
      }
    }

    /* ---- 后台用户 ---- */
    if (u.path === "/api/admin/users" && method === "GET") {
      await currentAdmin();
      var kw = String(u.q.keyword || "").trim().toLowerCase();
      var ul = await rows(D.from("sg_users").select("*").order("id", { ascending: true }));
      var views = ul.map(userView);
      if (kw) {
        views = views.filter(function (x) {
          return String(x.email).toLowerCase().indexOf(kw) >= 0
            || String(x.nickname).toLowerCase().indexOf(kw) >= 0;
        });
      }
      var pg = page(views, u.q);
      return pg;
    }

    if (u.path === "/api/admin/overview" && method === "GET") {
      await currentAdmin();
      var ou = await rows(D.from("sg_users").select("id,role"));
      var oa2 = await rows(D.from("sg_albums").select("id,status"));
      var op = await rows(D.from("sg_photos").select("id,status,size_bytes"));
      var ol = await rows(D.from("sg_photo_like").select("id,kind"));
      return {
        users: ou.length,
        admins: ou.filter(function (x) { return Number(x.role) === 1; }).length,
        albums: oa2.filter(function (x) { return Number(x.status) === 0; }).length,
        photos: op.filter(function (x) { return Number(x.status) === 0; }).length,
        trash: op.filter(function (x) { return Number(x.status) === 1; }).length,
        bytes: op.filter(function (x) { return Number(x.status) === 0; })
          .reduce(function (s, x) { return s + (Number(x.size_bytes) || 0); }, 0),
        likes: ol.filter(function (x) { return x.kind === "like"; }).length,
        favs: ol.filter(function (x) { return x.kind === "fav"; }).length
      };
    }

    /* 设为 / 取消管理员：基础管理员动不了，也不能改自己 */
    if ((m = u.path.match(/^\/api\/admin\/users\/(\d+)\/role$/)) && method === "PUT") {
      var adm2 = await currentAdmin();
      var rid = Number(m[1]);
      var ru = await one(D.from("sg_users").select("id,email,role,status").eq("id", rid));
      if (!ru) throw err(404, "用户不存在");
      if (String(ru.email || "").toLowerCase() === PRIMARY_EMAIL) throw err(400, "基础管理员只有一人，身份不能改");
      if (Number(ru.id) === Number(adm2.id)) throw err(400, "不能改自己的管理员身份，让另一个管理员来操作");
      if (Number(ru.status) !== 1) throw err(400, "先恢复这个账号，再设管理员");
      var wantRole = (String(body.role) === "admin" || Number(body.role) === 1) ? 1 : 0;
      await rows(D.from("sg_users").update({ role: wantRole }).eq("id", rid).select());
      return null;
    }

    if ((m = u.path.match(/^\/api\/admin\/users\/(\d+)\/status$/)) && method === "PUT") {
      var adm = await currentAdmin();
      var tid = Number(m[1]);
      var tu = await one(D.from("sg_users").select("id,email,role,status").eq("id", tid));
      if (!tu) throw err(404, "用户不存在");
      if (String(tu.email || "").toLowerCase() === PRIMARY_EMAIL) throw err(400, "基础管理员不能被停用");
      if (tu.role === 1) throw err(400, "管理员账号不能被停用");
      if (Number(tu.id) === Number(adm.id)) throw err(400, "不能改自己的状态");
      await rows(D.from("sg_users").update({ status: Number(body.status) === 0 ? 0 : 1 }).eq("id", tid).select());
      return null;
    }

    throw err(404, "没有这个接口：" + method + " " + u.path);
  }

  /* ---------------- 上传 ---------------- */

  function shrink(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) { reject(new Error("只收 jpg / png / gif / webp")); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("文件读不出来")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("不是有效的图片")); };
        img.onload = function () {
          var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          var url;
          try { url = cv.toDataURL("image/jpeg", quality); }
          catch (e) { reject(new Error("图片处理失败")); return; }
          resolve({ dataUrl: url, width: img.width, height: img.height, bytes: Math.round(url.length * 0.75) });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function upload(path, form, onProgress) {
    var m = path.match(/^\/api\/albums\/(\d+)\/photos$/);
    if (!m) throw err(404, "没有这个上传地址");
    var me = await currentUser();
    var albumId = Number(m[1]);
    var got = await requireAlbum(me.id, albumId);
    var album = got.album;
    var can = perms(got.role, album);
    if (!can.uploadMain && !can.uploadMember) throw err(403, "访客只能看，不能上传");

    /* 一作和管理员传的进相册主区；成员传的进成员区，等审核 */
    var zone = can.uploadMain ? 0 : 1;
    var review = can.uploadMain ? 0 : 1;

    var catIn = form.get("categoryId");
    var albumCatId = catIn == null || catIn === "" ? null : Number(catIn);
    if (albumCatId != null) {
      var liveCat = await one((await db()).from("sg_album_categories").select("id")
        .eq("id", albumCatId).eq("album_id", albumId));
      if (!liveCat) albumCatId = null;
    }

    var files = form.getAll("files").filter(function (f) { return f && f.size; });
    if (!files.length) throw err(400, "没有收到文件");

    var ok = [], failures = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (onProgress) onProgress(Math.round(((i + 0.35) / files.length) * 100));
      if (f.size > 12 * 1024 * 1024) {
        failures.push({ name: f.name, reason: "超过 12 MB" });
        continue;
      }
      try {
        var big = await shrink(f, 1280, 0.72);
        var small = await shrink(f, 420, 0.62);
        var made = await rows((await db()).from("sg_photos").insert({
          album_id: album.id, owner_id: me.id, original_name: f.name,
          data: big.dataUrl, thumb: small.dataUrl,
          width: big.width, height: big.height, size_bytes: big.bytes,
          album_category_id: albumCatId, zone: zone, review: review,
          status: 0
        }).select());

        var patch = { updated_at: nowIso() };
        /* 成员区的照片不当封面，等审核通过再说 */
        if (zone === 0 && !album.cover_photo_id) patch.cover_photo_id = Number(made[0].id);
        if (Object.keys(patch).length > 1) {
          await rows((await db()).from("sg_albums").update(patch).eq("id", album.id).select());
          if (patch.cover_photo_id) album.cover_photo_id = patch.cover_photo_id;
        }
        ok.push(f.name);
      } catch (e) {
        failures.push({ name: f.name, reason: e.message || "处理失败" });
      }
    }
    if (onProgress) onProgress(100);
    return {
      success: ok.length, failed: failures.length, okNames: ok, failures: failures,
      zone: zone, review: review
    };
  }

  window.Cloud = {
    ready: ready,
    handle: handle,
    upload: upload,
    session: getSession,
    clearSession: function () { setSession(null); }
  };
})();
