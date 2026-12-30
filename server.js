const express = require("express");
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const https = require("https");
const { taskManager, findChromePath } = require("./src/rewardEngine");
const { checkForUpdate, applyUpdate } = require("./src/autoUpdater");
const { getAutoStartStatus, setAutoStart } = require("./src/autoStart");
const { showPopup } = require("./src/notify");
const { execFile, spawn } = require("child_process");

const app = express();
const rawPort = parseInt(process.env.PORT, 10);
const PORT = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3000;
const HOST = "127.0.0.1";
const CONFIG_PATH = path.join(__dirname, "config.json");
const AUTOSTART_LOG_PATH = path.join(__dirname, "autostart.log");

function appendAutoStartLog(line) {
  if (process.env.AUTO_START_LAUNCH !== "true") return;
  try {
    const ts = new Date().toLocaleString("vi-VN", { hour12: false });
    fs.appendFileSync(AUTOSTART_LOG_PATH, "[" + ts + "] " + line + "\n", "utf8");
  } catch (e) {}
}

if (process.env.AUTO_START_LAUNCH === "true") {
  try {
    fs.writeFileSync(AUTOSTART_LOG_PATH, "", "utf8");
  } catch (e) {}
  const origAddLog = taskManager.addLog.bind(taskManager);
  taskManager.addLog = function(message, type) {
    appendAutoStartLog("[" + String(type || "info").toUpperCase() + "] " + String(message || ""));
    return origAddLog(message, type);
  };
  appendAutoStartLog("Server started with AUTO_START_LAUNCH=true");
}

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
let manualTaskStarted = false;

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

function hasActiveNetworkInterface() {
  try {
    const interfaces = os.networkInterfaces();
    const names = Object.keys(interfaces || {});
    for (let i = 0; i < names.length; i++) {
      const addrs = interfaces[names[i]] || [];
      for (let j = 0; j < addrs.length; j++) {
        const addr = addrs[j];
        if (!addr || addr.internal || !addr.address) continue;
        const ip = String(addr.address).trim().toLowerCase();
        if (ip === "0.0.0.0" || ip === "::") continue;
        if (/^169\.254\./.test(ip)) continue;
        if (/^fe[89ab][0-9a-f]:/.test(ip)) continue;
        return true;
      }
    }
    return false;
  } catch (e) {
    return true;
  }
}

function isAllowedRedirectLocation(locationHeader) {
  if (!locationHeader) return true;
  const loc = String(locationHeader).trim();
  if (!loc || loc.startsWith("/")) return true;
  try {
    const parsed = new URL(loc);
    const host = (parsed.hostname || "").toLowerCase();
    if (host === "127.0.0.1" || host === "localhost") return true;
    return /(^|\.)(bing\.com|microsoft\.com|live\.com|microsoftonline\.com|msn\.com)$/.test(host);
  } catch (e) {
    return false;
  }
}

function isValidOnlineResponse(statusCode, locationHeader) {
  if (statusCode >= 200 && statusCode < 300) return true;
  if (statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308) {
    return isAllowedRedirectLocation(locationHeader);
  }
  return false;
}

