const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { taskManager, findChromePath } = require("./src/rewardEngine");
const { checkForUpdate, applyUpdate } = require("./src/autoUpdater");
const { exec, spawn } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;
const CONFIG_PATH = path.join(__dirname, "config.json");

const initialConfig = (function() {
  try {
    if (fs.existsSync(CONFIG_PATH)) return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch (e) {}
  return {};
})();
if (initialConfig.lang) taskManager.lang = initialConfig.lang;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    }
  } catch (e) {
    console.error("Error reading config.json:", e.message);
  }
  return { mode: "both", count: 20, minDelay: 4, maxDelay: 8, autoClaimCards: true, headless: true };
}

function saveConfig(cfg) {
  try {
    const current = loadConfig();

    delete current.cookie;
    const updated = Object.assign({}, current, cfg);
    delete updated.cookie;
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(updated, null, 2), "utf8");
    return updated;
  } catch (e) {
    console.error("Error writing config.json:", e.message);
    return cfg;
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
  const { chromePath, lang } = req.body;
  if (lang) taskManager.lang = lang;
  if (taskManager.isRunning) {
    return res.status(400).json({ error: taskManager.lang === "en" ? "A task is already running. Stop it first." : "Dang co nhiem vu chay, vui long dung truoc." });
  }
  try {
    taskManager.openLoginWindow(chromePath || null).catch(function(err) {
      console.error("Login window error:", err);
    });
    res.json({ message: taskManager.lang === "en" ? "Login window opened! Sign in and close the window when done." : "Da mo cua so dang nhap! Hay dang nhap roi dong cua so lai.", success: true });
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
  const { mode, count, minDelay, maxDelay, autoClaimCards, headless, autoCooldownWait, edgeBrowsingStreak, lang } = req.body;

  if (taskManager.isRunning) {
    return res.status(400).json({ error: taskManager.lang === "en" ? "Task is already running!" : "Nhiem vu dang chay!" });
  }

  const cfg = loadConfig();
  const activeLang = lang || cfg.lang || taskManager.lang || "vi";
  taskManager.lang = activeLang;
  saveConfig({ mode, count, minDelay, maxDelay, autoClaimCards, headless, autoCooldownWait, edgeBrowsingStreak, lang: activeLang });

  taskManager.startTask({
    mode: mode || cfg.mode || "both",
    count: parseInt(count, 10) || cfg.count || 20,
    minDelay: parseInt(minDelay, 10) || cfg.minDelay || 4,
    maxDelay: parseInt(maxDelay, 10) || cfg.maxDelay || 8,
    autoClaimCards: autoClaimCards !== false,
    headless: headless !== false,
    autoCooldownWait: autoCooldownWait !== false,
    edgeBrowsingStreak: edgeBrowsingStreak === true,
    lang: activeLang,
    chromePath: findChromePath()
  }).catch(function(err) {
    console.error("Task error:", err);
  });

  res.json({ message: activeLang === "en" ? "Task started!" : "Da khoi tao nhiem vu!", success: true });
});

app.post("/api/stop", function(req, res) {
  taskManager.stop();
  res.json({ message: taskManager.lang === "en" ? "Stop signal sent!" : "Da phat lenh dung!", success: true });
});

app.post("/api/logout", function(req, res) {
  const profileDir = path.join(__dirname, "profile");
  try {
    if (fs.existsSync(profileDir)) {
      fs.rmSync(profileDir, { recursive: true, force: true });
    }
    taskManager.loginStatus = "not_logged_in";
    res.json({ message: taskManager.lang === "en" ? "Login session cleared. You can sign in again." : "Da xoa session dang nhap. Ban co the dang nhap lai.", success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
  if (taskManager.isRunning) {
    return res.status(400).json({ error: taskManager.lang === "en" ? "Stop the running task before updating." : "Hãy dừng nhiệm vụ đang chạy trước khi cập nhật." });
  }
  try {
    await applyUpdate(__dirname);
    res.json({ success: true, restarting: true });
    setTimeout(async function() {
      try {
        await taskManager.cleanUp();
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

const server = app.listen(PORT, function() {
  const url = "http://localhost:" + PORT;
  console.log("====================================================");
  console.log("MS Rewards Auto Tool v2 (Puppeteer) dang chay tai: " + url);
  console.log("Chrome detected: " + (findChromePath() || "KHONG TIM THAY"));
  console.log("====================================================");

  if (process.env.NO_AUTO_OPEN !== "true") {
    setTimeout(function() {
      exec('start "" "' + url + '"', function(err) {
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

