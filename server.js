const express = require("express");
const path = require("path");
const fs = require("fs");
const https = require("https");
const { taskManager, findChromePath } = require("./src/rewardEngine");
const { checkForUpdate, applyUpdate } = require("./src/autoUpdater");
const { getAutoStartStatus, setAutoStart } = require("./src/autoStart");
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
  autoStartOnBoot: false,
  lastAutoStartDate: "",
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
    autoStartOnBoot: typeof src.autoStartOnBoot === "boolean" ? src.autoStartOnBoot : DEFAULT_CONFIG.autoStartOnBoot,
    lastAutoStartDate: typeof src.lastAutoStartDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(src.lastAutoStartDate) ? src.lastAutoStartDate : "",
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

let lastUiPingAt = 0;

function isUiActive() {
  return Date.now() - lastUiPingAt < 10000;
}

function getTodayLocalDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

function sleepMs(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

function checkInternetOnce(timeoutMs) {
  return new Promise(function(resolve) {
    let settled = false;
    function done(ok) {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    }
    try {
      const req = https.request(
        "https://rewards.bing.com",
        { method: "HEAD", timeout: timeoutMs || 5000 },
        function(res) {
          res.resume();
          done(true);
        }
      );
      req.on("timeout", function() {
        req.destroy();
        done(false);
      });
      req.on("error", function() {
        done(false);
      });
      req.end();
    } catch (e) {
      done(false);
    }
  });
}

async function waitForInternet(maxAttempts, intervalMs) {
  for (let i = 0; i < maxAttempts; i++) {
    if (await checkInternetOnce(5000)) return true;
    if (i < maxAttempts - 1) await sleepMs(intervalMs);
  }
  return false;
}

app.get("/api/status", function(req, res) {
  lastUiPingAt = Date.now();
  res.json(taskManager.getStatus());
});

app.get("/api/autostart", async function(req, res) {
  try {
    const status = await getAutoStartStatus(__dirname);
    const cfg = loadConfig();
    if (status.supported && cfg.autoStartOnBoot !== status.enabled) {
      saveConfig({ autoStartOnBoot: status.enabled });
    }
    res.json(Object.assign({}, status, { lastAutoStartDate: cfg.lastAutoStartDate || "" }));
  } catch (err) {
    res.status(500).json({ error: err.message, supported: process.platform === "win32", enabled: false });
  }
});

app.post("/api/autostart", async function(req, res) {
  const body = req.body || {};
  const enabled = Boolean(body.enabled);
  try {
    const status = await setAutoStart(enabled, __dirname);
    saveConfig({ autoStartOnBoot: status.enabled });
    res.json(Object.assign({
      success: true,
      message: status.enabled
        ? taskManager.msg("Đã bật tự động chạy khi mở máy Windows!", "Enabled auto-run on Windows startup!")
        : taskManager.msg("Đã tắt tự động chạy khi mở máy Windows.", "Disabled auto-run on Windows startup.")
    }, status));
  } catch (err) {
    res.status(500).json({ error: err.message, success: false });
  }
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
  lastUiPingAt = Date.now();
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

async function shutdownServerGracefully(reason) {
  console.log("[AUTO-START] Shutting down server (" + reason + ")...");
  try {
    await taskManager.cleanUp();
  } catch (e) {}
  try {
    await new Promise(function(resolve) {
      server.close(function() { resolve(); });
      setTimeout(resolve, 1500);
    });
  } catch (e) {}
  process.exit(0);
}

async function runStartupAutomationIfNeeded() {
  if (process.env.AUTO_START_LAUNCH !== "true") return;

  const cfg = loadConfig();
  taskManager.lang = cfg.lang || "vi";

  if (!cfg.autoStartOnBoot) {
    await sleepMs(3000);
    if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully("autoStartOnBoot disabled");
    }
    return;
  }

  const today = getTodayLocalDateStr();
  if (cfg.lastAutoStartDate === today) {
    taskManager.addLog(
      taskManager.msg(
        "ℹ️ Hôm nay (" + today + ") đã hoàn thành nhiệm vụ tự động khi mở máy. Bỏ qua chạy lặp.",
        "ℹ️ Startup auto-run already completed today (" + today + "). Skipping duplicate run."
      ),
      "info"
    );
    await sleepMs(3000);
    if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully("already completed today");
    }
    return;
  }

  const profileDir = path.join(__dirname, "profile");
  const hasProfile = fs.existsSync(profileDir) && fs.readdirSync(profileDir).length > 0;
  if (!hasProfile) {
    taskManager.addLog(
      taskManager.msg(
        "⚠️ Chưa có phiên đăng nhập Microsoft Rewards. Bỏ qua tự động chạy khi mở máy.",
        "⚠️ No Microsoft Rewards login profile found. Skipping startup auto-run."
      ),
      "warning"
    );
    await sleepMs(3000);
    if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully("not logged in");
    }
    return;
  }

  const rawInitialDelay = parseInt(process.env.AUTO_START_DELAY_MS, 10);
  const initialDelayMs = Number.isFinite(rawInitialDelay) && rawInitialDelay >= 0 ? rawInitialDelay : 20000;
  const rawNetInterval = parseInt(process.env.AUTO_START_NET_INTERVAL_MS, 10);
  const netIntervalMs = Number.isFinite(rawNetInterval) && rawNetInterval >= 500 ? rawNetInterval : 10000;

  taskManager.addLog(
    taskManager.msg(
      "⏳ Khởi động cùng Windows: đang chờ kết nối mạng ổn định trước khi tự động chạy...",
      "⏳ Windows startup launch: waiting for network connection before auto-running..."
    ),
    "info"
  );

  if (initialDelayMs > 0) {
    await sleepMs(initialDelayMs);
  }

  const online = await waitForInternet(12, netIntervalMs);
  if (!online) {
    taskManager.addLog(
      taskManager.msg(
        "⚠️ Không có kết nối mạng sau 2 phút. Hủy tự động chạy khi mở máy.",
        "⚠️ No internet connection after 2 minutes. Aborting startup auto-run."
      ),
      "warning"
    );
    await sleepMs(3000);
    if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully("offline");
    }
    return;
  }

  if (taskManager.isRunning || taskManager.isBusy) {
    return;
  }

  const latestCfg = loadConfig();
  taskManager.lang = latestCfg.lang || "vi";
  taskManager.addLog(
    taskManager.msg(
      "🚀 Bắt đầu nhiệm vụ tự động khi mở máy Windows...",
      "🚀 Starting automatic task on Windows startup..."
    ),
    "success"
  );

  try {
    await taskManager.startTask({
      mode: latestCfg.mode,
      count: latestCfg.count,
      minDelay: latestCfg.minDelay,
      maxDelay: latestCfg.maxDelay,
      autoClaimCards: latestCfg.autoClaimCards,
      headless: latestCfg.headless,
      autoCooldownWait: latestCfg.autoCooldownWait,
      edgeBrowsingStreak: latestCfg.edgeBrowsingStreak,
      lang: latestCfg.lang,
      chromePath: findChromePath()
    });
  } catch (err) {
    console.error("[AUTO-START] Task error:", err);
  }

  if (!taskManager.shouldStop && taskManager.loginStatus === "logged_in") {
    saveConfig({ lastAutoStartDate: today });
  }

  const shutdownWaitMs = isUiActive() ? 10000 : 2000;
  taskManager.addLog(
    taskManager.msg(
      "✅ Đã xong phiên tự động khi mở máy! Tự động tắt server sau " + Math.round(shutdownWaitMs / 1000) + " giây để tiết kiệm RAM...",
      "✅ Startup auto-run finished! Automatically shutting down server in " + Math.round(shutdownWaitMs / 1000) + "s to save RAM..."
    ),
    "success"
  );

  await sleepMs(shutdownWaitMs);
  if (!taskManager.isRunning && !taskManager.isBusy) {
    await shutdownServerGracefully("auto-start task finished");
  }
}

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

  if (process.env.AUTO_START_LAUNCH === "true") {
    runStartupAutomationIfNeeded().catch(function(err) {
      console.error("[AUTO-START] Unexpected error:", err);
    });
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
