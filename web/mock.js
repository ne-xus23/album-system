/* 拾光相册 · 演示数据层
 *
 * GitHub Pages 上没有后端。这个文件把同一套接口在浏览器里实现一遍，
 * 数据存在 localStorage，页面代码一行都不用改。
 * 本地跑真后端时不会加载它（见 api.js 里的 App.demo 判定）。
 */
(function () {
  "use strict";

  var KEY = "shiguang.demo.v1";
  /* 基础管理员：初始化数据里的那个账号，全站只有一个 */
  var PRIMARY_EMAIL = "admin@shiguang.local";
  var db = null;

  function err(code, msg) {
    var e = new Error(msg);
    e.code = code;
    return e;
  }

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())
      + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }

  function nextId(list) {
    return list.reduce(function (m, x) { return x.id > m ? x.id : m; }, 0) + 1;
  }

  /* ---------------- 种子数据 ---------------- */

  function seed() {
    var d = function (s) { return s; };
    return {
      session: null,
      categories: [],
      users: [
        {
          id: 1, email: "admin@shiguang.local", nickname: "管理员", pwd: "admin123",
          role: 1, status: 1, createdAt: d("2026-11-01 09:00")
        },
        {
          id: 2, email: "test@a.com", nickname: "小毛", pwd: "123456",
          role: 0, status: 1, createdAt: d("2026-11-02 14:20")
        }
      ],
      albums: [
        {
          id: 1, ownerId: 1, name: "樱花季", categoryId: null, coverPhotoId: 1,
          photoCount: 3, status: 0, visibility: 1, inviteCode: "Sakura",
          createdAt: d("2026-11-20 18:40"), updatedAt: d("2026-11-20 18:40")
        },
        {
          id: 2, ownerId: 1, name: "校园的秋天", categoryId: null, coverPhotoId: 4,
          photoCount: 3, status: 0, visibility: 0, inviteCode: null,
          createdAt: d("2026-11-18 10:12"), updatedAt: d("2026-11-18 10:12")
        },
        {
          id: 3, ownerId: 1, name: "山海之间", categoryId: null, coverPhotoId: 7,
          photoCount: 2, status: 0, visibility: 0, inviteCode: null,
          createdAt: d("2026-11-15 16:05"), updatedAt: d("2026-11-15 16:05")
        }
      ],
      albumMembers: [],
      albumCategories: [],
      photos: [
        mkPhoto(1, 1, 1, "sakura.jpg", 1350, 890, 298000, "2026-11-20 18:40"),
        mkPhoto(2, 1, 1, "magnolia.jpg", 1080, 716, 108000, "2026-11-20 18:39"),
        mkPhoto(3, 1, 1, "plum.jpg", 1347, 901, 175000, "2026-11-20 18:38"),
        mkPhoto(4, 2, 1, "campus.jpg", 1400, 933, 370000, "2026-11-18 10:12"),
        mkPhoto(5, 2, 1, "hall.jpg", 1347, 901, 270000, "2026-11-18 10:10"),
        mkPhoto(6, 2, 1, "ding.jpg", 933, 692, 87000, "2026-11-18 10:08"),
        mkPhoto(7, 3, 1, "lake.jpg", 693, 462, 44000, "2026-11-15 16:05"),
        mkPhoto(8, 3, 1, "banner.jpg", 1400, 723, 97000, "2026-11-15 16:02")
      ],
      comments: [
        {
          id: 1, photoId: 1, userId: 2, parentId: null,
          content: "今年这棵树开得比去年早，三月中就满了。", createdAt: d("2026-11-20 18:52")
        },
        {
          id: 2, photoId: 1, userId: 1, parentId: 1,
          content: "光线压得不错，背景虚得刚好。", createdAt: d("2026-11-20 19:01")
        }
      ]
    };
  }

  function mkPhoto(id, albumId, ownerId, file, w, h, size, at) {
    return {
      id: id, albumId: albumId, ownerId: ownerId,
      url: "img/" + file, thumbUrl: "img/" + file,
      originalName: file, sizeBytes: size, width: w, height: h,
      albumCategoryId: null, zone: 0, review: 0,
      createdAt: at, status: 0, deletedAt: null, dataUrl: null
    };
  }

  /* ---------------- 存取 ---------------- */

  function load() {
    if (db) return db;
    try {
      var raw = localStorage.getItem(KEY);
      db = raw ? JSON.parse(raw) : null;
    } catch (e) {
      db = null;
    }
    if (!db || !db.users || !db.users.length) {
      db = seed();
      save();
    }
    /* 老库补字段：以前存的 localStorage 没有成员、相册类别和可见性 */
    if (!db.albumMembers) db.albumMembers = [];
    if (!db.albumCategories) db.albumCategories = [];
    if (!db.photoLikes) db.photoLikes = [];
    (db.albums || []).forEach(function (a) {
      if (a.visibility == null) a.visibility = 0;
      if (a.inviteCode === undefined) a.inviteCode = null;
    });
    return db;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------------- 视图组装 ---------------- */

  function userView(u) {
    return {
      id: u.id, email: u.email, nickname: u.nickname,
      avatarKey: null, role: u.role, status: u.status, createdAt: u.createdAt,
      admin: u.role === 1, enabled: u.status === 1,
      primary: String(u.email || '').toLowerCase() === PRIMARY_EMAIL
    };
  }

  function albumView(a, uid) {
    if (!db.albumMembers) db.albumMembers = [];
    if (!db.albumCategories) db.albumCategories = [];
    var c = db.categories.filter(function (x) { return x.id === a.categoryId; })[0];
    var cover = a.coverPhotoId
      ? db.photos.filter(function (p) { return p.id === a.coverPhotoId; })[0]
      : null;
    var role = roleOf(a, uid);
    var can = perms(role, a);
    var photos = db.photos.filter(function (p) { return p.albumId === a.id && p.status === 0; });
    /* 没设自定义封面就用最新一张主区照片顶上，和本机后端保持一致 */
    var mainPhotos = photos.filter(function (p) { return p.zone !== 1; });
    mainPhotos.sort(function (x, y) { return y.id - x.id; });
    var showCover = cover || (mainPhotos.length ? mainPhotos[0] : null);
    var pub = Number(a.visibility) === 1;
    return {
      id: a.id, name: a.name,
      ownerId: a.ownerId,
      ownerName: (db.users.filter(function (u) { return u.id === a.ownerId; })[0] || {}).nickname || "",
      categoryId: a.categoryId, categoryName: c ? c.name : null,
      photoCount: a.status === 0 ? mainPhotos.length : 0,
      pendingCount: photos.filter(function (p) { return p.zone === 1 && p.review === 1; }).length,
      memberCount: (db.albumMembers || []).filter(function (m) { return m.albumId === a.id; }).length,
      coverPhotoId: a.coverPhotoId == null ? null : a.coverPhotoId,
      coverUrl: showCover ? (showCover.thumbUrl || showCover.dataUrl || showCover.url) : null,
      visibility: pub ? 1 : 0,
      inviteCode: (can.invite && pub) ? (a.inviteCode || null) : null,
      hasInvite: !!a.inviteCode,
      role: role, roleName: roleName(role), can: can, mine: a.ownerId === uid,
      updatedAt: a.updatedAt
    };
  }

  function photoView(p, uid) {
    var a = db.albums.filter(function (x) { return x.id === p.albumId; })[0];
    var owner = db.users.filter(function (u) { return u.id === p.ownerId; })[0];
    var url = p.dataUrl || p.url;
    return {
      id: p.id, albumId: p.albumId,
      albumName: a ? a.name : null,
      url: url, thumbUrl: url,
      originalName: p.originalName,
      sizeBytes: p.sizeBytes, width: p.width, height: p.height,
      shotAt: null, createdAt: p.createdAt, deletedAt: p.deletedAt,
      ownerNickname: owner ? owner.nickname : "",
      uploaderId: p.ownerId,
      uploaderName: owner ? owner.nickname : "",
      albumCategoryId: p.albumCategoryId == null ? null : p.albumCategoryId,
      zone: p.zone || 0,
      review: p.review || 0,
      mine: p.ownerId === uid,
      status: p.status,
      likeCount: (db.photoLikes || []).filter(function (x) { return x.photoId === p.id && x.kind === "like"; }).length,
      favCount: (db.photoLikes || []).filter(function (x) { return x.photoId === p.id && x.kind === "fav"; }).length,
      liked: (db.photoLikes || []).some(function (x) { return x.photoId === p.id && x.kind === "like" && x.userId === uid; }),
      faved: (db.photoLikes || []).some(function (x) { return x.photoId === p.id && x.kind === "fav" && x.userId === uid; }),
      commentCount: db.comments.filter(function (c) { return c.photoId === p.id; }).length
    };
  }

  function commentView(c) {
    var u = db.users.filter(function (x) { return x.id === c.userId; })[0];
    return {
      id: c.id, photoId: c.photoId, userId: c.userId, parentId: c.parentId,
      content: c.content, nickname: u ? u.nickname : "已注销", avatarUrl: null,
      createdAt: c.createdAt
    };
  }

  function page(list, q) {
    var p = Math.max(1, Number(q.page) || 1);
    var s = Math.min(Math.max(1, Number(q.size) || 12), 60);
    return { items: list.slice((p - 1) * s, p * s), total: list.length, page: p, size: s };
  }

  /* ---------------- 会话与权限 ---------------- */

  function me() {
    load();
    if (!db.session) throw err(401, "请先登录");
    var u = db.users.filter(function (x) { return x.id === db.session; })[0];
    if (!u) { db.session = null; save(); throw err(401, "请先登录"); }
    return u;
  }

  function meAdmin() {
    var u = me();
    if (u.role !== 1) throw err(403, "只有管理员能进这里");
    return u;
  }

  /* ---------------- 相册角色：和 cloud.js 一套语义 ---------------- */
  var ROLE_NUM = { admin: 2, member: 3, guest: 4 };
  var ROLE_TEXT = { owner: "一作", admin: "管理员", member: "成员", guest: "访客" };

  function roleName(role) { return ROLE_TEXT[role] || "路人"; }

  function perms(role, album) {
    var isOwner = role === "owner";
    var isAdmin = role === "admin";
    var isMember = role === "member";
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

  function memberRow(albumId, uid) {
    return (db.albumMembers || []).filter(function (m) {
      return m.albumId === Number(albumId) && m.userId === Number(uid);
    })[0] || null;
  }

  function roleOf(album, uid) {
    if (album.ownerId === Number(uid)) return "owner";
    var mr = memberRow(album.id, uid);
    if (!mr) return null;
    if (mr.role === 2) return "admin";
    if (mr.role === 3) return "member";
    return "guest";
  }

  function requireAlbum(albumId, uid) {
    var a = db.albums.filter(function (x) { return x.id === Number(albumId) && x.status === 0; })[0];
    if (!a) throw err(404, "相册不存在");
    var role = roleOf(a, uid);
    if (!perms(role, a).view) {
      if (Number(a.visibility) !== 1) throw err(403, "这本相册是私密的，只有一作能看");
      throw err(403, "你还不是这本相册的成员，先用邀请码加入");
    }
    return { album: a, role: role };
  }

  var CODE_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

  function uniqueCode() {
    for (var t = 0; t < 50; t++) {
      var c = "";
      for (var i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!db.albums.some(function (a) { return a.inviteCode === c; })) return c;
    }
    throw err(500, "邀请码生成失败，再试一次");
  }

  /* ---------------- 工具 ---------------- */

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

  function needAlbum(id) {
    var a = db.albums.filter(function (x) { return x.id === id; })[0];
    if (!a) throw err(404, "相册不存在");
    return a;
  }

  function needPhoto(id) {
    var p = db.photos.filter(function (x) { return x.id === id; })[0];
    if (!p) throw err(404, "照片不存在");
    return p;
  }

  function ownPhoto(p, uid) {
    if (p.ownerId !== uid) throw err(403, "这不是你的照片");
    return p;
  }

  function touch(a) {
    a.updatedAt = stamp();
  }

  /* ---------------- 上传：压到能塞进 localStorage ---------------- */

  function compress(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) {
        reject(new Error("只收 jpg / png / gif / webp"));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error("文件读不出来")); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error("不是有效的图片")); };
        img.onload = function () {
          var max = 1100;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var w = Math.round(img.width * scale);
          var h = Math.round(img.height * scale);
          var cv = document.createElement("canvas");
          cv.width = w;
          cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          var dataUrl;
          try {
            dataUrl = cv.toDataURL("image/jpeg", 0.72);
          } catch (e) {
            reject(new Error("图片处理失败"));
            return;
          }
          resolve({ dataUrl: dataUrl, width: img.width, height: img.height, size: Math.round(dataUrl.length * 0.75) });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------------- 路由 ---------------- */

  async function handle(method, url, body) {
    load();
    body = body || {};
    var u = parse(url);
    var m;

    /* ---- 账号 ---- */
    if (u.path === "/api/auth/login" && method === "POST") {
      var email = String(body.email || "").trim().toLowerCase();
      var user = db.users.filter(function (x) { return x.email.toLowerCase() === email; })[0];
      if (!user || user.pwd !== body.password) throw err(400, "邮箱或密码不对");
      if (user.status !== 1) throw err(403, "这个账号被停用了");
      db.session = user.id;
      save();
      return userView(user);
    }

    if (u.path === "/api/auth/register" && method === "POST") {
      var e2 = String(body.email || "").trim();
      var nick = String(body.nickname || "").trim();
      var pwd = String(body.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e2)) throw err(400, "邮箱格式不对");
      if (db.users.some(function (x) { return x.email.toLowerCase() === e2.toLowerCase(); })) {
        throw err(409, "这个邮箱已经注册过了");
      }
      if (nick.length < 2 || nick.length > 20) throw err(400, "昵称写 2 到 20 个字");
      if (pwd.length < 6 || pwd.length > 32) throw err(400, "密码 6 到 32 位");
      var nu = {
        id: nextId(db.users), email: e2, nickname: nick, pwd: pwd,
        role: 0, status: 1, createdAt: stamp()
      };
      db.users.push(nu);
      db.session = nu.id;
      save();
      return userView(nu);
    }

    if (u.path === "/api/auth/logout" && method === "POST") {
      db.session = null;
      save();
      return null;
    }

    if (u.path === "/api/auth/me" && method === "GET") {
      return userView(me());
    }

    if (u.path === "/api/auth/profile" && method === "PUT") {
      var cu = me();
      var n2 = String(body.nickname || "").trim();
      if (n2.length < 2 || n2.length > 20) throw err(400, "昵称写 2 到 20 个字");
      cu.nickname = n2;
      save();
      return userView(cu);
    }

    if (u.path === "/api/auth/password" && method === "PUT") {
      var cu2 = me();
      if (cu2.pwd !== body.oldPassword) throw err(400, "原密码不对");
      var np = String(body.newPassword || "");
      if (np.length < 6 || np.length > 32) throw err(400, "新密码 6 到 32 位");
      cu2.pwd = np;
      save();
      return null;
    }

    if (u.path === "/api/auth/forgot" && method === "POST") {
      var e3 = String(body.email || "").trim().toLowerCase();
      var fu = db.users.filter(function (x) { return x.email.toLowerCase() === e3; })[0];
      if (!fu) throw err(404, "没有这个邮箱");
      var np2 = String(body.newPassword || "");
      if (np2.length < 6 || np2.length > 32) throw err(400, "密码 6 到 32 位");
      fu.pwd = np2;
      save();
      return null;
    }

    /* ---- 相册 ---- */
    if (u.path === "/api/albums" && method === "GET") {
      var uid = me().id;
      return db.albums
        .filter(function (a) { return a.ownerId === uid && a.status === 0; })
        .sort(function (a, b) { return a.updatedAt < b.updatedAt ? 1 : -1; })
        .map(function (a) { return albumView(a, uid); });
    }

    if (u.path === "/api/albums/joined" && method === "GET") {
      var uj = me().id;
      var joins = (db.albumMembers || []).filter(function (m) { return m.userId === uj; });
      return db.albums
        .filter(function (a) {
          return a.status === 0 && Number(a.visibility) === 1
            && joins.some(function (j) { return j.albumId === a.id; });
        })
        .sort(function (a, b) { return a.updatedAt < b.updatedAt ? 1 : -1; })
        .map(function (a) { return albumView(a, uj); });
    }

    if (u.path === "/api/albums" && method === "POST") {
      var uid2 = me().id;
      var name = String(body.name || "").trim();
      if (!name) throw err(400, "相册名不能空着");
      if (name.length > 30) throw err(400, "相册名最多 30 个字");
      var na = {
        id: nextId(db.albums), ownerId: uid2, name: name,
        categoryId: body.categoryId == null ? null : Number(body.categoryId),
        coverPhotoId: null, photoCount: 0, status: 0,
        visibility: Number(body.visibility) === 1 ? 1 : 0, inviteCode: null,
        createdAt: stamp(), updatedAt: stamp()
      };
      db.albums.push(na);
      save();
      return albumView(na, uid2);
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)$/))) {
      var aid = Number(m[1]);
      var uid3 = me().id;
      var got3 = requireAlbum(aid, uid3);
      var al = got3.album;
      var can3 = perms(got3.role, al);

      if (method === "GET") {
        var av = albumView(al, uid3);
        av.role = got3.role;
        av.roleName = roleName(got3.role);
        av.can = can3;
        return av;
      }

      if (!can3.editAlbum) throw err(403, "只有一作和管理员能改相册");

      if (method === "PUT") {
        if (body.name !== undefined) {
          var nn = String(body.name || "").trim();
          if (!nn) throw err(400, "相册名不能空着");
          al.name = nn;
        }
        if (body.categoryId !== undefined) {
          al.categoryId = body.categoryId == null ? null : Number(body.categoryId);
        }
        if (body.visibility !== undefined) {
          if (!can3.setVisibility) throw err(403, "只有一作能改公开/私密");
          al.visibility = Number(body.visibility) === 1 ? 1 : 0;
        }
        touch(al);
        save();
        return albumView(al, uid3);
      }

      if (method === "DELETE") {
        if (!can3.removeAlbum) throw err(403, "只有一作能删相册");
        al.status = 1;
        var t = stamp();
        db.photos.forEach(function (p) {
          if (p.albumId === al.id && p.status === 0) { p.status = 1; p.deletedAt = t; }
        });
        al.photoCount = 0;
        touch(al);
        save();
        return null;
      }
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/role$/)) && method === "GET") {
      var uidR = me().id;
      var gotR = requireAlbum(Number(m[1]), uidR);
      var canR = perms(gotR.role, gotR.album);
      var pendR = db.photos.filter(function (p) {
        return p.albumId === Number(m[1]) && p.status === 0 && p.zone === 1 && p.review === 1;
      });
      return {
        role: gotR.role, roleName: roleName(gotR.role), can: canR,
        ownerId: gotR.album.ownerId,
        ownerName: (db.users.filter(function (x) { return x.id === gotR.album.ownerId; })[0] || {}).nickname || "",
        visibility: Number(gotR.album.visibility) === 1 ? 1 : 0,
        inviteCode: canR.invite ? (gotR.album.inviteCode || null) : null,
        memberCount: (db.albumMembers || []).filter(function (x) { return x.albumId === gotR.album.id; }).length,
        pendingCount: pendR.length
      };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/invite$/)) && method === "POST") {
      var uidI = me().id;
      var gotI = requireAlbum(Number(m[1]), uidI);
      if (!perms(gotI.role, gotI.album).invite) throw err(403, "只有一作和管理员能生成邀请码");
      if (Number(gotI.album.visibility) !== 1) throw err(400, "私密相册没有邀请码，先改成公开");
      gotI.album.inviteCode = uniqueCode();
      touch(gotI.album);
      save();
      return { inviteCode: gotI.album.inviteCode };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/members$/)) && method === "GET") {
      var uidM = me().id;
      var gotM = requireAlbum(Number(m[1]), uidM);
      var canM = perms(gotM.role, gotM.album);
      var ownerU = db.users.filter(function (x) { return x.id === gotM.album.ownerId; })[0];
      var list = [{
        userId: gotM.album.ownerId, nickname: ownerU ? ownerU.nickname : "一作",
        email: canM.manageMembers && ownerU ? ownerU.email : "",
        role: "owner", roleName: "一作", joinedAt: gotM.album.createdAt,
        isMe: gotM.album.ownerId === uidM
      }];
      (db.albumMembers || [])
        .filter(function (x) { return x.albumId === gotM.album.id; })
        .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; })
        .forEach(function (x) {
          var uu = db.users.filter(function (k) { return k.id === x.userId; })[0];
          var r = x.role === 2 ? "admin" : (x.role === 3 ? "member" : "guest");
          list.push({
            userId: x.userId, nickname: uu ? uu.nickname : "已注销",
            email: canM.manageMembers && uu ? uu.email : "",
            role: r, roleName: roleName(r), joinedAt: x.createdAt, isMe: x.userId === uidM
          });
        });
      return { items: list, can: canM, me: uidM };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/members\/(\d+)$/))) {
      var uidM2 = me().id;
      var gotM2 = requireAlbum(Number(m[1]), uidM2);
      var canM2 = perms(gotM2.role, gotM2.album);
      var tUid = Number(m[2]);
      var tRow = memberRow(m[1], tUid);
      if (!tRow) throw err(404, "这个人不在这本相册里");

      if (method === "PUT") {
        if (!canM2.grantAdmin) throw err(403, "只有一作能调整成员身份");
        var want = String(body.role || "");
        if (!ROLE_NUM[want]) throw err(400, "身份只能是管理员、成员或访客");
        tRow.role = ROLE_NUM[want];
        save();
        return { userId: tUid, role: want, roleName: roleName(want) };
      }

      if (method === "DELETE") {
        if (!canM2.manageMembers) throw err(403, "只有一作和管理员能移除成员");
        if (tRow.role === 2 && !canM2.grantAdmin) throw err(403, "管理员不能移除其他管理员");
        db.albumMembers = db.albumMembers.filter(function (x) { return x.id !== tRow.id; });
        save();
        return null;
      }
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/transfer$/)) && method === "POST") {
      var uidT = me().id;
      var gotT = requireAlbum(Number(m[1]), uidT);
      if (!perms(gotT.role, gotT.album).transfer) throw err(403, "只有一作能转移身份");
      var toUid = Number(body.userId);
      if (!toUid || toUid === uidT) throw err(400, "挑一个其他成员");
      var toRow = memberRow(m[1], toUid);
      if (!toRow) throw err(404, "这个人不在这本相册里");
      var toUser = db.users.filter(function (x) { return x.id === toUid; })[0];
      if (!toUser || toUser.status !== 1) throw err(400, "这个账号现在不能用");

      db.albumMembers = db.albumMembers.filter(function (x) { return x.id !== toRow.id; });
      var oldRow = memberRow(m[1], uidT);
      if (oldRow) oldRow.role = 3;
      else db.albumMembers.push({
        id: nextId(db.albumMembers), albumId: gotT.album.id, userId: uidT,
        role: 3, createdAt: stamp()
      });
      gotT.album.ownerId = toUid;
      touch(gotT.album);
      save();
      return { ownerId: toUid, ownerName: toUser.nickname };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/categories$/))) {
      var uidC = me().id;
      var gotC = requireAlbum(Number(m[1]), uidC);
      var canC = perms(gotC.role, gotC.album);
      var aCid = Number(m[1]);

      if (method === "GET") {
        return (db.albumCategories || [])
          .filter(function (c) { return c.albumId === aCid; })
          .sort(function (a, b) { return a.sortNo - b.sortNo || a.id - b.id; })
          .map(function (c) {
            var same = db.photos.filter(function (p) { return p.albumId === aCid && p.status === 0 && p.albumCategoryId === c.id; });
            return {
              id: c.id, albumId: aCid, name: c.name, sortNo: c.sortNo, createdAt: c.createdAt,
              photoCount: same.filter(function (p) { return p.zone !== 1; }).length,
              memberCount: same.filter(function (p) { return p.zone === 1; }).length
            };
          });
      }

      if (!canC.manageCats) throw err(403, "只有一作和管理员能管相册类别");

      if (method === "POST") {
        var cn = String(body.name || "").trim();
        if (!cn || cn.length > 10) throw err(400, "类别名写 1 到 10 个字");
        if ((db.albumCategories || []).some(function (c) { return c.albumId === aCid && c.name === cn; })) {
          throw err(409, "这本相册里已经有这个类别了");
        }
        var maxS = (db.albumCategories || []).filter(function (c) { return c.albumId === aCid; })
          .reduce(function (s, c) { return Math.max(s, c.sortNo || 0); }, 0);
        var nc = {
          id: nextId(db.albumCategories || []), albumId: aCid, name: cn,
          sortNo: body.sortNo == null ? maxS + 1 : Number(body.sortNo), createdAt: stamp()
        };
        db.albumCategories.push(nc);
        save();
        return { id: nc.id, albumId: aCid, name: nc.name, sortNo: nc.sortNo, createdAt: nc.createdAt, photoCount: 0, memberCount: 0 };
      }

      if (method === "PUT") {
        var rowC = (db.albumCategories || []).filter(function (c) { return c.id === Number(body.id) && c.albumId === aCid; })[0];
        if (!rowC) throw err(404, "类别不存在");
        var ncn = String(body.name == null ? rowC.name : body.name).trim();
        if (!ncn || ncn.length > 10) throw err(400, "类别名写 1 到 10 个字");
        if ((db.albumCategories || []).some(function (c) { return c.albumId === aCid && c.name === ncn && c.id !== rowC.id; })) {
          throw err(409, "这本相册里已经有这个类别了");
        }
        rowC.name = ncn;
        if (body.sortNo != null) rowC.sortNo = Number(body.sortNo);
        save();
        return { id: rowC.id, albumId: aCid, name: rowC.name };
      }
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/categories\/(\d+)$/)) && method === "DELETE") {
      var uidC2 = me().id;
      var gotC2 = requireAlbum(Number(m[1]), uidC2);
      if (!perms(gotC2.role, gotC2.album).manageCats) throw err(403, "只有一作和管理员能管相册类别");
      var delCid = Number(m[2]);
      if (!(db.albumCategories || []).some(function (c) { return c.id === delCid && c.albumId === Number(m[1]); })) {
        throw err(404, "类别不存在");
      }
      var movedC = 0;
      db.photos.forEach(function (p) {
        if (p.albumCategoryId === delCid) { p.albumCategoryId = null; movedC++; }
      });
      db.albumCategories = db.albumCategories.filter(function (c) { return c.id !== delCid; });
      save();
      return { moved: movedC };
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/cover$/)) && (method === "PUT" || method === "DELETE")) {
      var aid2 = Number(m[1]);
      var uid4 = me().id;
      var got2 = requireAlbum(aid2, uid4);
      if (!perms(got2.role, got2.album).editAlbum) throw err(403, "只有一作和管理员能换封面");
      got2.album.coverPhotoId = method === "DELETE" || body.photoId == null ? null : Number(body.photoId);
      touch(got2.album);
      save();
      return null;
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/photos$/))) {
      var aid3 = Number(m[1]);
      var uid5 = me().id;
      if (method === "GET") {
        var gotP = requireAlbum(aid3, uid5);
        var canP = perms(gotP.role, gotP.album);
        var pl = db.photos.filter(function (p) { return p.albumId === aid3 && p.status === 0; });
        var cf = u.q.albumCategoryId;
        if (cf !== undefined && cf !== "") {
          var wantCf = cf === "none" ? null : Number(cf);
          pl = pl.filter(function (p) {
            var pc = p.albumCategoryId == null ? null : Number(p.albumCategoryId);
            return pc === wantCf;
          });
        }
        pl.sort(function (a, b) {
          if (a.createdAt === b.createdAt) return b.id - a.id;
          return a.createdAt < b.createdAt ? 1 : -1;
        });
        var mainP = pl.filter(function (p) { return p.zone !== 1; });
        var memberP = pl.filter(function (p) { return p.zone === 1; });
        var pg = page(mainP.map(function (p) { return photoView(p, uid5); }), u.q);
        pg.memberItems = memberP.map(function (p) { return photoView(p, uid5); });
        pg.pending = memberP.filter(function (p) { return p.review === 1; }).length;
        pg.role = gotP.role;
        pg.can = canP;
        return pg;
      }
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/approve$/)) && method === "PUT") {
      var uidAp = me().id;
      var ap = needPhoto(Number(m[1]));
      var gotAp = requireAlbum(ap.albumId, uidAp);
      if (!perms(gotAp.role, gotAp.album).review) throw err(403, "只有一作和管理员能审核");
      if (ap.zone !== 1) throw err(400, "这张照片不在成员区");
      ap.zone = 0;
      ap.review = 0;
      if (!gotAp.album.coverPhotoId) gotAp.album.coverPhotoId = ap.id;
      touch(gotAp.album);
      save();
      return null;
    }

    if ((m = u.path.match(/^\/api\/invites\/([A-Za-z0-9]{6})\/join$/)) && method === "POST") {
      var uj2 = me();
      var invite = m[1];
      var jal = db.albums.filter(function (a) { return a.inviteCode === invite && a.status === 0; })[0];
      if (!jal) throw err(404, "邀请码不对，或者这本相册已经不在了");
      if (Number(jal.visibility) !== 1) throw err(400, "这本相册已改成私密，邀请码失效了");
      if (jal.ownerId === uj2.id) throw err(400, "这是你自己的相册");

      var wantJ = body.role === "member" ? "member" : "guest";
      var ex = memberRow(jal.id, uj2.id);
      if (ex) {
        if (wantJ === "member" && ex.role === 4) ex.role = 3;
        save();
        return { albumId: jal.id, role: wantJ === "member" ? "member" : (ex.role === 2 ? "admin" : (ex.role === 3 ? "member" : "guest")), already: true };
      }
      db.albumMembers.push({
        id: nextId(db.albumMembers || []), albumId: jal.id, userId: uj2.id,
        role: ROLE_NUM[wantJ], createdAt: stamp()
      });
      save();
      return { albumId: jal.id, role: wantJ, already: false };
    }

    /* ---- 照片 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)$/))) {
      var pid = Number(m[1]);
      var uid6 = me().id;
      var ph = needPhoto(pid);

      if (method === "GET") {
        if (ph.status !== 0) throw err(404, "照片不在正常状态，可能已经进了回收站");
        requireAlbum(ph.albumId, uid6);
        return photoView(ph, uid6);
      }

      if (method === "PUT") {
        if (ph.status !== 0) throw err(400, "回收站里的照片先恢复再改");
        var gotE = requireAlbum(ph.albumId, uid6);
        var canE = perms(gotE.role, gotE.album);

        if (body.name != null) {
          if (ph.ownerId !== uid6 && !canE.editAlbum) throw err(403, "只能给自己的照片改名");
          var nmE = String(body.name).trim();
          if (!nmE) throw err(400, "名字不能空着");
          if (nmE.length > 60) throw err(400, "名字最多 60 个字");
          ph.originalName = nmE;
        }

        if (body.albumId != null) {
          if (ph.zone === 1) throw err(400, "成员区的照片要先审核进相册才能移动");
          if (!canE.editAlbum) throw err(403, "只有一作和管理员能移动照片");
          var toId = Number(body.albumId);
          if (toId !== ph.albumId) {
            var toA = db.albums.filter(function (a) { return a.id === toId && a.status === 0; })[0];
            if (!toA) throw err(404, "目标相册不存在");
            if (toA.ownerId !== uid6) throw err(403, "只能挪到自己的相册里");
            var fromA = gotE.album;
            fromA.photoCount = Math.max(0, fromA.photoCount - 1);
            ph.albumId = toId;
            ph.albumCategoryId = null;
            toA.photoCount += 1;
            if (fromA.coverPhotoId === ph.id) {
              var nxM = db.photos.filter(function (p) { return p.albumId === fromA.id && p.status === 0 && p.zone !== 1; })[0];
              fromA.coverPhotoId = nxM ? nxM.id : null;
            }
            if (!toA.coverPhotoId) toA.coverPhotoId = ph.id;
            touch(fromA);
            touch(toA);
          }
        }
        save();
        return null;
      }

      if (method === "DELETE") {
        if (ph.status !== 0) throw err(400, "这张照片已经在回收站了");
        var gotD = requireAlbum(ph.albumId, uid6);
        var canD = perms(gotD.role, gotD.album);

        /* 成员区：真删，不进回收站；成员只能删自己传的 */
        if (ph.zone === 1) {
          var ownM = ph.ownerId === uid6;
          if (!canD.deleteMain && !(ownM && canD.deleteOwnMemberPhoto)) {
            throw err(403, "成员区的照片只能删自己传的");
          }
          db.photos = db.photos.filter(function (p) { return p.id !== pid; });
          db.comments = db.comments.filter(function (c) { return c.photoId !== pid; });
          db.photoLikes = (db.photoLikes || []).filter(function (x) { return x.photoId !== pid; });
          if (gotD.album.coverPhotoId === pid) gotD.album.coverPhotoId = null;
          touch(gotD.album);
          save();
          return { hard: true };
        }

        if (!canD.deleteMain) throw err(403, "成员不能删相册里的照片，只能删自己传在成员区的");
        ph.status = 1;
        ph.deletedAt = stamp();
        var oa = gotD.album;
        if (oa) {
          oa.photoCount = Math.max(0, oa.photoCount - 1);
          if (oa.coverPhotoId === ph.id) {
            var nx = db.photos.filter(function (p) { return p.albumId === oa.id && p.status === 0 && p.zone !== 1; })[0];
            oa.coverPhotoId = nx ? nx.id : null;
          }
          touch(oa);
        }
        save();
        return null;
      }
    }

    /* ---- 照片改名 / 移动 / 点赞收藏 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/toggle$/)) && method === "POST") {
      var uidT = me().id;
      var phT = needPhoto(Number(m[1]));
      if (phT.status !== 0) throw err(404, "照片不存在");
      requireAlbum(phT.albumId, uidT);
      var kindT = u.q.kind === "fav" ? "fav" : "like";
      var exT = (db.photoLikes || []).filter(function (x) {
        return x.photoId === phT.id && x.userId === uidT && x.kind === kindT;
      })[0];
      if (exT) {
        db.photoLikes = db.photoLikes.filter(function (x) { return x !== exT; });
      } else {
        db.photoLikes.push({ id: nextId(db.photoLikes), photoId: phT.id, userId: uidT, kind: kindT, createdAt: stamp() });
      }
      save();
      return {
        on: !exT,
        count: db.photoLikes.filter(function (x) { return x.photoId === phT.id && x.kind === kindT; }).length
      };
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/likes$/)) && method === "GET") {
      var uidK = me().id;
      var phK = needPhoto(Number(m[1]));
      requireAlbum(phK.albumId, uidK);
      var lkK = (db.photoLikes || []).filter(function (x) { return x.photoId === phK.id; });
      return {
        likeCount: lkK.filter(function (x) { return x.kind === "like"; }).length,
        favCount: lkK.filter(function (x) { return x.kind === "fav"; }).length,
        liked: lkK.some(function (x) { return x.kind === "like" && x.userId === uidK; }),
        faved: lkK.some(function (x) { return x.kind === "fav" && x.userId === uidK; })
      };
    }

    if (u.path === "/api/favorites" && method === "GET") {
      var uidF = me().id;
      var favIds = (db.photoLikes || [])
        .filter(function (x) { return x.userId === uidF && x.kind === "fav"; })
        .map(function (x) { return x.photoId; });
      var outF = [];
      favIds.forEach(function (idF) {
        var pF = db.photos.filter(function (p) { return p.id === idF && p.status === 0; })[0];
        if (!pF) return;
        try { requireAlbum(pF.albumId, uidF); outF.push(photoView(pF, uidF)); } catch (e) { /* 没权限就不列 */ }
      });
      return outF;
    }

    if (u.path === "/api/stats/storage" && method === "GET") {
      var uidS = me().id;
      var minePh = db.photos.filter(function (p) { return p.ownerId === uidS && p.status === 0; });
      var mineAl = db.albums.filter(function (a) { return a.ownerId === uidS && a.status === 0; });
      var mineLk = (db.photoLikes || []).filter(function (x) { return x.userId === uidS; });
      return {
        usedBytes: minePh.reduce(function (n, p) { return n + (Number(p.sizeBytes) || 0); }, 0),
        quotaBytes: 1024 * 1024 * 1024,
        photoCount: minePh.length,
        albumCount: mineAl.length,
        likeCount: mineLk.filter(function (x) { return x.kind === "like"; }).length,
        favCount: mineLk.filter(function (x) { return x.kind === "fav"; }).length
      };
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/restore$/)) && method === "POST") {
      var ph2 = needPhoto(Number(m[1]));
      ownPhoto(ph2, me().id);
      if (ph2.status !== 1) throw err(400, "这张照片不在回收站");
      ph2.status = 0;
      ph2.deletedAt = null;
      var oa2 = db.albums.filter(function (a) { return a.id === ph2.albumId; })[0];
      if (oa2) { oa2.photoCount += 1; touch(oa2); }
      save();
      return null;
    }

    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/purge$/)) && method === "DELETE") {
      var pid2 = Number(m[1]);
      var ph3 = needPhoto(pid2);
      ownPhoto(ph3, me().id);
      if (ph3.status !== 1) throw err(400, "只有回收站里的照片能彻底删");
      db.photos = db.photos.filter(function (p) { return p.id !== pid2; });
      db.comments = db.comments.filter(function (c) { return c.photoId !== pid2; });
      db.photoLikes = (db.photoLikes || []).filter(function (x) { return x.photoId !== pid2; });
      save();
      return null;
    }

    if (u.path === "/api/recycle/restore-all" && method === "POST") {
      var uidRA = me().id;
      var mineR = db.photos.filter(function (p) { return p.ownerId === uidRA && p.status === 1; });
      mineR.forEach(function (p) {
        p.status = 0;
        p.deletedAt = null;
        var aR = db.albums.filter(function (a) { return a.id === p.albumId; })[0];
        if (aR) { aR.photoCount += 1; touch(aR); }
      });
      save();
      return { restored: mineR.length };
    }

    if (u.path === "/api/recycle" && method === "DELETE") {
      var uidCL = me().id;
      var goneIds = db.photos.filter(function (p) { return p.ownerId === uidCL && p.status === 1; })
        .map(function (p) { return p.id; });
      db.photos = db.photos.filter(function (p) { return goneIds.indexOf(p.id) < 0; });
      db.comments = db.comments.filter(function (c) { return goneIds.indexOf(c.photoId) < 0; });
      db.photoLikes = (db.photoLikes || []).filter(function (x) { return goneIds.indexOf(x.photoId) < 0; });
      save();
      return { purged: goneIds.length };
    }

    if (u.path === "/api/recycle" && method === "GET") {
      var uid7 = me().id;
      var rl = db.photos
        .filter(function (p) { return p.ownerId === uid7 && p.status === 1; })
        .sort(function (a, b) {
          var x = a.deletedAt || "", y = b.deletedAt || "";
          if (x === y) return b.id - a.id;
          return x < y ? 1 : -1;
        })
        .map(function (p) { return photoView(p, uid7); });
      return page(rl, u.q);
    }

    /* ---- 评论 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)\/comments$/))) {
      var pid3 = Number(m[1]);
      var cuP = me();
      var phC = needPhoto(pid3);
      if (phC.status !== 0) throw err(404, "照片不存在");
      var gotCm = requireAlbum(phC.albumId, cuP.id);
      var canCm = perms(gotCm.role, gotCm.album);

      if (method === "GET") {
        return db.comments
          .filter(function (c) { return c.photoId === pid3; })
          .sort(function (a, b) {
            if (a.createdAt === b.createdAt) return a.id - b.id;
            return a.createdAt < b.createdAt ? -1 : 1;
          })
          .map(commentView);
      }

      if (method === "POST") {
        if (!canCm.comment) throw err(403, "访客只能看，不能评论");
        var txt = String(body.content || "").trim();
        if (!txt) throw err(400, "写点什么再发");
        if (txt.length > 500) throw err(400, "评论最多 500 字");
        var par = body.parentId == null ? null : Number(body.parentId);
        if (par != null && !db.comments.some(function (c) { return c.id === par; })) {
          throw err(404, "要回复的评论不见了");
        }
        var nc = {
          id: nextId(db.comments), photoId: pid3, userId: cuP.id,
          parentId: par, content: txt, createdAt: stamp()
        };
        db.comments.push(nc);
        save();
        return commentView(nc);
      }
    }

    if ((m = u.path.match(/^\/api\/comments\/(\d+)$/)) && method === "DELETE") {
      var cid = Number(m[1]);
      var cu3 = me();
      var cm = db.comments.filter(function (c) { return c.id === cid; })[0];
      if (!cm) throw err(404, "评论不存在");
      var okDel = cm.userId === cu3.id || cu3.role === 1;
      if (!okDel) {
        var cmPh = db.photos.filter(function (p) { return p.id === cm.photoId; })[0];
        if (cmPh) {
          var gotOw = requireAlbum(cmPh.albumId, cu3.id);
          okDel = perms(gotOw.role, gotOw.album).deleteMain;
        }
      }
      if (!okDel) throw err(403, "只能删自己的评论");
      db.comments = db.comments.filter(function (c) { return c.id !== cid && c.parentId !== cid; });
      save();
      return null;
    }

    /* ---- 类别 ---- */
    if (u.path === "/api/categories" && method === "GET") {
      me();
      return db.categories
        .slice()
        .sort(function (a, b) { return a.sortNo - b.sortNo || a.id - b.id; });
    }

    if (u.path === "/api/categories" && method === "POST") {
      /* 全站类别只有平台管理员能加 */
      meAdmin();
      var cname0 = String(body.name || "").trim();
      if (!cname0 || cname0.length > 10) throw err(400, "类别名写 1 到 10 个字");
      if (db.categories.some(function (c) { return c.name === cname0; })) {
        throw err(409, "这个类别已经有了");
      }
      var ncat0 = {
        id: nextId(db.categories), name: cname0,
        sortNo: Number(body.sortNo) || 0, createdAt: stamp()
      };
      db.categories.push(ncat0);
      save();
      return ncat0;
    }

    /* 删类别：只有平台管理员能删。用着的相册改为未分类，相册本身不动。 */
    if ((m = u.path.match(/^\/api\/categories\/(\d+)$/)) && method === "DELETE") {
      meAdmin();
      var cidDel = Number(m[1]);
      if (!db.categories.some(function (c) { return c.id === cidDel; })) throw err(404, "类别不存在");
      var moved = 0;
      db.albums.forEach(function (a) {
        if (a.categoryId === cidDel) { a.categoryId = null; moved++; }
      });
      db.categories = db.categories.filter(function (c) { return c.id !== cidDel; });
      save();
      return { moved: moved };
    }

    if (u.path === "/api/admin/categories" && method === "GET") {
      meAdmin();
      return db.categories
        .slice()
        .sort(function (a, b) { return a.sortNo - b.sortNo || a.id - b.id; })
        .map(function (c) {
          return {
            id: c.id, name: c.name, sortNo: c.sortNo, createdAt: c.createdAt,
            albumCount: db.albums.filter(function (a) { return a.categoryId === c.id && a.status === 0; }).length
          };
        });
    }

    if (u.path === "/api/admin/categories" && method === "POST") {
      meAdmin();
      var cname = String(body.name || "").trim();
      if (!cname || cname.length > 10) throw err(400, "类别名写 1 到 10 个字");
      if (db.categories.some(function (c) { return c.name === cname; })) {
        throw err(409, "这个类别已经有了");
      }
      var ncat = {
        id: nextId(db.categories), name: cname,
        sortNo: Number(body.sortNo) || 0, createdAt: stamp()
      };
      db.categories.push(ncat);
      save();
      return ncat;
    }

    if ((m = u.path.match(/^\/api\/admin\/categories\/(\d+)$/))) {
      meAdmin();
      var cid2 = Number(m[1]);
      var cat = db.categories.filter(function (c) { return c.id === cid2; })[0];
      if (!cat) throw err(404, "类别不存在");

      if (method === "PUT") {
        var cn2 = String(body.name || "").trim();
        if (!cn2 || cn2.length > 10) throw err(400, "类别名写 1 到 10 个字");
        if (db.categories.some(function (c) { return c.name === cn2 && c.id !== cid2; })) {
          throw err(409, "这个类别已经有了");
        }
        cat.name = cn2;
        cat.sortNo = Number(body.sortNo) || 0;
        save();
        return cat;
      }

      if (method === "DELETE") {
        var moved2 = 0;
        db.albums.forEach(function (a) {
          if (a.categoryId === cid2) { a.categoryId = null; moved2++; }
        });
        db.categories = db.categories.filter(function (c) { return c.id !== cid2; });
        save();
        return { moved: moved2 };
      }
    }

    /* ---- 后台用户 ---- */
    if (u.path === "/api/admin/users" && method === "GET") {
      meAdmin();
      var kw = String(u.q.keyword || "").trim().toLowerCase();
      var ul = db.users.slice().sort(function (a, b) { return a.id - b.id; });
      if (kw) {
        ul = ul.filter(function (x) {
          return x.email.toLowerCase().indexOf(kw) >= 0 || x.nickname.toLowerCase().indexOf(kw) >= 0;
        });
      }
      var pg = page(ul, u.q);
      pg.items = pg.items.map(userView);
      return pg;
    }

    if ((m = u.path.match(/^\/api\/admin\/users\/(\d+)\/status$/)) && method === "PUT") {
      var adm = meAdmin();
      var tid = Number(m[1]);
      var tu = db.users.filter(function (x) { return x.id === tid; })[0];
      if (!tu) throw err(404, "用户不存在");
      if (String(tu.email || "").toLowerCase() === PRIMARY_EMAIL) throw err(400, "基础管理员不能被停用");
      if (tu.role === 1) throw err(400, "管理员账号不能被停用");
      if (tu.id === adm.id) throw err(400, "不能改自己的状态");
      tu.status = Number(body.status) === 0 ? 0 : 1;
      save();
      return null;
    }

    if (u.path === "/api/admin/overview" && method === "GET") {
      meAdmin();
      return {
        users: db.users.length,
        admins: db.users.filter(function (x) { return x.role === 1; }).length,
        albums: db.albums.filter(function (a) { return a.status === 0; }).length,
        photos: db.photos.filter(function (p) { return p.status === 0; }).length,
        trash: db.photos.filter(function (p) { return p.status === 1; }).length,
        bytes: db.photos.filter(function (p) { return p.status === 0; })
          .reduce(function (n, p) { return n + (Number(p.sizeBytes) || 0); }, 0),
        likes: (db.photoLikes || []).filter(function (x) { return x.kind === "like"; }).length,
        favs: (db.photoLikes || []).filter(function (x) { return x.kind === "fav"; }).length
      };
    }

    if ((m = u.path.match(/^\/api\/admin\/users\/(\d+)\/role$/)) && method === "PUT") {
      var admR = meAdmin();
      var rid = Number(m[1]);
      var ru = db.users.filter(function (x) { return x.id === rid; })[0];
      if (!ru) throw err(404, "用户不存在");
      if (String(ru.email || "").toLowerCase() === PRIMARY_EMAIL) throw err(400, "基础管理员只有一人，身份不能改");
      if (ru.id === admR.id) throw err(400, "不能改自己的管理员身份，让另一个管理员来操作");
      if (ru.status !== 1) throw err(400, "先恢复这个账号，再设管理员");
      ru.role = (String(body.role) === "admin" || Number(body.role) === 1) ? 1 : 0;
      save();
      return null;
    }

    throw err(404, "没有这个接口：" + method + " " + u.path);
  }

  /* ---------------- 上传入口 ---------------- */

  async function upload(path, form, onProgress) {
    load();
    var m = path.match(/^\/api\/albums\/(\d+)\/photos$/);
    if (!m) throw err(404, "没有这个上传地址");
    var uid = me().id;
    var gotU = requireAlbum(Number(m[1]), uid);
    var album = gotU.album;
    var canU = perms(gotU.role, album);
    if (!canU.uploadMain && !canU.uploadMember) throw err(403, "访客只能看，不能上传");

    var zone = canU.uploadMain ? 0 : 1;
    var review = canU.uploadMain ? 0 : 1;
    var catIn = form.get("categoryId");
    var albumCatId = catIn == null || catIn === "" ? null : Number(catIn);
    if (albumCatId != null && !(db.albumCategories || []).some(function (c) { return c.id === albumCatId && c.albumId === album.id; })) {
      albumCatId = null;
    }

    var files = form.getAll("files").filter(function (f) { return f && f.size; });
    if (!files.length) throw err(400, "没有收到文件");

    var ok = [], failures = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (onProgress) onProgress(Math.round(((i + 0.4) / files.length) * 100));
      if (f.size > 10 * 1024 * 1024) {
        failures.push({ name: f.name, reason: "超过 10 MB" });
        continue;
      }
      try {
        var got = await compress(f);
        var np = {
          id: nextId(db.photos), albumId: album.id, ownerId: uid,
          url: "", thumbUrl: "", originalName: f.name,
          sizeBytes: got.size, width: got.width, height: got.height,
          albumCategoryId: albumCatId, zone: zone, review: review,
          createdAt: stamp(), status: 0, deletedAt: null, dataUrl: got.dataUrl
        };
        db.photos.push(np);
        if (!save()) {
          db.photos.pop();
          throw new Error("演示版的浏览器存储满了，先去回收站彻底删几张");
        }
        /* 成员区的照片不当封面 */
        if (zone === 0 && !album.coverPhotoId) album.coverPhotoId = np.id;
        album.photoCount += 1;
        touch(album);
        save();
        ok.push(f.name);
      } catch (e) {
        failures.push({ name: f.name, reason: e.message || "处理失败" });
      }
    }
    if (onProgress) onProgress(100);
    return { success: ok.length, failed: failures.length, okNames: ok, failures: failures, zone: zone, review: review };
  }

  function reset() {
    localStorage.removeItem(KEY);
    db = null;
    load();
  }

  window.Mock = { handle: handle, upload: upload, reset: reset };
})();
