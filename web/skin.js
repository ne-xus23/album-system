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

  /* 岩彩背景层：柔光 + 敦煌矿物波浪线 + 暗角，对齐组员 React 版的氛围底 */
  function backdrop() {
    if (document.getElementById("sgBackdrop")) return;
    var d = document.createElement("div");
    d.id = "sgBackdrop";
    d.setAttribute("aria-hidden", "true");
    d.innerHTML =
      '<svg class="sg-waves" viewBox="0 0 1600 1200" preserveAspectRatio="none" fill="none">' +
      '<defs>' +
      '<linearGradient id="sgGold" x1="0%" y1="0%" x2="100%" y2="80%"><stop offset="0%" stop-color="#E5C07B" stop-opacity=".9"/><stop offset="35%" stop-color="#D4AF37" stop-opacity=".95"/><stop offset="68%" stop-color="#B83D2E" stop-opacity=".58"/><stop offset="100%" stop-color="#144D42" stop-opacity=".18"/></linearGradient>' +
      '<linearGradient id="sgMal" x1="100%" y1="10%" x2="0%" y2="90%"><stop offset="0%" stop-color="#2A7A6B" stop-opacity=".7"/><stop offset="42%" stop-color="#144D42" stop-opacity=".78"/><stop offset="75%" stop-color="#1A325A" stop-opacity=".48"/><stop offset="100%" stop-color="#E5C07B" stop-opacity=".2"/></linearGradient>' +
      '<linearGradient id="sgLap" x1="20%" y1="0%" x2="80%" y2="100%"><stop offset="0%" stop-color="#E5C07B" stop-opacity=".5"/><stop offset="45%" stop-color="#234375" stop-opacity=".82"/><stop offset="85%" stop-color="#12213D" stop-opacity=".7"/><stop offset="100%" stop-color="#0F3830" stop-opacity=".32"/></linearGradient>' +
      '</defs>' +
      '<path class="w1" d="M-100 240 C 320 80, 680 420, 1100 180 C 1380 30, 1550 260, 1750 140" stroke="url(#sgGold)" stroke-width="1.4"/>' +
      '<path class="w1" d="M-80 262 C 340 102, 700 442, 1110 202 C 1390 52, 1560 282, 1760 162" stroke="url(#sgGold)" stroke-opacity=".65" stroke-width=".75"/>' +
      '<path class="w2" d="M-150 680 C 260 520, 580 840, 990 620 C 1320 440, 1500 720, 1800 580" stroke="url(#sgMal)" stroke-width="1.6"/>' +
      '<path class="w2" d="M-130 706 C 280 546, 600 866, 1010 646 C 1340 466, 1520 746, 1820 606" stroke="url(#sgMal)" stroke-opacity=".52" stroke-width=".75"/>' +
      '<path class="w3" d="M-50 1020 C 400 860, 780 1150, 1220 940 C 1460 820, 1620 980, 1780 910" stroke="url(#sgLap)" stroke-width="1.4"/>' +
      '<path class="w3" d="M-30 1046 C 420 886, 800 1176, 1240 966 C 1480 846, 1640 1006, 1800 936" stroke="url(#sgGold)" stroke-opacity=".68" stroke-width=".65"/>' +
      '</svg>';
    document.body.insertBefore(d, document.body.firstChild);
  }

  function mount() {
    backdrop();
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
