const express = require("express");
const path = require("path");
const fs = require("fs");
const { taskManager, findChromePath } = require("./src/rewardEngine");
const { checkForUpdate, applyUpdate } = require("./src/autoUpdater");
const { execFile, spawn } = require("child_process");

const app = express();
const rawPort = parseInt(process.env.PORT, 10);
const PORT = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3000;
const HOST = "127.0.0.1";
const CONFIG_PATH = path.join(__dirname, "config.json");

const DEFAULT_CONFIG = {
  mode: "both",
  count: 20,
  minDelay: 4,
  maxDelay: 8,
  autoClaimCards: true,
  headless: true,
  autoCooldownWait: true,
  edgeBrowsingStreak: false,
  lang: "vi"
};

function sanitizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const mode = ["mobile", "desktop", "both"].includes(src.mode) ? src.mode : DEFAULT_CONFIG.mode;
  const countNum = parseInt(src.count, 10);
  const count = Number.isFinite(countNum) && countNum >= 1 && countNum <= 200 ? countNum : DEFAULT_CONFIG.count;
  let minDelayNum = parseInt(src.minDelay, 10);
  let maxDelayNum = parseInt(src.maxDelay, 10);
  if (!Number.isFinite(minDelayNum) || minDelayNum < 1) minDelayNum = DEFAULT_CONFIG.minDelay;
  if (!Number.isFinite(maxDelayNum) || maxDelayNum < 1) maxDelayNum = DEFAULT_CONFIG.maxDelay;
  if (minDelayNum > maxDelayNum) {
    const tmp = minDelayNum;
    minDelayNum = maxDelayNum;
    maxDelayNum = tmp;
  }
  const lang = src.lang === "en" ? "en" : "vi";
  return {
    mode,
    count,
    minDelay: minDelayNum,
    maxDelay: maxDelayNum,
    autoClaimCards: typeof src.autoClaimCards === "boolean" ? src.autoClaimCards : DEFAULT_CONFIG.autoClaimCards,
    headless: typeof src.headless === "boolean" ? src.headless : DEFAULT_CONFIG.headless,
    autoCooldownWait: typeof src.autoCooldownWait === "boolean" ? src.autoCooldownWait : DEFAULT_CONFIG.autoCooldownWait,
    edgeBrowsingStreak: typeof src.edgeBrowsingStreak === "boolean" ? src.edgeBrowsingStreak : DEFAULT_CONFIG.edgeBrowsingStreak,
    lang
  };
}

const initialConfig = (function() {
  try {
    if (fs.existsSync(CONFIG_PATH)) return sanitizeConfig(JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")));
  } catch (e) {}
  return Object.assign({}, DEFAULT_CONFIG);
})();
if (initialConfig.lang) taskManager.lang = initialConfig.lang;

app.use(function(req, res, next) {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    return res.status(403).json({ error: "Forbidden host" });
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.origin || "";
    const referer = req.headers.referer || "";
    const allowedPrefix = [
      "http://localhost:" + PORT,
      "http://127.0.0.1:" + PORT
    ];
    if (origin && !allowedPrefix.some(function(p) { return origin === p; })) {
      return res.status(403).json({ error: "Forbidden origin" });
    }
    if (!origin && referer && !allowedPrefix.some(function(p) { return referer.startsWith(p + "/") || referer === p; })) {
      return res.status(403).json({ error: "Forbidden referer" });
    }
  }
  next();
});
app.use(express.json({ limit: "64kb" }));
app.use("/public", function(req, res) { res.status(404).end(); });
app.use(express.static(path.join(__dirname, "public")));

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return sanitizeConfig(JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")));
    }
  } catch (e) {
    console.error("Error reading config.json:", e.message);
  }
  return Object.assign({}, DEFAULT_CONFIG);
}

function saveConfig(cfg) {
  try {
    const current = loadConfig();
    const updated = sanitizeConfig(Object.assign({}, current, cfg));
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(updated, null, 2), "utf8");
    return updated;
  } catch (e) {
    console.error("Error writing config.json:", e.message);
    return sanitizeConfig(cfg);
  }
}

app.get("/api/config", function(req, res) {
  const cfg = loadConfig();
  delete cfg.cookie;
  res.json(cfg);
});

app.post("/api/config", function(req, res) {
  const updated = saveConfig(req.body);
  if (updated && updated.lang) taskManager.lang = updated.lang;
  res.json({ message: taskManager.lang === "en" ? "Settings saved!" : "Da luu cau hinh!", config: updated });
});

app.get("/api/status", function(req, res) {
  res.json(taskManager.getStatus());
});

app.get("/api/chrome-path", function(req, res) {
  const detectedPath = findChromePath();
  res.json({
    detected: detectedPath,
    found: !!detectedPath
  });
});

