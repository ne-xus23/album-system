/* 拾光相册 · 演示数据层
 *
 * GitHub Pages 上没有后端。这个文件把同一套接口在浏览器里实现一遍，
 * 数据存在 localStorage，页面代码一行都不用改。
 * 本地跑真后端时不会加载它（见 api.js 里的 App.demo 判定）。
 */
(function () {
  "use strict";

  var KEY = "shiguang.demo.v1";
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
          photoCount: 3, status: 0, createdAt: d("2026-11-20 18:40"), updatedAt: d("2026-11-20 18:40")
        },
        {
          id: 2, ownerId: 1, name: "校园的秋天", categoryId: null, coverPhotoId: 4,
          photoCount: 3, status: 0, createdAt: d("2026-11-18 10:12"), updatedAt: d("2026-11-18 10:12")
        },
        {
          id: 3, ownerId: 1, name: "山海之间", categoryId: null, coverPhotoId: 7,
          photoCount: 2, status: 0, createdAt: d("2026-11-15 16:05"), updatedAt: d("2026-11-15 16:05")
        }
      ],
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
      admin: u.role === 1, enabled: u.status === 1
    };
  }

  function albumView(a, uid) {
    var c = db.categories.filter(function (x) { return x.id === a.categoryId; })[0];
    var cover = a.coverPhotoId
      ? db.photos.filter(function (p) { return p.id === a.coverPhotoId; })[0]
      : null;
    return {
      id: a.id, name: a.name,
      categoryId: a.categoryId, categoryName: c ? c.name : null,
      photoCount: a.status === 0 ? a.photoCount : 0,
      coverPhotoId: a.coverPhotoId,
      coverUrl: cover ? cover.thumbUrl : null,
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
      mine: p.ownerId === uid,
      status: p.status,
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

    if (u.path === "/api/albums" && method === "POST") {
      var uid2 = me().id;
      var name = String(body.name || "").trim();
      if (!name) throw err(400, "相册名不能空着");
      if (name.length > 30) throw err(400, "相册名最多 30 个字");
      var na = {
        id: nextId(db.albums), ownerId: uid2, name: name,
        categoryId: body.categoryId == null ? null : Number(body.categoryId),
        coverPhotoId: null, photoCount: 0, status: 0,
        createdAt: stamp(), updatedAt: stamp()
      };
      db.albums.push(na);
      save();
      return albumView(na, uid2);
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)$/))) {
      var aid = Number(m[1]);
      var uid3 = me().id;
      var al = needAlbum(aid);
      if (al.ownerId !== uid3) throw err(403, "这不是你的相册");

      if (method === "GET") return albumView(al, uid3);

      if (method === "PUT") {
        var nn = String(body.name || "").trim();
        if (!nn) throw err(400, "相册名不能空着");
        al.name = nn;
        al.categoryId = body.categoryId == null ? al.categoryId : Number(body.categoryId);
        touch(al);
        save();
        return albumView(al, uid3);
      }

      if (method === "DELETE") {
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

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/cover$/)) && method === "PUT") {
      var aid2 = Number(m[1]);
      var uid4 = me().id;
      var al2 = needAlbum(aid2);
      if (al2.ownerId !== uid4) throw err(403, "这不是你的相册");
      al2.coverPhotoId = body.photoId == null ? null : Number(body.photoId);
      touch(al2);
      save();
      return null;
    }

    if ((m = u.path.match(/^\/api\/albums\/(\d+)\/photos$/))) {
      var aid3 = Number(m[1]);
      var uid5 = me().id;
      var al3 = needAlbum(aid3);
      if (al3.ownerId !== uid5) throw err(403, "这不是你的相册");

      if (method === "GET") {
        var list = db.photos
          .filter(function (p) { return p.albumId === aid3 && p.status === 0; })
          .sort(function (a, b) {
            if (a.createdAt === b.createdAt) return b.id - a.id;
            return a.createdAt < b.createdAt ? 1 : -1;
          })
          .map(function (p) { return photoView(p, uid5); });
        return page(list, u.q);
      }
    }

    /* ---- 照片 ---- */
    if ((m = u.path.match(/^\/api\/photos\/(\d+)$/))) {
      var pid = Number(m[1]);
      var uid6 = me().id;
      var ph = needPhoto(pid);

      if (method === "GET") {
        if (ph.status !== 0) throw err(404, "照片不在正常状态，可能已经进了回收站");
        return photoView(ph, uid6);
      }

      if (method === "DELETE") {
        ownPhoto(ph, uid6);
        if (ph.status !== 0) throw err(400, "这张照片已经在回收站了");
        ph.status = 1;
        ph.deletedAt = stamp();
        var oa = db.albums.filter(function (a) { return a.id === ph.albumId; })[0];
        if (oa) {
          oa.photoCount = Math.max(0, oa.photoCount - 1);
          if (oa.coverPhotoId === ph.id) {
            var nx = db.photos.filter(function (p) { return p.albumId === oa.id && p.status === 0; })[0];
            oa.coverPhotoId = nx ? nx.id : null;
          }
          touch(oa);
        }
        save();
        return null;
      }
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
      save();
      return null;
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
      var uid8 = me().id;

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
        var txt = String(body.content || "").trim();
        if (!txt) throw err(400, "写点什么再发");
        if (txt.length > 300) throw err(400, "评论最多 300 字");
        var par = body.parentId == null ? null : Number(body.parentId);
        if (par != null && !db.comments.some(function (c) { return c.id === par; })) {
          throw err(404, "要回复的评论不见了");
        }
        var nc = {
          id: nextId(db.comments), photoId: pid3, userId: uid8,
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
      if (cm.userId !== cu3.id && cu3.role !== 1) throw err(403, "只能删自己的评论");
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
      me();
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

    /* 删类别：人人可删（建也是人人可建）。用着的相册改为未分类，相册本身不动。 */
    if ((m = u.path.match(/^\/api\/categories\/(\d+)$/)) && method === "DELETE") {
      me();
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
      if (tu.role === 1) throw err(400, "管理员账号不能被停用");
      if (tu.id === adm.id) throw err(400, "不能改自己的状态");
      tu.status = Number(body.status) === 0 ? 0 : 1;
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
    var album = needAlbum(Number(m[1]));
    if (album.ownerId !== uid) throw err(403, "这不是你的相册");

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
          createdAt: stamp(), status: 0, deletedAt: null, dataUrl: got.dataUrl
        };
        db.photos.push(np);
        if (!save()) {
          db.photos.pop();
          throw new Error("演示版的浏览器存储满了，先去回收站彻底删几张");
        }
        if (!album.coverPhotoId) album.coverPhotoId = np.id;
        album.photoCount += 1;
        touch(album);
        save();
        ok.push(f.name);
      } catch (e) {
        failures.push({ name: f.name, reason: e.message || "处理失败" });
      }
    }
    if (onProgress) onProgress(100);
    return { success: ok.length, failed: failures.length, okNames: ok, failures: failures };
  }

  function reset() {
    localStorage.removeItem(KEY);
    db = null;
    load();
  }

  window.Mock = { handle: handle, upload: upload, reset: reset };
})();
