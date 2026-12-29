// 一键本地运行：后端 jar（8081） + 界面静态服务（8080，/api 反代 8081）
// 在 VS Code 里按 F5，或终端执行：node .vscode/dev-run.js
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");
const fs = require("fs");

const ROOT = path.resolve(__dirname, "..");
const SERVER_DIR = path.join(ROOT, "server");
const JAR = path.join(SERVER_DIR, "target", "album-server-1.0.0.jar");
const BACKEND_PORT = 8081;

if (!fs.existsSync(JAR)) {
  console.error("[错误] 找不到 " + JAR);
  console.error("       先在 server 目录执行：mvn -s settings.xml clean package -DskipTests");
  process.exit(1);
}

let backend = null;
let shuttingDown = false;

function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (backend && backend.exitCode === null) {
    try { backend.kill(); } catch (e) { /* 忽略 */ }
  }
  setTimeout(() => process.exit(code), 300);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
process.on("exit", () => {
  if (backend && backend.exitCode === null) {
    try { backend.kill(); } catch (e) { /* 忽略 */ }
  }
});

function relay(tag, chunk, isErr) {
  const lines = String(chunk).split(/\r?\n/).filter((l) => l.trim());
  for (const l of lines) {
    // Java 26 的 native access 警告走 stderr，是噪音；只放行 Spring 日志格式的行
    if (isErr && !/^\d{4}-\d{2}-\d{2}/.test(l.trim())) return;
    (isErr ? console.error : console.log)(tag + " " + l);
  }
}

console.log("[后端] 启动中 … java -jar target/album-server-1.0.0.jar --server.port=" + BACKEND_PORT);
backend = spawn("java", ["-jar", JAR, "--server.port=" + BACKEND_PORT, "--spring.h2.console.enabled=true"], {
  cwd: SERVER_DIR,
  stdio: ["ignore", "pipe", "pipe"],
});
backend.stdout.on("data", (d) => relay("[后端]", d, false));
backend.stderr.on("data", (d) => relay("[后端]", d, true));
backend.on("error", (e) => {
  console.error("[后端] 启动失败: " + e.message + "（确认 java 已加入 PATH）");
  shutdown(1);
});
backend.on("exit", (code) => {
  if (shuttingDown) return;
  console.error("[后端] 进程退出，code=" + code);
  shutdown(code || 1);
});

// 轮询等后端端口就绪后再起界面、开浏览器（最多等 40 秒）
function waitBackend(tries) {
  if (shuttingDown) return;
  const req = http.get({ host: "127.0.0.1", port: BACKEND_PORT, path: "/api/auth/me", timeout: 1500 }, (res) => {
    res.resume();
    ready();
  });
  req.on("error", retry);
  req.on("timeout", () => { req.destroy(); retry(); });
  function retry() {
    if (shuttingDown) return;
    if (tries <= 0) {
      console.error("[后端] 等了 40 秒还没就绪，请查看上面的日志（端口 " + BACKEND_PORT + " 是否被占用）");
      shutdown(1);
      return;
    }
    setTimeout(() => waitBackend(tries - 1), 500);
  }
}

let started = false;
function ready() {
  if (started || shuttingDown) return;
  started = true;
  require("./serve_ui.js");
  console.log("[提示] 界面已就绪；按 Ctrl+C 停止前后端；H2 控制台 http://localhost:8081/h2-console");
  if (process.env.NO_OPEN) return;
  try {
    const url = "http://localhost:8080";
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { stdio: "ignore", detached: true }).unref();
    } else {
      spawn("xdg-open", [url], { stdio: "ignore", detached: true }).unref();
    }
  } catch (e) {
    console.log("[提示] 没能自动开浏览器，手动打开 http://localhost:8080 即可");
  }
}

waitBackend(80);