app.post("/api/login", async function(req, res) {
  const { lang } = req.body || {};
  if (lang) taskManager.lang = lang === "en" ? "en" : "vi";
  if (taskManager.isRunning || taskManager.isBusy) {
    return res.status(409).json({ error: taskManager.lang === "en" ? "Another operation is already in progress. Please wait." : "Hệ thống đang bận tác vụ khác, vui lòng chờ hoặc dừng trước." });
  }
  try {
    taskManager.openLoginWindow(null).catch(function(err) {
      console.error("Login window error:", err);
    });
    res.json({ message: taskManager.lang === "en" ? "Login window opened! Sign in and close the window when done." : "Đã mở cửa sổ đăng nhập! Hãy đăng nhập rồi đóng cửa sổ lại.", success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/login-status", function(req, res) {
  const profileDir = path.join(__dirname, "profile");
  const hasProfile = fs.existsSync(profileDir) && fs.readdirSync(profileDir).length > 0;
  res.json({
    loginStatus: taskManager.loginStatus,
    hasProfile: hasProfile
  });
});

app.post("/api/start", async function(req, res) {
  const body = req.body || {};
  const rawMin = parseInt(body.minDelay, 10);
  const rawMax = parseInt(body.maxDelay, 10);
  if (Number.isFinite(rawMin) && Number.isFinite(rawMax) && rawMin > rawMax) {
    return res.status(400).json({ error: taskManager.lang === "en" ? "Min delay cannot exceed max delay." : "Delay tối thiểu không được lớn hơn delay tối đa." });
  }

  if (taskManager.isRunning || taskManager.isBusy) {
    return res.status(409).json({ error: taskManager.lang === "en" ? "Another operation is already running!" : "Đang có tác vụ khác đang chạy!" });
  }

  const cfg = loadConfig();
  const merged = sanitizeConfig(Object.assign({}, cfg, body));
  taskManager.lang = merged.lang;
  saveConfig(merged);

  taskManager.startTask({
    mode: merged.mode,
    count: merged.count,
    minDelay: merged.minDelay,
    maxDelay: merged.maxDelay,
    autoClaimCards: merged.autoClaimCards,
    headless: merged.headless,
    autoCooldownWait: merged.autoCooldownWait,
    edgeBrowsingStreak: merged.edgeBrowsingStreak,
    lang: merged.lang,
    chromePath: findChromePath()
  }).catch(function(err) {
    console.error("Task error:", err);
  });

  res.json({ message: merged.lang === "en" ? "Task started!" : "Đã khởi tạo nhiệm vụ!", success: true });
});

app.post("/api/stop", function(req, res) {
  taskManager.stop();
  res.json({ message: taskManager.lang === "en" ? "Stop signal sent!" : "Da phat lenh dung!", success: true });
});

app.post("/api/logout", async function(req, res) {
  if (taskManager.isRunning || taskManager.isBusy) {
    return res.status(409).json({ error: taskManager.lang === "en" ? "Stop the running task or login window before signing out." : "Hãy dừng tác vụ hoặc đóng cửa sổ đăng nhập trước khi đăng xuất." });
  }
  const profileDir = path.join(__dirname, "profile");
  try {
    taskManager.isBusy = true;
    await taskManager.cleanUp();
    if (fs.existsSync(profileDir)) {
      fs.rmSync(profileDir, { recursive: true, force: true });
    }
    taskManager.loginStatus = "not_logged_in";
    res.json({ message: taskManager.lang === "en" ? "Login session cleared. You can sign in again." : "Đã xóa session đăng nhập. Bạn có thể đăng nhập lại.", success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    taskManager.isBusy = false;
  }
});

app.get("/api/update/check", async function(req, res) {
  try {
    const info = await checkForUpdate(__dirname);
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message, hasUpdate: false });
  }
});

app.post("/api/update/apply", async function(req, res) {
  if (taskManager.isRunning || taskManager.isBusy) {
    return res.status(409).json({ error: taskManager.lang === "en" ? "Stop the running task before updating." : "Hãy dừng nhiệm vụ đang chạy trước khi cập nhật." });
  }
  taskManager.isBusy = true;
  try {
    await applyUpdate(__dirname);
    res.json({ success: true, restarting: true });
    setTimeout(async function() {
      try {
        await taskManager.cleanUp();
      } catch (e) {}
      try {
        await new Promise(function(resolve) {
          server.close(function() { resolve(); });
          setTimeout(resolve, 1500);
        });
      } catch (e) {}
      try {
        const child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
          cwd: __dirname,
          detached: true,
          stdio: "ignore",
          env: Object.assign({}, process.env, { NO_AUTO_OPEN: "true" })
        });
        child.unref();
      } catch (e) {}
      process.exit(0);
    }, 600);
  } catch (err) {
    taskManager.isBusy = false;
    if (err.message === "GIT_DEV_REPO") {
      return res.status(400).json({ error: taskManager.lang === "en" ? "Git repository detected. Use GitHub Desktop to pull updates." : "Thư mục này là Git repo dev, hãy dùng GitHub Desktop để pull." });
    }
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/shutdown", async function(req, res) {
  res.json({ message: "Dang tat toan bo tool...", success: true });
  console.log("Nhan lenh tat toan bo tool. Dang dong ung dung...");
  try {
    await taskManager.cleanUp();
  } catch (e) {}
  setTimeout(function() {
    process.exit(0);
  }, 800);
});

process.on("SIGINT", async function() {
  console.log("\nDang dong toan bo tien trinh...");
  await taskManager.cleanUp();
  process.exit(0);
});

process.on("uncaughtException", function(err) {
  console.error("[UNCAUGHT EXCEPTION]", err);
});

process.on("unhandledRejection", function(reason) {
  console.error("[UNHANDLED REJECTION]", reason);
});

const server = app.listen(PORT, HOST, function() {
  const url = "http://localhost:" + PORT;
  console.log("====================================================");
  console.log("MS Rewards Auto Tool v2 (Puppeteer) dang chay tai: " + url);
  console.log("Chrome detected: " + (findChromePath() || "KHONG TIM THAY"));
  console.log("====================================================");

  if (process.env.NO_AUTO_OPEN !== "true") {
    setTimeout(function() {
      execFile("cmd", ["/c", "start", "", url], function(err) {
        if (err) console.log("Mo trinh duyet bang tay tai: " + url);
      });
    }, 500);
  }
});

server.on("error", function(err) {
  if (err.code === "EADDRINUSE") {
    console.error("\n[LOI] Port " + PORT + " dang bi chiem boi tien trinh khac!");
    console.error("-> Hay chay file Tat-Tool.bat de giai phong port roi chay lai.\n");
  } else {
    console.error("Server error:", err.message);
  }
});