function checkInternetOnce(timeoutMs, targetUrl) {
  const url = targetUrl || process.env.AUTO_START_CHECK_URL || "https://rewards.bing.com";
  const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/i.test(url);
  if (!isLoopback && !hasActiveNetworkInterface()) {
    return Promise.resolve(false);
  }
  const waitTimeout = timeoutMs || 5000;
  const client = url.startsWith("http://") ? http : https;
  return new Promise(function(resolve) {
    let settled = false;
    let req = null;
    const guard = setTimeout(function() {
      if (req) {
        try { req.destroy(); } catch (e) {}
      }
      done(false);
    }, waitTimeout + 1500);
    function done(ok) {
      if (!settled) {
        settled = true;
        clearTimeout(guard);
        resolve(ok);
      }
    }
    try {
      req = client.request(
        url,
        {
          method: "HEAD",
          timeout: waitTimeout,
          agent: false,
          headers: { Connection: "close" }
        },
        function(res) {
          res.resume();
          const code = res.statusCode || 0;
          const loc = res.headers ? res.headers.location : "";
          done(isValidOnlineResponse(code, loc));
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

async function sleepWithCancel(totalMs, shouldCancel) {
  const stepMs = totalMs > 2000 ? 2000 : totalMs;
  let elapsed = 0;
  while (elapsed < totalMs) {
    const cancelReason = shouldCancel ? shouldCancel() : null;
    if (cancelReason) return cancelReason;
    const chunk = Math.min(stepMs, totalMs - elapsed);
    await sleepMs(chunk);
    elapsed += chunk;
  }
  return shouldCancel ? shouldCancel() : null;
}

async function waitForInternetUntilReady(opts) {
  const fastAttempts = opts.fastAttempts || 12;
  const fastIntervalMs = opts.fastIntervalMs || 10000;
  const slowIntervalMs = opts.slowIntervalMs || 30000;
  const maxAttempts = opts.maxAttempts || 0;
  const shouldCancel = opts.shouldCancel;
  const onFirstOffline = opts.onFirstOffline;

  let attempt = 0;
  let notifiedOffline = false;
  while (true) {
    const cancelReason = shouldCancel ? shouldCancel() : null;
    if (cancelReason) {
      return { online: false, reason: cancelReason };
    }
    if (await checkInternetOnce(5000)) {
      return { online: true, wasOffline: attempt > 0 };
    }
    if (!notifiedOffline) {
      notifiedOffline = true;
      if (onFirstOffline) onFirstOffline();
    }
    attempt += 1;
    if (maxAttempts > 0 && attempt >= maxAttempts) {
      return { online: false, reason: "timeout" };
    }
    const waitMs = attempt < fastAttempts ? fastIntervalMs : slowIntervalMs;
    const cancelDuringSleep = await sleepWithCancel(waitMs, shouldCancel);
    if (cancelDuringSleep) {
      return { online: false, reason: cancelDuringSleep };
    }
  }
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

  manualTaskStarted = true;
  const cfg = loadConfig();
  const merged = sanitizeConfig(Object.assign({}, cfg, body));
  taskManager.lang = merged.lang;
  saveConfig(merged);

  const runDate = getTodayLocalDateStr();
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
  }).then(function() {
    if (didTaskSucceed(false)) {
      saveConfig({ lastAutoStartDate: runDate });
    }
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

function didTaskSucceed(startTaskThrew) {
  const runResult = taskManager.lastRunResult;
  const hasSearchTotal = taskManager.stats && taskManager.stats.total > 0;
  const allSearchesFailed = hasSearchTotal && taskManager.stats.successful === 0 && taskManager.stats.failed > 0;
  return Boolean(
    !startTaskThrew &&
    runResult &&
    runResult.completed &&
    !runResult.stopped &&
    !runResult.error &&
    runResult.loggedIn &&
    !allSearchesFailed
  );
}

async function shutdownServerGracefully(reason) {
  appendAutoStartLog("Shutting down server: " + reason);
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
    if (!isUiActive()) {
      const shown = showPopup(
        taskManager.msg(
          "MS Rewards Auto — Cần đăng nhập",
          "MS Rewards Auto — Sign-in required"
        ),
        taskManager.msg(
          "Chế độ tự chạy khi mở máy hôm nay không thể thực hiện vì chưa có phiên đăng nhập Microsoft.\n\nHãy mở MS Rewards Auto và bấm \"Đăng nhập\" để tiếp tục.",
          "Today's background auto-run could not start because no Microsoft session was found.\n\nPlease open MS Rewards Auto and click \"Sign in\" to continue."
        ),
        "warning"
      );
      if (shown) appendAutoStartLog("Displayed sign-in required warning popup");
    }
    await sleepMs(3000);
    if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully("not logged in");
    }
    return;
  }

  const rawInitialDelay = parseInt(process.env.AUTO_START_DELAY_MS, 10);
  const initialDelayMs = Number.isFinite(rawInitialDelay) && rawInitialDelay >= 0 ? rawInitialDelay : 20000;
  const rawNetInterval = parseInt(process.env.AUTO_START_NET_INTERVAL_MS, 10);
  const netIntervalMs = Number.isFinite(rawNetInterval) && rawNetInterval >= 100 ? rawNetInterval : 10000;
  const rawOfflineInterval = parseInt(process.env.AUTO_START_OFFLINE_INTERVAL_MS, 10);
  const offlineIntervalMs = Number.isFinite(rawOfflineInterval) && rawOfflineInterval >= 100 ? rawOfflineInterval : 30000;
  const rawMaxAttempts = parseInt(process.env.AUTO_START_MAX_WAIT_ATTEMPTS, 10);
  const maxWaitAttempts = Number.isFinite(rawMaxAttempts) && rawMaxAttempts > 0 ? rawMaxAttempts : 0;

  function getCancelReason() {
    if (manualTaskStarted || taskManager.isRunning || taskManager.isBusy) return "manual";
    const currentCfg = loadConfig();
    if (!currentCfg.autoStartOnBoot) return "disabled";
    if (currentCfg.lastAutoStartDate === getTodayLocalDateStr()) return "already_completed";
    return null;
  }

  taskManager.addLog(
    taskManager.msg(
      "⏳ Khởi động cùng Windows: đang chờ kết nối mạng ổn định trước khi tự động chạy...",
      "⏳ Windows startup launch: waiting for network connection before auto-running..."
    ),
    "info"
  );

  if (initialDelayMs > 0) {
    const cancelEarly = await sleepWithCancel(initialDelayMs, getCancelReason);
    if (cancelEarly) {
      if (cancelEarly !== "manual" && !isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
        await shutdownServerGracefully(cancelEarly);
      }
      return;
    }
  }

  const netResult = await waitForInternetUntilReady({
    fastAttempts: 12,
    fastIntervalMs: netIntervalMs,
    slowIntervalMs: offlineIntervalMs,
    maxAttempts: maxWaitAttempts,
    shouldCancel: getCancelReason,
    onFirstOffline: function() {
      taskManager.addLog(
        taskManager.msg(
          "🌐 Chưa có kết nối mạng. Tool sẽ tiếp tục chờ ngầm và tự động chạy ngay khi máy có Wi-Fi/Internet...",
          "🌐 No internet connection yet. Waiting silently in the background and will auto-run once internet is connected..."
        ),
        "warning"
      );
    }
  });

  if (!netResult.online) {
    if (netResult.reason === "timeout") {
      taskManager.addLog(
        taskManager.msg(
          "⚠️ Hết thời gian chờ kết nối mạng. Hủy tự động chạy khi mở máy.",
          "⚠️ Timed out waiting for internet connection. Aborting startup auto-run."
        ),
        "warning"
      );
    }
    if (netResult.reason !== "manual") {
      await sleepMs(3000);
      if (!isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
        await shutdownServerGracefully(netResult.reason || "offline");
      }
    }
    return;
  }

  if (netResult.wasOffline && initialDelayMs > 0) {
    const settleMs = Math.min(3000, initialDelayMs);
    const cancelSettle = await sleepWithCancel(settleMs, getCancelReason);
    if (cancelSettle) {
      if (cancelSettle !== "manual" && !isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
        await shutdownServerGracefully(cancelSettle);
      }
      return;
    }
  }

  const finalCancel = getCancelReason();
  if (finalCancel) {
    if (finalCancel !== "manual" && !isUiActive() && !taskManager.isRunning && !taskManager.isBusy) {
      await shutdownServerGracefully(finalCancel);
    }
    return;
  }

  const runDate = getTodayLocalDateStr();
  const latestCfg = loadConfig();
  taskManager.lang = latestCfg.lang || "vi";
  taskManager.addLog(
    taskManager.msg(
      "🚀 Bắt đầu nhiệm vụ tự động khi mở máy Windows...",
      "🚀 Starting automatic task on Windows startup..."
    ),
    "success"
  );

  let startTaskThrew = false;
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
    startTaskThrew = true;
    console.error("[AUTO-START] Task error:", err);
  }

  const runResult = taskManager.lastRunResult;
  const taskSucceeded = didTaskSucceed(startTaskThrew);

  if (taskSucceeded) {
    saveConfig({ lastAutoStartDate: runDate });
  }

  const authFailed = Boolean(
    !taskSucceeded &&
    !startTaskThrew &&
    runResult &&
    !runResult.stopped &&
    !runResult.loggedIn &&
    runResult.authFailureReason
  );
  if (authFailed && !isUiActive()) {
    const shown = showPopup(
      taskManager.msg(
        "MS Rewards Auto — Hết phiên đăng nhập",
        "MS Rewards Auto — Session expired"
      ),
      taskManager.msg(
        "Chế độ chạy ngầm hôm nay đã dừng vì phiên đăng nhập Microsoft Rewards hết hạn (đã thử tự làm mới SSO nhưng không thành công).\n\nHãy mở MS Rewards Auto, bấm \"Đăng xuất\" rồi \"Đăng nhập\" lại để chạy bù cho hôm nay.",
        "Today's background auto-run stopped because your Microsoft Rewards session expired (automatic SSO refresh also failed).\n\nPlease open MS Rewards Auto, click \"Sign out\" and \"Sign in\" again to run today's tasks."
      ),
      "warning"
    );
    if (shown) appendAutoStartLog("Displayed session-expired warning popup");
  }

  if (runResult && runResult.stopped && isUiActive()) {
    return;
  }

  const shutdownWaitMs = isUiActive() ? 10000 : 2000;
  if (taskSucceeded) {
    taskManager.addLog(
      taskManager.msg(
        "✅ Đã xong phiên tự động khi mở máy! Tự động tắt server sau " + Math.round(shutdownWaitMs / 1000) + " giây để tiết kiệm RAM...",
        "✅ Startup auto-run finished! Automatically shutting down server in " + Math.round(shutdownWaitMs / 1000) + "s to save RAM..."
      ),
      "success"
    );
  } else {
    taskManager.addLog(
      taskManager.msg(
        "⚠️ Phiên tự động khi mở máy chưa hoàn tất. Sẽ tự động tắt server sau " + Math.round(shutdownWaitMs / 1000) + " giây...",
        "⚠️ Startup auto-run did not complete cleanly. Shutting down server in " + Math.round(shutdownWaitMs / 1000) + "s..."
      ),
      "warning"
    );
  }

  await sleepMs(shutdownWaitMs);
  if (!taskManager.isRunning && !taskManager.isBusy) {
    await shutdownServerGracefully(taskSucceeded ? "auto-start task finished" : "auto-start task incomplete");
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
