/* 拾光相册 · 主题皮肤
   两件事：进页面先定深浅色（避免闪一下白）、给顶栏挂一个切换按钮。
   默认深色（敦煌群青），用户选过就记在 localStorage。 */
(function () {
  var KEY = "sg.theme.v1";
  var root = document.documentElement;

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function apply(mode) {
    root.classList.remove("dark", "light");
    root.classList.add(mode === "light" ? "light" : "dark");
    try { localStorage.setItem(KEY, mode); } catch (e) {}
  }

  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.4A8.2 8.2 0 019.6 4a8.4 8.4 0 106.6 12.7c1.3-.5 2.5-1.3 3.8-2.3z"/></svg>';

  function mount() {
    if (document.querySelector(".sg-theme")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sg-theme";
    btn.setAttribute("aria-label", "切换深浅色");

    function paint() {
      var light = root.classList.contains("light");
      btn.innerHTML = light ? MOON : SUN;
      btn.title = light ? "切换到深色" : "切换到浅色";
    }
    paint();

    btn.onclick = function () {
      apply(root.classList.contains("light") ? "dark" : "light");
      paint();
    };

    /* 优先挂到顶部导航的「设置」旁（.rail .foot），放在头像前面 */
    var host = document.querySelector(".rail .foot");
    if (host) {
      var av = host.querySelector(".avatar");
      if (av) host.insertBefore(btn, av);
      else host.appendChild(btn);
    } else {
      var tb = document.querySelector(".topbar .tb-acts");
      if (tb) {
        tb.insertBefore(btn, tb.firstChild);
      } else {
        /* 登录/注册这类满屏页：浮在右下角 */
        btn.classList.add("sg-theme-float");
        document.body.appendChild(btn);
      }
    }
  }

  apply(saved() || "dark");

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
