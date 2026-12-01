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
      role: u.role, admin: u.role === 1, status: u.status, createdAt: fmt(u.created_at)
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

  function photoView(p, uid, album, comments) {
    var url = p.data || p.thumb || "";
    return {
      id: Number(p.id), albumId: Number(p.album_id),
      albumName: album ? album.name : null,
      url: url, thumbUrl: p.thumb || url,
      originalName: p.original_name,
      sizeBytes: p.size_bytes, width: p.width, height: p.height,
      shotAt: null, createdAt: fmt(p.created_at), deletedAt: p.deleted_at ? fmt(p.deleted_at) : null,
      ownerNickname: album ? (album.owner_name || "") : "",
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

  /* 相册视图：cover 从封面照片的 thumb 来，photoCount 现算 */
  async function albumViews(list, uid) {
    if (!list.length) return [];
    var D = await db();
    var ids = list.map(function (a) { return Number(a.id); });
    var photos = await rows(D.from("sg_photos").select("id,album_id,thumb").in("album_id", ids).eq("status", 0));

    var coverIds = list.map(function (a) { return Number(a.cover_photo_id); }).filter(function (x) { return x; });
    var covers = coverIds.length
      ? await rows(D.from("sg_photos").select("id,thumb").in("id", coverIds))
      : [];
    var coverMap = {};
    covers.forEach(function (c) { coverMap[c.id] = c.thumb; });

    var cats = await rows(D.from("sg_categories").select("id,name"));
    var catMap = {};
    cats.forEach(function (c) { catMap[c.id] = c.name; });

    return list.map(function (a) {
      var mine = Number(a.owner_id) === Number(uid);
      var n = photos.filter(function (p) { return Number(p.album_id) === Number(a.id); }).length;
      return {
        id: Number(a.id), ownerId: Number(a.owner_id), name: a.name,
        categoryId: a.category_id == null ? null : Number(a.category_id),
        categoryName: a.category_id == null ? null : (catMap[a.category_id] || null),
        photoCount: n,
        coverUrl: a.cover_photo_id ? (coverMap[a.cover_photo_id] || null) : null,
        createdAt: fmt(a.created_at), updatedAt: fmt(a.updated_at),
        mine: mine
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

    if (u.path === "/api/albums" && method === "POST") {
      var me0 = await currentUser();
      var name = String(body.name || "").trim();
      if (!name) throw err(400, "相册名不能空着");
      if (name.length > 30) throw err(400, "相册名最多 30 个字");
      var made = await rows(D.from("sg_albums").insert({
        owner_id: me0.id, owner_name: me0.nickname, name: name,
        category_id: body.categoryId == null ? null : Number(body.categoryId),
        status: 0
      }).select());
      var views = await albumViews(made, me0.id);
      return views[0];
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)$/))) {
      var aid = Number(m[1]);
      var uid3 = (await currentUser()).id;
      var al = await one(D.from("sg_albums").select("*").eq("id", aid));
      if (!al || al.status !== 0) throw err(404, "相册不存在");

      if (method === "GET") {
        var v = await albumViews([al], uid3);
        return v[0];
      }

      if (Number(al.owner_id) !== Number(uid3)) throw err(403, "这不是你的相册");

      if (method === "PUT") {
        var nn = String(body.name || "").trim();
        if (!nn) throw err(400, "相册名不能空着");
        var patch = { name: nn, updated_at: nowIso() };
        if (body.categoryId !== undefined) {
          patch.category_id = body.categoryId == null ? null : Number(body.categoryId);
        }
        var out = await rows(D.from("sg_albums").update(patch).eq("id", aid).select());
        var vv = await albumViews(out, uid3);
        return vv[0];
      }

      if (method === "DELETE") {
        await rows(D.from("sg_albums").update({ status: 1, updated_at: nowIso() }).eq("id", aid).select());
        await rows(D.from("sg_photos")
          .update({ status: 1, deleted_at: nowIso() }).eq("album_id", aid).eq("status", 0).select());
        return null;
      }
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/cover$/)) && method === "PUT") {
      var aid2 = Number(m[1]);
      var uid4 = (await currentUser()).id;
      var al2 = await one(D.from("sg_albums").select("owner_id").eq("id", aid2));
      if (!al2) throw err(404, "相册不存在");
      if (Number(al2.owner_id) !== Number(uid4)) throw err(403, "这不是你的相册");
      await rows(D.from("sg_albums").update({
        cover_photo_id: body.photoId == null ? null : Number(body.photoId),
        updated_at: nowIso()
      }).eq("id", aid2).select());
      return null;
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/photos$/))) {
      var aid3 = Number(m[1]);
      var me5 = await currentUser();
      var al3 = await one(D.from("sg_albums").select("*").eq("id", aid3));
      if (!al3) throw err(404, "相册不存在");

      if (method === "GET") {
        /* 别人分享过来的相册也能看：只读，不影响权限 */
        var pl = await rows(D.from("sg_photos").select("*").eq("album_id", aid3).eq("status", 0));
        pl.sort(function (a, b) {
          if (a.created_at === b.created_at) return Number(b.id) - Number(a.id);
          return String(a.created_at) < String(b.created_at) ? 1 : -1;
        });
        var cs = pl.length
          ? await rows(D.from("sg_comments").select("photo_id").in("photo_id", pl.map(function (p) { return Number(p.id); })))
          : [];
        var list = pl.map(function (p) { return photoView(p, me5.id, al3, cs); });
        return page(list, u.q);
      }
    }

    /* ---- 照片 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)$/))) {
      var pid = Number(m[1]);
      var me6 = await currentUser();
      var ph = await one(D.from("sg_photos").select("*").eq("id", pid));
      if (!ph) throw err(404, "照片不存在");

      if (method === "GET") {
        if (ph.status !== 0) throw err(404, "照片不在正常状态，可能已经进了回收站");
        var pa = await one(D.from("sg_albums").select("*").eq("id", ph.album_id));
        var pc = await rows(D.from("sg_comments").select("photo_id").eq("photo_id", pid));
        return photoView(ph, me6.id, pa, pc);
      }

      if (method === "DELETE") {
        if (Number(ph.owner_id) !== Number(me6.id)) throw err(403, "这不是你的照片");
        if (ph.status !== 0) throw err(400, "这张照片已经在回收站了");
        await rows(D.from("sg_photos").update({ status: 1, deleted_at: nowIso() }).eq("id", pid).select());

        var oa = await one(D.from("sg_albums").select("*").eq("id", ph.album_id));
        if (oa) {
          var patch2 = { updated_at: nowIso() };
          if (oa.cover_photo_id != null && Number(oa.cover_photo_id) === pid) {
            var rest = await rows(D.from("sg_photos").select("id").eq("album_id", oa.id).eq("status", 0).order("created_at", { ascending: false }).limit(1));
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
      await rows(D.from("sg_photos").delete().eq("id", ph3.id).select());
      return null;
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
        var txt = String(body.content || "").trim();
        if (!txt) throw err(400, "写点什么再发");
        if (txt.length > 300) throw err(400, "评论最多 300 字");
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
      if (Number(cm.user_id) !== Number(me11.id) && me11.role !== 1) throw err(403, "只能删自己的评论");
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
      await currentUser();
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

    /* 删类别：人人可删。用着的相册先改成未分类（category_id 置空），相册本身不动。 */
    if ((m = u.path.match(/^\/api\/categories\/(\d+)$/)) && method === "DELETE") {
      await currentUser();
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

    if ((m = u.path.match(/^\/api\/admin\/users\/(\d+)\/status$/)) && method === "PUT") {
      var adm = await currentAdmin();
      var tid = Number(m[1]);
      var tu = await one(D.from("sg_users").select("id,role,status").eq("id", tid));
      if (!tu) throw err(404, "用户不存在");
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
    var album = await one((await db()).from("sg_albums").select("*").eq("id", Number(m[1])));
    if (!album) throw err(404, "相册不存在");
    if (Number(album.owner_id) !== Number(me.id)) throw err(403, "这不是你的相册");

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
          status: 0
        }).select());

        var patch = { updated_at: nowIso() };
        if (!album.cover_photo_id) patch.cover_photo_id = Number(made[0].id);
        await rows((await db()).from("sg_albums").update(patch).eq("id", album.id).select());
        if (patch.cover_photo_id) album.cover_photo_id = patch.cover_photo_id;
        ok.push(f.name);
      } catch (e) {
        failures.push({ name: f.name, reason: e.message || "处理失败" });
      }
    }
    if (onProgress) onProgress(100);
    return { success: ok.length, failed: failures.length, okNames: ok, failures: failures };
  }

  window.Cloud = {
    ready: ready,
    handle: handle,
    upload: upload,
    session: getSession,
    clearSession: function () { setSession(null); }
  };
})();
