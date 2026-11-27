/* 拾光相册 · 前端公共层：请求、提示、格式化、外壳初始化 */
(function () {
  "use strict";

  var App = {};

  /** 静态托管（GitHub Pages / 直接双击）时没有后端，页面只展示空壳。 */
  App.offline = location.protocol === "file:" || /\.github\.io$/.test(location.hostname);

  App.request = async function (method, url, body, isForm) {
    var opt = { method: method, credentials: "same-origin", headers: {} };
    if (body && !isForm) {
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    } else if (body) {
      opt.body = body;
    }

    var res;
    try {
      res = await fetch(url, opt);
    } catch (e) {
      throw new Error("连不上服务器，确认后端已经启动");
    }

    var json = null;
    try {
      json = await res.json();
    } catch (e) {
      /* 非 JSON 响应，下面按状态码处理 */
    }

    if (res.status === 401) {
      if (!/login\.html$/.test(location.pathname)) {
        location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
      }
      throw new Error((json && json.message) || "请先登录");
    }
    if (!json) {
      throw new Error("服务器返回了 " + res.status);
    }
    if (json.code !== 0) {
      throw new Error(json.message || "请求失败");
    }
    return json.data;
  };

  App.get = function (url) { return App.request("GET", url); };
  App.post = function (url, body) { return App.request("POST", url, body); };
  App.put = function (url, body) { return App.request("PUT", url, body); };
  App.del = function (url) { return App.request("DELETE", url); };
  App.me = function () { return App.get("/api/auth/me"); };

  App.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  App.size = function (n) {
    if (!n && n !== 0) return "";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  };

  App.date = function (s) {
    if (!s) return "";
    return String(s).replace("T", " ").slice(0, 16);
  };

  App.day = function (s) {
    if (!s) return "";
    var str = String(s).replace("T", " ");
    return str.slice(5, 16);
  };

  App.toast = function (msg, ok) {
    var box = document.getElementById("appToast");
    if (!box) {
      box = document.createElement("div");
      box.id = "appToast";
      box.style.cssText = "position:fixed;left:50%;bottom:38px;transform:translateX(-50%);z-index:99;"
        + "padding:10px 18px;border-radius:10px;font-size:13px;color:#fff;background:#243244;"
        + "box-shadow:0 8px 24px rgba(16,28,48,.22);opacity:0;transition:opacity .18s, transform .18s;"
        + "max-width:70vw;line-height:1.5";
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.style.background = ok ? "#1F7A4D" : "#243244";
    box.style.opacity = "1";
    box.style.transform = "translateX(-50%) translateY(0)";
    clearTimeout(box._t);
    box._t = setTimeout(function () {
      box.style.opacity = "0";
      box.style.transform = "translateX(-50%) translateY(6px)";
    }, 2400);
  };

  App.avatarChar = function (name) {
    var s = String(name || "?").trim();
    return s ? s.slice(0, 1) : "?";
  };

  /** 填侧栏头像、昵称；非管理员把「类别」「用户」两个入口藏掉。 */
  App.initShell = async function () {
    if (App.offline) {
      App.banner();
      return null;
    }
    var user;
    try {
      user = await App.me();
    } catch (e) {
      return null;
    }
    App.user = user;
    document.querySelectorAll(".avatar").forEach(function (el) {
      el.textContent = App.avatarChar(user.nickname);
      el.title = user.nickname;
    });
    if (!user.admin) {
      document.querySelectorAll('a[href^="admin-"]').forEach(function (el) {
        el.style.display = "none";
      });
    }
    return user;
  };

  App.banner = function () {
    var bar = document.createElement("div");
    bar.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:100;background:#F4C95D;color:#3A2C00;"
      + "font-size:12.5px;padding:7px 16px;text-align:center;line-height:1.5";
    bar.textContent = "这是静态预览，数据接口要在本地跑后端才通。运行方式见仓库 README。";
    document.body.appendChild(bar);
    document.body.style.paddingTop = "34px";
  };

  /** 打不开接口时，把空状态写进容器，别留一片白。 */
  App.fail = function (el, err) {
    if (!el) return;
    el.innerHTML = '<div class="empty" style="padding:48px 0;text-align:center;color:var(--muted);font-size:13px">'
      + App.esc(err && err.message ? err.message : "加载失败") + "</div>";
  };

  window.App = App;
})();
