// 本地预览用的静态服务：托管 repo/web，并把 /api 反代到 8081 的后端
// 平时由 .vscode/dev-run.js 自动加载；也可以单独执行：node .vscode/serve_ui.js
const http = require("http");
const fs = require("fs");
const path = require("path");

const WEB = path.resolve(__dirname, "..", "web");
const BACKEND = { host: "127.0.0.1", port: 8081 };
const PORT = 8080;
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2",
};

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/") || req.url === "/api") {
    const headers = { ...req.headers, host: BACKEND.host + ":" + BACKEND.port };
    const p = http.request({ hostname: BACKEND.host, port: BACKEND.port, path: req.url, method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    p.on("error", (e) => { res.writeHead(502); res.end("proxy error " + e.message); });
    req.pipe(p);
    return;
  }
  let u = decodeURIComponent(req.url.split("?")[0]);
  if (u === "/") u = "/index.html";
  const file = path.join(WEB, u);
  if (!file.startsWith(path.normalize(WEB)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
});

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error("[界面] 8080 端口被占用：可能项目已经在运行（先关掉旧的终端窗口）");
  } else {
    console.error("[界面] 启动失败: " + e.message);
  }
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("[界面] http://localhost:8080  （静态文件 web/，/api 反代到 127.0.0.1:8081）");
});

module.exports = server;
