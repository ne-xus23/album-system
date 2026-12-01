/* 拾光相册 · 前端公共层：请求、提示、格式化、外壳初始化 */
(function () {
  "use strict";

  var App = {};

  /**
   * 演示模式：没有后端也要能点。
   * 三种情况走本地数据层（mock.js）：GitHub Pages、直接双击 html、手动加 ?demo=1。
   * 本地跑真后端时这里是 false，所有请求照常打到 8080。
   */
  var forcedDemo = /[?&]demo=1/.test(location.search);
  if (forcedDemo) {
    try { sessionStorage.setItem("shiguang.demo", "1"); } catch (e) { /* 隐私模式下忽略 */ }
  }
  var demoFlag = false;
  try { demoFlag = sessionStorage.getItem("shiguang.demo") === "1"; } catch (e) { /* 同上 */ }

  /*
   * 三种运行方式，页面代码完全一样，只有数据层不同：
   *   server —— 自己起了 Spring Boot（localhost:8080），直接打 /api，数据落 H2 + 磁盘；
   *   cloud  —— 走 WorkBuddy 云服务，数据在共享库里，换设备登录看到的是同一份；
   *   demo   —— 走 mock.js + localStorage，单机演示（GitHub Pages 就是这种）。
   * 判定顺序：本机后端 > 云域名 > 单机。
   * 单机出现在：没接云端配置 / 直接双击打开本地文件 / 手动加 ?demo=1 / 在 GitHub Pages 上。
   * Pages 那条是硬规定：云端只认自己的发布域名和 localhost，别的来源会被 CORS 挡掉。
   */
  var hasCloud = !!window.SHIGUANG_CLOUD;
  var onPages = /\.github\.io$/.test(location.hostname);
  /* 已经在云服务的发布域名上，就别再被之前的 ?demo=1 粘住，除非本次地址里又带了 */
  var onCloudHost = /\.app\.workbuddy\.host$/i.test(location.hostname);
  /* 自己起了 Spring Boot（默认 8080）就直连它，别绕到云库上去：本机有可写的磁盘，存法更正规 */
  var localServer = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
    && location.port === "8080";
  var useCloud = hasCloud && !onPages && location.protocol !== "file:"
    && !forcedDemo && !(demoFlag && !onCloudHost) && !localServer;

  if (localServer && !forcedDemo) {
    App.mode = "server";
  } else if (useCloud) {
    App.mode = "cloud";
  } else {
    App.mode = "demo";
  }
  App.demo = App.mode === "demo";

  /** 用到时才去加载数据层，另一套不会被下载。 */
  App._layer = null;

  function loadScript(src, errMsg, retried) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      /* 首次带 sharecode 访问时 cookie 可能还没落地，静态资源会 403。
         直接把当前地址里的 sharecode 带上，再配一次时间戳重试，就不靠运气了。 */
      var qs = location.search || "";
      var sep = src.indexOf("?") < 0 ? "?" : "&";
      s.src = src + (qs ? sep + qs.slice(1) : "") + (retried ? "&_r=" + Date.now() : "");
      s.onload = function () { resolve(); };
      s.onerror = function () {
        if (retried) { reject(new Error(errMsg)); return; }
        resolve(loadScript(src, errMsg, true));
      };
      document.head.appendChild(s);
    });
  }

  function ensureMock() {
    if (window.Mock) return Promise.resolve();
    if (!App._layer) App._layer = loadScript("mock.js", "演示数据没加载上，刷新试试");
    return App._layer;
  }

  function ensureCloud() {
    if (window.Cloud) {
      try { sessionStorage.removeItem("sg.cloudReload"); } catch (e) { /* 忽略 */ }
      return window.Cloud.ready();
    }
    if (!App._layer) {
      App._layer = loadScript("cloud.js", "云端数据层没加载上，刷新试试")
        .then(function () {
          try { sessionStorage.removeItem("sg.cloudReload"); } catch (e) { /* 忽略 */ }
          return window.Cloud.ready();
        })
        .catch(function (e) {
          /* 还是拿不到，就自动整页刷一次（只刷一次，避免死循环） */
          var flag = null;
          try { flag = sessionStorage.getItem("sg.cloudReload"); } catch (err) { /* 忽略 */ }
          if (flag !== "1") {
            try { sessionStorage.setItem("sg.cloudReload", "1"); } catch (err) { /* 忽略 */ }
            location.reload();
            return new Promise(function () { /* 页面正在刷新，挂住即可 */ });
          }
          App._layer = null;
          throw e;
        });
    }
    return App._layer;
  }

  App.toLogin = function () {
    if (/login\.html$/.test(location.pathname)) return;
    var here = location.pathname.split("/").pop() + location.search;
    location.href = "login.html?next=" + encodeURIComponent(here);
  };

  App.request = async function (method, url, body, isForm) {
    if (App.mode === "demo") {
      await ensureMock();
      return window.Mock.handle(method, url, body);
    }
    if (App.mode === "cloud") {
      await ensureCloud();
      return window.Cloud.handle(method, url, body);
    }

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
      // /api/auth/me 是"问一下登录了没"，由调用方决定要不要跳转
      if (url !== "/api/auth/me") App.toLogin();
      var e401 = new Error((json && json.message) || "请先登录");
      e401.code = 401;
      throw e401;
    }
    if (!json) {
      throw new Error("服务器返回了 " + res.status);
    }
    if (json.code !== 0) {
      var e = new Error(json.message || "请求失败");
      e.code = json.code;
      throw e;
    }
    return json.data;
  };

  /** 上传单独走：要带进度条，演示模式下由本地数据层接管。 */
  App.upload = function (url, form, onProgress) {
    if (App.mode === "demo") {
      return ensureMock().then(function () {
        return window.Mock.upload(url, form, onProgress);
      });
    }
    if (App.mode === "cloud") {
      return ensureCloud().then(function () {
        return window.Cloud.upload(url, form, onProgress);
      });
    }
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.withCredentials = true;
      xhr.upload.onprogress = function (e) {
        if (!e.lengthComputable || !onProgress) return;
        onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onerror = function () { reject(new Error("网络断了，上传没做完")); };
      xhr.onload = function () {
        var json = null;
        try { json = JSON.parse(xhr.responseText); } catch (e) { /* 非 JSON */ }
        if (xhr.status === 401) { App.toLogin(); reject(new Error("请先登录")); return; }
        if (!json) { reject(new Error("服务器返回了 " + xhr.status)); return; }
        if (json.code !== 0) { reject(new Error(json.message || "上传失败")); return; }
        resolve(json.data);
      };
      xhr.send(form);
    });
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
    var user;
    try {
      user = await App.me();
    } catch (e) {
      if (e && e.code === 401) App.toLogin();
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

  /** 演示模式的说明条：讲清楚数据存哪儿、拿什么账号试。 */
  App.banner = function () {
    if (document.getElementById("appDemoBar")) return;

    var live = (window.SHIGUANG_CLOUD && window.SHIGUANG_CLOUD.liveUrl) || "";
    var liveA = live
      ? '<a href="' + live + '" style="color:inherit;text-decoration:underline;font-weight:600">换共享版</a>'
      : "";

    /* 登录/注册页是满屏两栏，顶部压一条黄条会顶掉版心，改成底部悬浮的小胶囊 */
    var onAuth = !!document.querySelector(".auth");
    var bar = document.createElement("div");
    bar.id = "appDemoBar";

    if (onAuth) {
      bar.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:100;"
        + "background:#FDF1D4;color:#5A4308;font-size:12px;line-height:1.6;padding:6px 34px 6px 14px;border-radius:999px;"
        + "max-width:calc(100% - 32px);box-shadow:0 10px 26px -14px rgba(90,67,8,.55)";
      bar.innerHTML = "单机演示版 · 数据只在这台浏览器里"
        + (liveA ? "，" + liveA : "");
    } else {
      bar.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:100;background:#FDF1D4;color:#5A4308;"
        + "font-size:12.5px;padding:7px 44px 7px 16px;text-align:center;line-height:1.6;"
        + "box-shadow:0 1px 0 rgba(90,67,8,.12)";
      bar.innerHTML = "单机演示版 · 数据只存在这台设备的浏览器里，换电脑不同步"
        + (liveA ? "。" + liveA + "（手机也能登）" : "")
        + " · 试一下：<b>admin@shiguang.local / admin123</b>";
    }

    var x = document.createElement("span");
    x.textContent = "×";
    x.style.cssText = "position:absolute;right:12px;top:" + (onAuth ? "50%" : "5px")
      + (onAuth ? ";transform:translateY(-50%)" : "")
      + ";cursor:pointer;font-size:16px;line-height:1;opacity:.7";
    x.onclick = function () {
      bar.remove();
      document.body.style.paddingTop = "";
    };
    bar.appendChild(x);
    document.body.appendChild(bar);
    if (!onAuth) document.body.style.paddingTop = "34px";
  };

  /** 打不开接口时，把空状态写进容器，别留一片白。 */
  App.fail = function (el, err) {
    if (!el) return;
    el.innerHTML = '<div class="empty" style="padding:48px 0;text-align:center;color:var(--muted);font-size:13px">'
      + App.esc(err && err.message ? err.message : "加载失败") + "</div>";
  };

  window.App = App;

  /* 演示模式下每个页面都提醒一次数据存在本地，免得当成真服务用。 */
  if (App.demo) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { App.banner(); });
    } else {
      App.banner();
    }
  }
})();
