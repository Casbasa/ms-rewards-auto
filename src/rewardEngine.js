const puppeteer = require("puppeteer-core");
const path = require("path");
const fs = require("fs");
const net = require("net");
const http = require("http");
const { execFileSync } = require("child_process");
const { showPopup } = require("./notify");

function findHeadlessShellPath() {
  const baseDir = path.join(__dirname, "..", "headless-shell");
  if (!fs.existsSync(baseDir)) return null;
  const stack = [baseDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile() && entry.name.toLowerCase() === "chrome-headless-shell.exe") {
        return full;
      }
    }
  }
  return null;
}

function findEdgePath() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";

  const candidates = [
    path.join(localAppData, "Microsoft\\Edge\\Application\\msedge.exe"),
    path.join(programFiles, "Microsoft\\Edge\\Application\\msedge.exe"),
    path.join(programFilesX86, "Microsoft\\Edge\\Application\\msedge.exe")
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function findChromePath() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";

  const candidates = [
    path.join(localAppData, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(programFiles, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(programFilesX86, "Google\\Chrome\\Application\\chrome.exe"),
    path.join(localAppData, "Microsoft\\Edge\\Application\\msedge.exe"),
    path.join(programFiles, "Microsoft\\Edge\\Application\\msedge.exe"),
    path.join(programFilesX86, "Microsoft\\Edge\\Application\\msedge.exe"),
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

const SAMPLE_SUBJECTS = [
  "tin tuc cong nghe moi nhat 2026",
  "thoi tiet ha noi da nang sai gon",
  "ket qua bong da ngoai hang anh",
  "cach lam banh mi viet nam",
  "top phim chieu rap hay nhat",
  "gia vang hom nay bao nhieu",
  "hoc lap trinh javascript nodejs",
  "game moi ra mat thang nay",
  "dien thoai pin trau gia re",
  "du lich sapa da lat mua nao dep",
  "cong thuc nau com tam ngon",
  "danh sach bai hat hot tiktok",
  "gia xe may honda yamaha",
  "lich thi dau champions league",
  "kinh nghiem phuot tay bac",
  "xe dien vinfast moi nhat",
  "huong dan dung ai chatgpt",
  "bi quyet hoc tieng anh cap toc",
  "mon ngon moi ngay de lam",
  "review tai nghe true wireless",
  "so sanh iphone samsung galaxy",
  "cach tiet kiem dien trong gia dinh",
  "lich nghi le 2026 chinh thuc",
  "top series phim netflix hay nhat",
  "meo tang toc may tinh windows"
];

const SEARCH_PREFIXES = [
  "tim hieu ve", "huong dan", "review", "chi tiet", "top 10",
  "tin moi", "danh gia", "so sanh", "bang gia", "kinh nghiem"
];

function generateKeywords(count) {
  count = count || 30;
  const set = new Set();
  while (set.size < count) {
    const subject = SAMPLE_SUBJECTS[Math.floor(Math.random() * SAMPLE_SUBJECTS.length)];
    const prefix = SEARCH_PREFIXES[Math.floor(Math.random() * SEARCH_PREFIXES.length)];
    const suffix = Math.floor(Math.random() * 900 + 100);
    set.add(prefix + " " + subject + " " + suffix);
  }
  return Array.from(set);
}

const MOBILE_UA = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36 EdgA/128.0.0.0";
const MOBILE_UA_METADATA = {
  brands: [
    { brand: "Chromium", version: "128" },
    { brand: "Not;A=Brand", version: "24" },
    { brand: "Microsoft Edge", version: "128" }
  ],
  fullVersionList: [
    { brand: "Chromium", version: "128.0.0.0" },
    { brand: "Not;A=Brand", version: "24.0.0.0" },
    { brand: "Microsoft Edge", version: "128.0.0.0" }
  ],
  platform: "Android",
  platformVersion: "14.0.0",
  architecture: "",
  model: "SM-S918B",
  mobile: true,
  bitness: "",
  wow64: false
};
const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 Edg/128.0.0.0";

function buildLaunchOptions(execPath, profileDir, headless, viewport) {
  return {
    executablePath: execPath,
    headless: headless,
    userDataDir: profileDir,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-blink-features=AutomationControlled",
      "--disable-infobars",
      "--window-size=1280,800"
    ],
    defaultViewport: viewport !== undefined ? viewport : { width: 1280, height: 800 }
  };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function waitForCdpReady(port, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 15000);
  return new Promise((resolve, reject) => {
    function attempt() {
      const req = http.get("http://127.0.0.1:" + port + "/json/version", { timeout: 1500 }, (res) => {
        let body = "";
        res.on("data", (c) => { body += c; });
        res.on("end", () => {
          if (res.statusCode === 200 && body.includes("webSocketDebuggerUrl")) {
            resolve();
          } else if (Date.now() < deadline) {
            setTimeout(attempt, 150);
          } else {
            reject(new Error("CDP endpoint not ready"));
          }
        });
      });
      req.on("error", () => {
        if (Date.now() < deadline) setTimeout(attempt, 150);
        else reject(new Error("CDP connection timed out"));
      });
      req.on("timeout", () => {
        req.destroy();
      });
    }
    attempt();
  });
}

async function launchOnHiddenDesktop(execPath, profileDir, viewport) {
  const helperScript = path.join(__dirname, "launchHiddenDesktop.ps1");
  if (process.platform !== "win32" || !fs.existsSync(helperScript)) {
    throw new Error("Hidden desktop launcher unavailable");
  }
  const port = await getFreePort();
  const args = [
    "--remote-debugging-port=" + port,
    "--remote-debugging-address=127.0.0.1",
    "--user-data-dir=" + profileDir,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--disable-blink-features=AutomationControlled",
    "--disable-infobars",
    "--window-size=1280,800",
    "about:blank"
  ];
  const out = execFileSync("powershell", [
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", helperScript
  ], {
    encoding: "utf8",
    timeout: 10000,
    env: Object.assign({}, process.env, {
      HIDDEN_EXE: execPath,
      HIDDEN_ARGS_JSON: JSON.stringify(args)
    })
  }).trim();

  const pid = parseInt(out.split(/\r?\n/).pop(), 10);
  if (!Number.isFinite(pid) || pid <= 0) {
    throw new Error("Invalid hidden desktop PID: " + out);
  }

  try {
    await waitForCdpReady(port, 15000);
    const browser = await puppeteer.connect({
      browserURL: "http://127.0.0.1:" + port,
      defaultViewport: viewport !== undefined ? viewport : { width: 1280, height: 800 }
    });
    browser._hiddenDesktopPid = pid;
    return browser;
  } catch (err) {
    try {
      execFileSync("taskkill", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore", timeout: 3000 });
    } catch (e) { }
    throw err;
  }
}

class TaskManager {
  constructor() {
    this.isRunning = false;
    this.isBusy = false;
    this.shouldStop = false;
    this.logs = [];
    this.stats = {
      total: 0, completed: 0, successful: 0, failed: 0,
      cardCount: 0, cardsCompleted: 0, currentKeyword: "", currentMode: "",
      pointsBefore: null, pointsAfter: null, pointsEarned: 0
    };
    this.loginStatus = "unknown";
    this.lastRunResult = null;
    this.activeBrowser = null;
    this._stopTimer = null;
    this.lang = "vi";
  }

  msg(viText, enText) {
    return this.lang === "en" ? enText : viText;
  }

  addLog(message, type) {
    type = type || "info";
    const timestamp = new Date().toLocaleTimeString(this.lang === "en" ? "en-US" : "vi-VN", { hour12: false });
    const logItem = { timestamp, message, type };
    this.logs.push(logItem);
    if (this.logs.length > 300) this.logs.shift();
    console.log("[" + type.toUpperCase() + "] " + message);
    return logItem;
  }

  _killProfileBrowsers() {
    if (process.platform !== "win32") return;
    try {
      const profileDir = path.join(__dirname, "..", "profile").replace(/'/g, "''");
      const psCmd =
        "$p = '" + profileDir + "'; " +
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='chrome-headless-shell.exe'\" -ErrorAction SilentlyContinue " +
        "| Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($p, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 } " +
        "| ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
      execFileSync("powershell", ["-NoProfile", "-Command", psCmd], { stdio: "ignore", timeout: 4000 });
    } catch (e) { }
  }

  async _forceKillBrowser(browser) {
    if (!browser) return;
    let pid = browser._hiddenDesktopPid || null;
    try {
      const proc = browser.process();
      if (proc && proc.pid) pid = proc.pid;
    } catch (e) { }

    try {
      const pages = await Promise.race([
        browser.pages(),
        new Promise((r) => setTimeout(() => r([]), 1000))
      ]);
      await Promise.all((pages || []).map((p) => p.close().catch(() => { })));
      await new Promise((r) => setTimeout(r, 300));
    } catch (e) { }

    let closedCleanly = false;
    try {
      await Promise.race([
        browser.close().then(() => { closedCleanly = true; }),
        new Promise((r) => setTimeout(r, 3000))
      ]);
    } catch (e) { }

    if (!closedCleanly && pid) {
      try {
        if (process.platform === "win32") {
          execFileSync("taskkill", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore", timeout: 3000 });
        } else {
          process.kill(pid, "SIGKILL");
        }
      } catch (e) { }
    }
    if (!closedCleanly) {
      this._killProfileBrowsers();
    }
  }

  async cleanUp() {
    this.shouldStop = true;
    if (this.activeBrowser) {
      const b = this.activeBrowser;
      this.activeBrowser = null;
      await this._forceKillBrowser(b);
    } else {
      this._killProfileBrowsers();
    }
    this.isRunning = false;
  }

  async stop() {
    if (this.isRunning) {
      this.shouldStop = true;
      this.addLog(this.msg("Đã phát lệnh dừng, đang đóng trình duyệt gọn gàng...", "Stop signal sent, closing browser cleanly..."), "warning");
      if (this._stopTimer) clearTimeout(this._stopTimer);
      this._stopTimer = setTimeout(() => {
        if (this.isRunning && this.activeBrowser) {
          const b = this.activeBrowser;
          this.activeBrowser = null;
          this._forceKillBrowser(b).catch(() => { });
        }
      }, 5000);
    }
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      loginStatus: this.loginStatus,
      stats: this.stats,
      logs: this.logs,
      chromePath: findChromePath()
    };
  }

  async openLoginWindow(chromePath) {
    if (this.isRunning || this.isBusy) {
      throw new Error(this.msg("Hệ thống đang bận tác vụ khác.", "Another operation is already in progress."));
    }
    const execPath = chromePath || findChromePath();
    if (!execPath) throw new Error(this.msg("Không tìm thấy Chrome/Edge trên máy. Hãy cài Chrome hoặc Edge.", "Chrome/Edge not found on this machine. Please install Chrome or Edge."));

    const profileDir = path.join(__dirname, "..", "profile");
    if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });

    this.isBusy = true;
    this.loginStatus = "logging_in";
    this.addLog(this.msg("🌐 Đang mở cửa sổ đăng nhập Microsoft...", "🌐 Opening Microsoft sign-in window..."), "info");

    try {
      const browser = await puppeteer.launch(buildLaunchOptions(execPath, profileDir, false, null));
      this.activeBrowser = browser;

      const pages = await browser.pages();
      const page = pages[0] || await browser.newPage();
      await page.goto("https://rewards.microsoft.com", { waitUntil: "domcontentloaded", timeout: 30000 });

      this.addLog(this.msg("🔑 Hãy đăng nhập tài khoản Microsoft trong cửa sổ vừa mở. Sau khi xong hãy đóng cửa sổ lại.", "🔑 Sign in to your Microsoft account in the opened window, then close it when done."), "info");

      await new Promise((resolve) => {
        browser.on("disconnected", () => {
          this.activeBrowser = null;
          resolve();
        });
      });

      const verify = await this._verifyProfileLoggedIn(execPath, profileDir);
      if (verify.loggedIn) {
        this.loginStatus = "logged_in";
        this.addLog(this.msg(
          "✅ Đã xác nhận đăng nhập thành công! (Điểm hiện tại: " + (verify.points !== null ? verify.points : "N/A") + ")",
          "✅ Sign-in verified! (Current points: " + (verify.points !== null ? verify.points : "N/A") + ")"
        ), "success");
        return { success: true, loggedIn: true };
      } else {
        this.loginStatus = "not_logged_in";
        this.addLog(this.msg(
          "❌ Chưa thấy phiên đăng nhập Microsoft hợp lệ (" + verify.reason + "). Hãy thử đăng nhập lại.",
          "❌ No valid Microsoft session found (" + verify.reason + "). Please try signing in again."
        ), "error");
        return { success: false, loggedIn: false };
      }
    } catch (err) {
      this.loginStatus = "not_logged_in";
      this.activeBrowser = null;
      throw err;
    } finally {
      this.isBusy = false;
    }
  }

  async _verifyProfileLoggedIn(execPath, profileDir) {
    let checkBrowser = null;
    try {
      const shellPath = findHeadlessShellPath();
      if (shellPath) {
        checkBrowser = await puppeteer.launch(buildLaunchOptions(shellPath, profileDir, "shell"));
      } else if (process.platform === "win32") {
        try {
          checkBrowser = await launchOnHiddenDesktop(execPath, profileDir);
        } catch (e) {
          checkBrowser = await puppeteer.launch(buildLaunchOptions(execPath, profileDir, "new"));
        }
      } else {
        checkBrowser = await puppeteer.launch(buildLaunchOptions(execPath, profileDir, "new"));
      }
      const page = await checkBrowser.newPage();
      await page.setUserAgent(DESKTOP_UA);
      const res = await this._checkRewardsAuth(page);
      await page.close().catch(() => { });
      return res;
    } catch (e) {
      return { loggedIn: false, points: null, reason: e.message };
    } finally {
      if (checkBrowser) await checkBrowser.close().catch(() => { });
    }
  }

  async _inspectRewardsDashboard(page) {
    const url = page.url();
    const lowUrl = url.toLowerCase();
    if (
      lowUrl.includes("login.microsoftonline") ||
      lowUrl.includes("login.live.com") ||
      lowUrl.includes("login.microsoft.com") ||
      lowUrl.includes("/about") ||
      lowUrl.includes("/signin") ||
      lowUrl.includes("msgid=authfailed")
    ) {
      return { loggedIn: false, points: null, reason: "Chuyển hướng về trang đăng nhập/giới thiệu (" + url + ")" };
    }

    const info = await page.evaluate(() => {
      const bodyText = (document.body && document.body.innerText) || "";
      const hasDashboardData =
        bodyText.includes("Available points") ||
        bodyText.includes("Điểm khả dụng") ||
        bodyText.includes("Điểm có sẵn") ||
        bodyText.includes("Today's points") ||
        bodyText.includes("Điểm hôm nay") ||
        bodyText.includes("Sẵn sàng nhận") ||
        bodyText.includes("Ready to claim") ||
        !!document.querySelector("[data-testid='available-points'], .pointsValue, #balanceToolTipDiv");

      let points = null;
      const scripts = document.querySelectorAll("script");
      for (const s of scripts) {
        const txt = s.textContent || "";
        const m = txt.match(/"availablePoints"\s*:\s*(\d+)/);
        if (m) {
          points = parseInt(m[1], 10);
          break;
        }
      }
      if (points === null) {
        const mText = bodyText.match(/(?:Available points|Điểm khả dụng|Điểm có sẵn|Today's points)[^\d]*([\d,.]+)/i);
        if (mText) {
          const parsed = parseInt(mText[1].replace(/[,.]/g, ""), 10);
          if (!isNaN(parsed)) points = parsed;
        }
      }

      const signInBtn = Array.from(document.querySelectorAll("a, button")).find(el => {
        const t = (el.innerText || "").trim().toLowerCase();
        return t === "sign in" || t === "đăng nhập";
      });

      return { hasDashboardData, points, hasSignInBtn: !!signInBtn };
    });

    if (!info.hasDashboardData && info.hasSignInBtn) {
      return { loggedIn: false, points: null, reason: "Trang Rewards vẫn hiện nút Sign in" };
    }

    if (!info.hasDashboardData && info.points === null) {
      return { loggedIn: false, points: null, reason: "Không đọc được dữ liệu tài khoản Rewards tại " + url };
    }

    return { loggedIn: true, points: info.points, reason: "OK" };
  }

  async _dismissStaySignedInPrompt(page) {
    try {
      const lowUrl = page.url().toLowerCase();
      if (!lowUrl.includes("login.live.com") && !lowUrl.includes("login.microsoftonline")) {
        return false;
      }
      const clicked = await page.evaluate(() => {
        const isVisible = (el) => {
          if (!el) return false;
          const style = window.getComputedStyle(el);
          if (!style || style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const credentialInputs = document.querySelectorAll("input[type='password'], input[name='passwd'], input[name='loginfmt'], input[name='otc']");
        for (const inp of credentialInputs) {
          if (isVisible(inp)) return false;
        }
        const bodyText = ((document.body && document.body.innerText) || "").toLowerCase();
        const isKmsi =
          !!document.querySelector("#KmsiCheckboxField, #KmsiDescription") ||
          bodyText.includes("stay signed in") ||
          bodyText.includes("duy trì đăng nhập");
        if (!isKmsi) return false;
        const acceptBtn = document.querySelector("#acceptButton, #idSIButton9");
        if (isVisible(acceptBtn)) {
          acceptBtn.click();
          return true;
        }
        return false;
      });
      if (clicked) {
        await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 12000 }).catch(() => { });
        await new Promise(r => setTimeout(r, 1500));
        return true;
      }
    } catch (e) { }
    return false;
  }

  async _tryRefreshRewardsSession(page) {
    this.addLog(this.msg(
      "🔄 Phiên Rewards bị chuyển hướng, đang thử tự làm mới phiên SSO...",
      "🔄 Rewards session redirected, attempting silent SSO refresh..."
    ), "info");

    try {
      await page.goto("https://www.bing.com/fd/auth/signin?action=interactive&provider=windows_live_id&return_url=https%3A%2F%2Fwww.bing.com%2F", {
        waitUntil: "networkidle2",
        timeout: 20000
      });
    } catch (e) { }
    if (this.shouldStop) return { loggedIn: false, points: null, reason: "Đã dừng" };
    await new Promise(r => setTimeout(r, 1500));
    await this._dismissStaySignedInPrompt(page);
    if (this.shouldStop) return { loggedIn: false, points: null, reason: "Đã dừng" };

    try {
      await page.goto("https://rewards.bing.com/Signin?idru=%2F", {
        waitUntil: "networkidle2",
        timeout: 25000
      });
    } catch (e) { }
    if (this.shouldStop) return { loggedIn: false, points: null, reason: "Đã dừng" };
    await new Promise(r => setTimeout(r, 2000));
    await this._dismissStaySignedInPrompt(page);
    if (this.shouldStop) return { loggedIn: false, points: null, reason: "Đã dừng" };

    const afterSignIn = await this._inspectRewardsDashboard(page);
    if (afterSignIn.loggedIn) {
      return afterSignIn;
    }

    try {
      await page.goto("https://rewards.bing.com/", { waitUntil: "networkidle2", timeout: 25000 });
    } catch (e) { }
    if (this.shouldStop) return { loggedIn: false, points: null, reason: "Đã dừng" };
    await new Promise(r => setTimeout(r, 2500));
    return await this._inspectRewardsDashboard(page);
  }

  async _checkRewardsAuth(page, options) {
    const allowRefresh = !(options && options.allowRefresh === false);
    try {
      await page.goto("https://rewards.bing.com/", { waitUntil: "networkidle2", timeout: 25000 });
    } catch (e) {

    }
    await new Promise(r => setTimeout(r, 2000));

    const firstCheck = await this._inspectRewardsDashboard(page);
    if (firstCheck.loggedIn || !allowRefresh || this.shouldStop) {
      return firstCheck;
    }

    const refreshed = await this._tryRefreshRewardsSession(page);
    if (refreshed && refreshed.loggedIn) {
      this.addLog(this.msg(
        "✅ Đã tự làm mới phiên SSO Microsoft Rewards thành công!",
        "✅ Silently refreshed Microsoft Rewards SSO session!"
      ), "success");
      return Object.assign({}, refreshed, { refreshed: true });
    }

    return {
      loggedIn: false,
      points: null,
      reason: (refreshed && refreshed.reason) || firstCheck.reason,
      refreshAttempted: true
    };
  }

  async _ensureBingSignedIn(page) {
    await page.setUserAgent(DESKTOP_UA);
    await page.setViewport({ width: 1280, height: 800 });
    try {
      await page.goto("https://www.bing.com/?mkt=vi-VN", { waitUntil: "networkidle2", timeout: 20000 });
    } catch (e) { }
    await new Promise(r => setTimeout(r, 1500));

    let bingAuth = await this._readBingAuthState(page);
    if (!bingAuth.signedIn) {

      try {
        await page.goto("https://www.bing.com/fd/auth/signin?action=interactive&provider=windows_live_id&return_url=https%3A%2F%2Fwww.bing.com%2F", {
          waitUntil: "networkidle2",
          timeout: 20000
        });
        await new Promise(r => setTimeout(r, 2000));
        bingAuth = await this._readBingAuthState(page);
      } catch (e) { }
    }
    return bingAuth;
  }

  async _readBingAuthState(page) {
    return await page.evaluate(() => {
      const id_n = document.querySelector("#id_n");
      const id_s = document.querySelector("#id_s");
      const id_l = document.querySelector("#id_l");
      const id_rc = document.querySelector("#id_rc");
      const id_h = document.querySelector("#id_h");
      const id_p = document.querySelector("#id_p");

      const userName = id_n ? id_n.innerText.trim() : "";
      let signInText = "";
      if (id_s && getComputedStyle(id_s).display !== "none") {
        signInText = id_s.innerText.trim();
      } else if (id_l && getComputedStyle(id_l).display !== "none") {
        const txt = id_l.innerText.trim();
        if (/sign in|đăng nhập/i.test(txt)) signInText = txt;
      }

      let bingPoints = null;
      const rcText = id_rc ? id_rc.innerText.trim().replace(/[,.]/g, "") : "";
      if (rcText && /^\d+$/.test(rcText)) {
        bingPoints = parseInt(rcText, 10);
      } else if (id_h) {
        const hText = (id_h.innerText || "").trim();
        if (/sign in|đăng nhập/i.test(hText) && !signInText) {
          signInText = hText;
        }
        const m = hText.match(/\b(\d[\d,.]*)\b/);
        if (m) {
          const parsed = parseInt(m[1].replace(/[,.]/g, ""), 10);
          if (!isNaN(parsed)) bingPoints = parsed;
        }
      }

      const hasCaptcha = !!document.querySelector("#b_captcha, .b_captcha, iframe[src*='captcha']");
      const signedIn = (Boolean(userName) || Boolean(id_p) || bingPoints !== null) && !signInText;
      return { signedIn, userName, bingPoints, signInText, hasCaptcha };
    });
  }

  async startTask(opts) {
    if (this.isRunning || this.isBusy) throw new Error(this.msg("Nhiệm vụ đang chạy!", "Task is already running!"));
    this.isRunning = true;
    this.isBusy = true;
    this.shouldStop = false;
    this.lastRunResult = {
      completed: false,
      stopped: false,
      loggedIn: false,
      authFailureReason: null,
      error: null
    };

    const mode = opts.mode || "both";
    const count = opts.count || 20;
    const minDelay = opts.minDelay || 4;
    const maxDelay = opts.maxDelay || 8;
    const autoClaimCards = opts.autoClaimCards !== false;
    const autoCooldownWait = opts.autoCooldownWait !== false;
    const edgeBrowsingStreak = opts.edgeBrowsingStreak === true;
    if (opts.lang) this.lang = opts.lang;
    const chromePath = opts.chromePath;
    const headless = opts.headless !== false;

    let execPath = chromePath || findChromePath();
    let launchHeadless = headless;
    if (edgeBrowsingStreak) {
      const edgePath = findEdgePath();
      if (edgePath) {
        execPath = edgePath;
      } else {
        this.addLog(this.msg("⚠️ Không tìm thấy Microsoft Edge (msedge.exe), sẽ dùng Chrome mặc định.", "⚠️ Microsoft Edge (msedge.exe) not found, falling back to Chrome."), "warning");
      }
    } else if (headless) {
      const shellPath = findHeadlessShellPath();
      if (shellPath) {
        execPath = shellPath;
        launchHeadless = "shell";
      }
    }
    if (!execPath) {
      this.isRunning = false;
      this.isBusy = false;
      throw new Error(this.msg("Không tìm thấy Chrome/Edge. Hãy cài Chrome hoặc Edge trước.", "Chrome/Edge not found. Please install Chrome or Edge first."));
    }

    const profileDir = path.join(__dirname, "..", "profile");
    if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });

    this.logs = [];
    this.stats = {
      total: 0, completed: 0, successful: 0, failed: 0,
      cardCount: 0, cardsCompleted: 0, currentKeyword: "", currentMode: "",
      pointsBefore: null, pointsAfter: null, pointsEarned: 0
    };

    let browser = null;
    let completedAll = false;
    let authFailureReason = null;
    let runError = null;
    try {
      this.addLog(this.msg(
        "🚀 Khởi động Chrome (" + (headless ? "Ẩn cửa sổ" : "Hiện cửa sổ") + ")...",
        "🚀 Launching browser (" + (headless ? "Headless" : "Visible") + ")..."
      ), "info");

      if (headless && launchHeadless !== "shell" && process.platform === "win32") {
        try {
          browser = await launchOnHiddenDesktop(execPath, profileDir);
        } catch (hdErr) {
          this.addLog(this.msg(
            "⚠️ Không thể khởi chạy trên Hidden Desktop (" + hdErr.message + "), chuyển sang chế độ ẩn mặc định.",
            "⚠️ Hidden Desktop launch failed (" + hdErr.message + "), falling back to default headless mode."
          ), "warning");
          browser = await puppeteer.launch(buildLaunchOptions(execPath, profileDir, launchHeadless));
        }
      } else {
        browser = await puppeteer.launch(buildLaunchOptions(execPath, profileDir, launchHeadless));
      }
      this.activeBrowser = browser;

      this.addLog(this.msg("🔍 Kiểm tra phiên đăng nhập Microsoft Rewards...", "🔍 Checking Microsoft Rewards session..."), "info");
      const checkPage = await browser.newPage();
      await checkPage.setUserAgent(DESKTOP_UA);
      const auth = await this._checkRewardsAuth(checkPage, { allowRefresh: true });

      if (!auth.loggedIn) {
        await checkPage.close().catch(() => { });
        this.loginStatus = "not_logged_in";
        authFailureReason = auth.reason || "rewards_not_logged_in";
        this.addLog(this.msg(
          "❌ Chưa đăng nhập Microsoft Rewards (" + auth.reason + "). Hãy bấm \"Đăng xuất\" rồi \"Đăng nhập\" lại!",
          "❌ Not signed in to Microsoft Rewards (" + auth.reason + "). Click \"Sign out\" and \"Sign in\" again!"
        ), "error");
        return;
      }

      this.stats.pointsBefore = auth.points;
      this.loginStatus = "logged_in";
      this.addLog(this.msg(
        "✅ Đã xác nhận đăng nhập Rewards! Điểm ban đầu: " + (auth.points !== null ? auth.points : "N/A"),
        "✅ Rewards session verified! Starting points: " + (auth.points !== null ? auth.points : "N/A")
      ), "success");

      this.addLog(this.msg("🔍 Kiểm tra phiên đăng nhập trên Bing.com...", "🔍 Checking Bing.com session..."), "info");
      const bingAuth = await this._ensureBingSignedIn(checkPage);
      await checkPage.close().catch(() => { });

      if (!bingAuth.signedIn) {
        this.loginStatus = "not_logged_in";
        authFailureReason = "bing_not_signed_in";
        this.addLog(this.msg(
          "❌ Tài khoản chưa đăng nhập trên Bing.com nên tìm kiếm sẽ KHÔNG được cộng điểm! Hãy bấm \"Đăng xuất\" rồi đăng nhập lại (mở cả bing.com nếu cần).",
          "❌ Not signed in on Bing.com so searches will NOT earn points! Click \"Sign out\" and sign in again."
        ), "error");
        return;
      }
      this.addLog(this.msg(
        "✅ Bing.com đã đăng nhập (" + (bingAuth.userName || "OK") + (bingAuth.bingPoints !== null ? " | " + bingAuth.bingPoints + " điểm" : "") + ")",
        "✅ Bing.com signed in (" + (bingAuth.userName || "OK") + (bingAuth.bingPoints !== null ? " | " + bingAuth.bingPoints + " pts" : "") + ")"
      ), "success");

      const seenCardUrls = new Set();
      if (autoClaimCards && !this.shouldStop) {
        await this._doCards(browser, { isRecheck: false, seenUrls: seenCardUrls });
      }

      if (!this.shouldStop) {
        await this._doSearch(browser, {
          mode: mode,
          count: count,
          minDelay: minDelay,
          maxDelay: maxDelay,
          autoCooldownWait: autoCooldownWait,
          initialBingPoints: bingAuth.bingPoints
        });
      }

      if (autoClaimCards && !this.shouldStop) {
        await this._doCards(browser, { isRecheck: true, seenUrls: seenCardUrls });
      }

      if (edgeBrowsingStreak && !this.shouldStop) {
        await this._doEdgeBrowsingStreak(browser);
      }

      if (!this.shouldStop) {
        const endPage = await browser.newPage();
        await endPage.setUserAgent(DESKTOP_UA);
        const endAuth = await this._checkRewardsAuth(endPage, { allowRefresh: false });
        await endPage.close().catch(() => { });
        this.stats.pointsAfter = endAuth.points;
        if (this.stats.pointsBefore !== null && endAuth.points !== null) {
          this.stats.pointsEarned = endAuth.points - this.stats.pointsBefore;
          this.addLog(this.msg(
            "💰 Tổng điểm Rewards: " + this.stats.pointsBefore + " → " + endAuth.points + " (+" + this.stats.pointsEarned + " điểm)",
            "💰 Total Rewards points: " + this.stats.pointsBefore + " → " + endAuth.points + " (+" + this.stats.pointsEarned + " pts)"
          ), this.stats.pointsEarned > 0 ? "success" : "warning");
        }
      }

      this.addLog(this.msg("🎉 HOÀN TẤT TOÀN BỘ NHIỆM VỤ!", "🎉 ALL TASKS COMPLETED!"), "success");
      if (!this.shouldStop) {
        completedAll = true;
      }

      if (!this.shouldStop) {
        const lines = [];
        lines.push(this.msg(
          "Tìm kiếm: " + this.stats.successful + " thành công / " + this.stats.failed + " lỗi",
          "Searches: " + this.stats.successful + " succeeded / " + this.stats.failed + " failed"
        ));
        if (this.stats.cardCount > 0) {
          lines.push(this.msg(
            "Thẻ nhiệm vụ: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " hoàn thành",
            "Cards: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " completed"
          ));
        }
        if (this.stats.pointsAfter !== null) {
          const earnedText = this.stats.pointsBefore !== null
            ? (this.stats.pointsEarned >= 0 ? "+" : "") + this.stats.pointsEarned
            : "";
          lines.push(this.msg(
            "Điểm Rewards: " + this.stats.pointsAfter + (earnedText ? " (" + earnedText + " điểm)" : ""),
            "Rewards points: " + this.stats.pointsAfter + (earnedText ? " (" + earnedText + " pts)" : "")
          ));
        }
        showPopup(
          this.msg("MS Rewards Auto — Hoàn thành!", "MS Rewards Auto — Completed!"),
          lines.join("\n")
        );
      }

    } catch (err) {
      runError = err && err.message ? err.message : String(err);
      this.addLog((this.lang === "en" ? "❌ Error: " : "❌ Lỗi: ") + runError, "error");
      console.error(err);
    } finally {
      const wasStopped = Boolean(this.shouldStop);
      if (this._stopTimer) {
        clearTimeout(this._stopTimer);
        this._stopTimer = null;
      }
      if (browser) {
        await this._forceKillBrowser(browser);
        this.activeBrowser = null;
      }
      this.lastRunResult = {
        completed: completedAll && !wasStopped && !runError,
        stopped: wasStopped,
        loggedIn: this.loginStatus === "logged_in",
        authFailureReason: authFailureReason,
        error: runError
      };
      this.isRunning = false;
      this.isBusy = false;
      this.shouldStop = false;
    }
  }

  async _clickAnchorAndCaptureTab(browser, sourcePage, href) {
    const existingTargets = new Set(browser.targets());
    const beforeUrl = sourcePage.url();
    await sourcePage.bringToFront().catch(() => { });

    const anchorHandle = await sourcePage.evaluateHandle((targetHref) => {
      return Array.from(document.querySelectorAll("a[href]")).find(a => a.href === targetHref) || null;
    }, href);

    const elem = anchorHandle.asElement();
    if (!elem) {
      await anchorHandle.dispose().catch(() => { });
      return { page: null, clickedDom: false };
    }

    let clickedDom = false;
    let newPage = null;
    let navigatedSameTab = false;
    try {
      const isNowDisabled = await elem.evaluate(el =>
        el.hasAttribute("disabled") ||
        el.hasAttribute("data-disabled") ||
        el.getAttribute("aria-disabled") === "true" ||
        !!el.querySelector(".bg-bgSmoke")
      ).catch(() => false);
      if (isNowDisabled) {
        return { page: null, clickedDom: false, skippedDisabled: true };
      }

      await elem.evaluate(el => el.scrollIntoView({ block: "center", inline: "center" })).catch(() => { });
      await new Promise(r => setTimeout(r, 250));

      const targetPromise = browser.waitForTarget(
        t => t.type() === "page" && !existingTargets.has(t),
        { timeout: 6000 }
      ).catch(() => null);

      const box = await elem.boundingBox().catch(() => null);
      if (box && box.width > 0 && box.height > 0) {
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        await sourcePage.mouse.move(cx, cy, { steps: 3 }).catch(() => { });
        try {
          await elem.click();
          clickedDom = true;
        } catch (clickErr) {
          await sourcePage.mouse.click(cx, cy);
          clickedDom = true;
        }
      } else {
        await elem.evaluate(el => el.click());
        clickedDom = true;
      }

      const newTarget = await targetPromise;
      if (newTarget) {
        newPage = await newTarget.page().catch(() => null);
        if (newPage) {
          await newPage.setUserAgent(DESKTOP_UA).catch(() => { });
          const currentUrl = newPage.url();
          if (!currentUrl || currentUrl === "about:blank") {
            await newPage.waitForNavigation({ waitUntil: "networkidle2", timeout: 15000 }).catch(() => { });
          } else {
            await newPage.waitForFunction(() => document.readyState === "complete", { timeout: 10000 }).catch(() => { });
          }
        }
      } else if (sourcePage.url() !== beforeUrl) {
        navigatedSameTab = true;
        await new Promise(r => setTimeout(r, 1500));
        await sourcePage.goto(beforeUrl, { waitUntil: "networkidle2", timeout: 20000 }).catch(() => { });
      }
    } finally {
      await anchorHandle.dispose().catch(() => { });
    }

    return { page: newPage, clickedDom, navigatedSameTab };
  }

  async _doCards(browser, options) {
    const isRecheck = Boolean(options && options.isRecheck);
    if (!isRecheck) {
      this.addLog(this.msg("🎯 PHẦN 1: Quét Thiết lập hàng ngày (/dashboard) & thẻ Keep Earning (/earn)...", "🎯 PART 1: Scanning Daily Set (/dashboard) & Keep Earning (/earn) cards..."), "info");
    }
    try {
      const page = await browser.newPage();
      await page.setUserAgent(DESKTOP_UA);
      await page.setViewport({ width: 1280, height: 900 });

      const scanUrls = [
        { url: "https://rewards.bing.com/dashboard", isDashboard: true },
        { url: "https://rewards.bing.com/earn", isDashboard: false }
      ];
      const globalSeen = (options && options.seenUrls) || new Set();
      let passFound = 0;
      let passClickedOnPage = false;

      for (let u = 0; u < scanUrls.length; u++) {
        if (this.shouldStop) break;
        const target = scanUrls[u];
        await page.goto(target.url, { waitUntil: "networkidle2", timeout: 30000 }).catch(function () { });
        await new Promise(function (r) { setTimeout(r, 3500); });

        const cardLinks = await page.evaluate(function (isDashboard) {
          var cards = [];
          var seen = new Set();

          function addCard(url, title, isRewardCard, fromDom) {
            if (!url) return;
            url = url.replace(/\\u0026/gi, "&").replace(/\\u003d/gi, "=");
            if (!url.startsWith("http")) url = "https://rewards.bing.com" + url;
            var lowUrl = url.toLowerCase();
            var isNavOnly = !isRewardCard && (
              lowUrl.includes("/redeem") ||
              lowUrl.includes("/about") ||
              lowUrl.includes("/refer") ||
              lowUrl.includes("/faq") ||
              lowUrl.includes("/sitemap")
            );
            if (
              seen.has(url) ||
              isNavOnly ||
              lowUrl.includes("privacy") ||
              lowUrl.includes("terms") ||
              lowUrl.includes("spotlight/imagepuzzle") ||
              lowUrl.includes("form=airwpc") ||
              lowUrl === "https://rewards.bing.com/" ||
              lowUrl === "https://rewards.bing.com/dashboard" ||
              lowUrl === "https://rewards.bing.com/earn" ||
              lowUrl === "https://rewards.microsoft.com/"
            ) {
              return;
            }
            seen.add(url);
            cards.push({
              href: url,
              title: (title || "Thẻ nhiệm vụ").replace(/\s+/g, " ").trim().substring(0, 70),
              fromDom: Boolean(fromDom),
              isQuest: /\/earn\/quest\//i.test(url)
            });
          }

          var earnAnchors = document.querySelectorAll("a[href]");
          for (var a = 0; a < earnAnchors.length; a++) {
            var anchor = earnAnchors[a];
            if (
              anchor.hasAttribute("disabled") ||
              anchor.hasAttribute("data-disabled") ||
              anchor.getAttribute("aria-disabled") === "true" ||
              anchor.querySelector(".bg-bgSmoke")
            ) {
              continue;
            }
            var txt = (anchor.innerText || "").replace(/\s+/g, " ").trim();
            var low = txt.toLowerCase();
            if (low.includes("đã hoàn thành") || low.includes("completed")) {
              continue;
            }
            var href = anchor.href || "";
            var hasPlusPoints = /\+\s*(5|10|15|20|30|50|100)\b/.test(txt);
            var isDailySetOffer = isDashboard &&
              /(DailySet|dsetqu|rnoreward=1|BingQA_QuizLanding_Layout|filters=.*sid:)/i.test(href) &&
              /\b(5|10|15|20|30|50|100)\b/.test(txt);

            if (hasPlusPoints || isDailySetOffer) {
              addCard(href, txt, true, true);
            }
          }

          var scripts = document.querySelectorAll("script");
          for (var s = 0; s < scripts.length; s++) {
            var text = scripts[s].textContent || "";
            if (text.includes("dailySetPromotions") || text.includes("morePromotions")) {
              var blockMatches = text.matchAll(/\{[^{}]*"destinationUrl"\s*:\s*"([^"]+)"[^{}]*"complete"\s*:\s*(true|false)[^{}]*\}/g);
              for (var bm of blockMatches) {
                if (bm[2] === "false") {
                  addCard(bm[1], "Thẻ nhiệm vụ chưa hoàn thành", true, false);
                }
              }
            }
            if (text.includes("offerId") && text.includes("isCompleted")) {
              var unescaped = text.replace(/\\"/g, "\"").replace(/\\u0026/gi, "&").replace(/\\u003d/gi, "=");
              var rscMatches = unescaped.matchAll(/\{[^{}]*"destination"\s*:\s*"((?:https?:\/\/|\/)[^"]+)"[^{}]*"isCompleted"\s*:\s*(true|false)[^{}]*"points"\s*:\s*(\d+)[^{}]*\}/g);
              for (var rm of rscMatches) {
                var fullBlock = rm[0];
                var isLocked = /"isLocked"\s*:\s*true\b/.test(fullBlock);
                var pts = parseInt(rm[3], 10);
                if (rm[2] === "false" && !isLocked && pts > 0) {
                  var titleMatch = fullBlock.match(/"title"\s*:\s*"([^"]+)"/);
                  addCard(rm[1], titleMatch ? titleMatch[1] : "Thẻ nhiệm vụ chưa hoàn thành", true, false);
                }
              }
            }
          }

          return cards.slice(0, 15);
        }, target.isDashboard);

        const freshCards = cardLinks.filter(function (c) {
          if (globalSeen.has(c.href)) return false;
          globalSeen.add(c.href);
          return true;
        });

        if (freshCards.length === 0) continue;

        passFound += freshCards.length;
        this.stats.cardCount += freshCards.length;
        this.addLog(this.msg(
          (isRecheck ? "🔄 Quét bổ sung: phát hiện thêm " : "🎁 Phát hiện ") + freshCards.length + " thẻ chưa hoàn thành tại " + (target.isDashboard ? "/dashboard" : "/earn") + "!",
          (isRecheck ? "🔄 Recheck: found " : "🎁 Found ") + freshCards.length + " uncompleted cards on " + (target.isDashboard ? "/dashboard" : "/earn") + "!"
        ), "success");

        for (var i = 0; i < freshCards.length; i++) {
          if (this.shouldStop) break;
          var card = freshCards[i];
          var cardNo = this.stats.cardsCompleted + 1;
          this.addLog(this.msg("💳 Thẻ [" + cardNo + "/" + this.stats.cardCount + "]: \"", "💳 Card [" + cardNo + "/" + this.stats.cardCount + "]: \"") + card.title + "\"", "info");

          var cardPage = null;
          var handledSameTab = false;
          try {
            if (!card.isQuest && card.fromDom) {
              var clickResult = await this._clickAnchorAndCaptureTab(browser, page, card.href);
              if (clickResult.skippedDisabled) {
                continue;
              }
              if (clickResult.clickedDom) {
                passClickedOnPage = true;
              }
              handledSameTab = Boolean(clickResult.navigatedSameTab);
              cardPage = clickResult.page;
            }

            var solvedMsg = "";
            if (!handledSameTab) {
              if (!cardPage) {
                cardPage = await browser.newPage();
                await cardPage.setUserAgent(DESKTOP_UA);
                await cardPage.goto(card.href, { waitUntil: "networkidle2", timeout: 20000 }).catch(function () { });
              }

              await new Promise(function (r) { setTimeout(r, 2500 + Math.random() * 1000); });
              if (card.isQuest || /\/earn\/quest\//i.test(cardPage.url())) {
                solvedMsg = await this._solveWebQuest(browser, cardPage);
              } else {
                solvedMsg = await this._solveCardInteractions(cardPage);
              }
            }
            this.stats.cardsCompleted++;
            this.addLog(this.msg("✅ Đã xử lý thẻ [" + this.stats.cardsCompleted + "]", "✅ Completed card [" + this.stats.cardsCompleted + "]") + (solvedMsg ? " (" + solvedMsg + ")" : ""), "success");
          } catch (err) {
            this.addLog(this.msg("⚠️ Lỗi thẻ [" + cardNo + "]: ", "⚠️ Card [" + cardNo + "] error: ") + err.message.substring(0, 80), "warning");
          } finally {
            if (cardPage) await cardPage.close().catch(function () { });
          }

          if (i < freshCards.length - 1 && !this.shouldStop) {
            var delay = (Math.random() * 3 + 2) * 1000;
            this.addLog(this.msg("⏳ Nghỉ " + (delay / 1000).toFixed(1) + "s...", "⏳ Waiting " + (delay / 1000).toFixed(1) + "s..."), "debug");
            await new Promise(function (r) { setTimeout(r, delay); });
          }
        }

        if (passClickedOnPage && !this.shouldStop) {
          await page.bringToFront().catch(function () { });
          await new Promise(function (r) { setTimeout(r, 1500); });
          passClickedOnPage = false;
        }
      }

      await page.close().catch(function () { });
      if (!isRecheck) {
        if (passFound === 0) {
          this.addLog(this.msg("✨ Không tìm thấy thẻ chưa làm (có thể đã hoàn thành hết hôm nay).", "✨ No uncompleted cards found (all done for today)."), "success");
        } else {
          this.addLog(this.msg("🎯 Thẻ: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " hoàn thành.", "🎯 Cards: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " completed."), "success");
        }
      } else if (passFound > 0) {
        this.addLog(this.msg("🎯 Quét bổ sung xong: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " thẻ hoàn thành.", "🎯 Recheck done: " + this.stats.cardsCompleted + "/" + this.stats.cardCount + " cards completed."), "success");
      }
    } catch (err) {
      this.addLog(this.msg("⚠️ Lỗi phần thẻ: ", "⚠️ Cards section error: ") + err.message, "warning");
    }
  }

  async _doSearch(browser, opts) {
    var mode = opts.mode;
    var count = opts.count;
    var minDelay = opts.minDelay;
    var maxDelay = opts.maxDelay;
    var autoCooldownWait = opts.autoCooldownWait !== false;
    var lastBingPoints = opts.initialBingPoints !== undefined ? opts.initialBingPoints : null;
    var noGainStreak = { mobile: 0, desktop: 0 };
    var cooldownWarned = false;
    var cooldownWaits = 0;

    var mobileCount = (mode === "both" || mode === "mobile") ? count : 0;
    var desktopCount = (mode === "both" || mode === "desktop") ? count : 0;

    var taskQueue = [];
    if (mobileCount > 0) generateKeywords(mobileCount).forEach(function (kw) { taskQueue.push({ keyword: kw, mode: "mobile" }); });
    if (desktopCount > 0) generateKeywords(desktopCount).forEach(function (kw) { taskQueue.push({ keyword: kw, mode: "desktop" }); });
    if (mode === "both") taskQueue.sort(function () { return Math.random() - 0.5; });

    this.stats.total = taskQueue.length;
    this.addLog(this.msg(
      "🔍 PHẦN 2: Tìm kiếm Bing (" + taskQueue.length + " lượt | " + mode.toUpperCase() + " | Delay " + minDelay + "-" + maxDelay + "s)...",
      "🔍 PART 2: Bing Search (" + taskQueue.length + " searches | " + mode.toUpperCase() + " | Delay " + minDelay + "-" + maxDelay + "s)..."
    ), "success");

    var desktopPage = null;
    var mobilePage = null;

    try {
      for (var i = 0; i < taskQueue.length; i++) {
        if (this.shouldStop) { this.addLog(this.msg("✋ Đã dừng.", "✋ Stopped."), "warning"); break; }

        var item = taskQueue[i];
        this.stats.currentKeyword = item.keyword;
        this.stats.currentMode = item.mode;
        var isMobile = item.mode === "mobile";
        var modeTag = isMobile ? "📱 [MOBILE]" : "💻 [DESKTOP]";

        this.addLog(modeTag + " (" + (i + 1) + "/" + taskQueue.length + ") \"" + item.keyword + "\"", "info");

        try {
          var page;
          if (isMobile) {
            if (!mobilePage || mobilePage.isClosed()) {
              mobilePage = await browser.newPage();
              await mobilePage.setUserAgent(MOBILE_UA, MOBILE_UA_METADATA);
              await mobilePage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
              await mobilePage.setExtraHTTPHeaders({
                "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
              });
            }
            page = mobilePage;
          } else {
            if (!desktopPage || desktopPage.isClosed()) {
              desktopPage = await browser.newPage();
              await desktopPage.setUserAgent(DESKTOP_UA);
              await desktopPage.setViewport({ width: 1280, height: 800 });
              await desktopPage.setExtraHTTPHeaders({
                "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
              });
            }
            page = desktopPage;
          }

          var searchUrl = "https://www.bing.com/search?q=" + encodeURIComponent(item.keyword) + "&form=QBLH&mkt=vi-VN";
          await page.goto(searchUrl, { waitUntil: "networkidle2", timeout: 12000 }).catch(function () { });
          await page.waitForSelector("#b_results", { timeout: 4000 }).catch(function () { });

          await new Promise(function (r) { setTimeout(r, 1000 + Math.random() * 800); });
          await page.evaluate(function () { window.scrollBy(0, Math.random() * 300 + 100); });
          await new Promise(function (r) { setTimeout(r, 800 + Math.random() * 600); });

          var finalUrl = page.url();
          if (!finalUrl.includes("bing.com")) {
            this.stats.failed++;
            this.addLog(this.msg("⚠️ Redirect lạ: ", "⚠️ Unexpected redirect: ") + finalUrl.substring(0, 60), "warning");
          } else {
            var state = await this._readBingAuthState(page);
            if (state.hasCaptcha) {
              this.stats.failed++;
              this.addLog(this.msg("🛑 Bing yêu cầu xác minh Captcha! Dừng để tránh khóa tài khoản.", "🛑 Bing requested Captcha! Stopping to protect your account."), "error");
              break;
            }
            if ((!isMobile && !state.signedIn) || Boolean(state.signInText)) {
              this.stats.failed++;
              this.addLog(this.msg("❌ Bing bị mất trạng thái đăng nhập (không hiện tên/điểm). Dừng tác vụ!", "❌ Lost Bing sign-in state (name/points missing). Stopping task!"), "error");
              break;
            }

            this.stats.successful++;
            var pointMsg = "";
            if (state.bingPoints !== null) {
              if (lastBingPoints !== null && state.bingPoints > lastBingPoints) {
                var gained = state.bingPoints - lastBingPoints;
                pointMsg = this.msg(" (+" + gained + "đ → " + state.bingPoints + ")", " (+" + gained + " pts → " + state.bingPoints + ")");
                noGainStreak[item.mode] = 0;
              } else {
                noGainStreak[item.mode]++;
                pointMsg = this.msg(" (Bing: " + state.bingPoints + "đ)", " (Bing: " + state.bingPoints + " pts)");
              }
              lastBingPoints = state.bingPoints;
            }
            this.addLog("✅ OK - \"" + item.keyword + "\"" + pointMsg, "success");

            if (noGainStreak[item.mode] >= 5) {
              if (cooldownWaits > 0) {
                this.addLog(this.msg("🛑 Sau khi chờ cooldown điểm vẫn không tăng — tài khoản có thể đã đạt giới hạn điểm hôm nay. Dừng sớm!", "🛑 Points still did not increase after cooldown — daily cap likely reached. Stopping early!"), "warning");
                break;
              }
              if (autoCooldownWait && i < taskQueue.length - 1) {
                cooldownWaits++;
                this.addLog(this.msg("⏳ 5 lượt liên tiếp điểm không tăng (gặp Cooldown). Đang chờ 15 phút để chạy tiếp...", "⏳ 5 consecutive searches gained 0 points (Cooldown). Waiting 15 min to resume..."), "warning");
                var waitSeconds = 15 * 60;
                for (var s = waitSeconds; s > 0; s--) {
                  if (this.shouldStop) break;
                  if (s < waitSeconds && s % 180 === 0) {
                    this.addLog(this.msg("⏳ Cooldown: còn " + Math.ceil(s / 60) + " phút...", "⏳ Cooldown: " + Math.ceil(s / 60) + " min remaining..."), "debug");
                  }
                  await new Promise(function (r) { setTimeout(r, 1000); });
                }
                if (this.shouldStop) break;
                noGainStreak.mobile = 0;
                noGainStreak.desktop = 0;
                cooldownWarned = false;
                this.addLog(this.msg("▶️ Hết thời gian chờ cooldown, tiếp tục tìm kiếm...", "▶️ Cooldown wait finished, resuming searches..."), "info");
              } else if (!cooldownWarned) {
                cooldownWarned = true;
                this.addLog(this.msg("⚠️ 5 lượt liên tiếp điểm Bing không tăng — có thể tài khoản đang bị cooldown 15 phút hoặc đã đạt giới hạn điểm tìm kiếm hôm nay.", "⚠️ 5 consecutive searches gained 0 points — 15-min cooldown or daily cap reached."), "warning");
              }
            }
          }
        } catch (err) {
          this.stats.failed++;
          this.addLog("❌ " + err.message.substring(0, 100), "error");
        } finally {
          this.stats.completed++;
        }

        if (i < taskQueue.length - 1 && !this.shouldStop) {
          var delayMs = (Math.floor(Math.random() * (maxDelay - minDelay + 1)) + minDelay) * 1000;
          this.addLog(this.msg("⏳ Chờ " + (delayMs / 1000) + "s...", "⏳ Waiting " + (delayMs / 1000) + "s..."), "debug");
          await new Promise(function (r) { setTimeout(r, delayMs); });
        }
      }
    } finally {
      if (desktopPage) await desktopPage.close().catch(function () { });
      if (mobilePage) await mobilePage.close().catch(function () { });
    }

    this.addLog(this.msg("📊 Kết quả: " + this.stats.successful + " OK / " + this.stats.failed + " lỗi.", "📊 Result: " + this.stats.successful + " OK / " + this.stats.failed + " failed."), "success");
  }

  async _solveCardInteractions(page) {
    try {

      const pollClicked = await page.evaluate(() => {
        const pollSelectors = ["#btoption0", "#btoption1", ".bt_PollRadio", "a[id^='btoption']"];
        for (const sel of pollSelectors) {
          const el = document.querySelector(sel);
          if (el) {
            el.click();
            return true;
          }
        }
        return false;
      });
      if (pollClicked) {
        await new Promise(r => setTimeout(r, 2000));
        return "Đã chọn Poll";
      }

      const startClicked = await page.evaluate(() => {
        const startBtn = document.querySelector("#rqStartQuiz, input[type='button'][value*='Start'], input[type='button'][value*='Bắt đầu'], .rq_button");
        if (startBtn) {
          startBtn.click();
          return true;
        }
        const btns = Array.from(document.querySelectorAll("button, a[role='button']"));
        const viStart = btns.find(el => el.offsetParent !== null && /^(start|start playing|bắt đầu|bắt đầu chơi|bắt đầu bài kiểm tra)$/i.test((el.innerText || "").trim()));
        if (viStart) {
          viStart.click();
          return true;
        }
        return false;
      });
      if (startClicked) {
        await new Promise(r => setTimeout(r, 2000));
      }

      let steps = 0;
      for (let round = 0; round < 30; round++) {
        if (this.shouldStop) break;
        const done = await page.evaluate(() => {
          const doneSelectors = ["#quizCompleteContainer", ".rqCompleted", "#QuizComplete", ".wk_summary"];
          for (const sel of doneSelectors) {
            const el = document.querySelector(sel);
            if (el && el.offsetParent !== null) return true;
          }
          return false;
        });
        if (done && steps > 0) break;

        const action = await page.evaluate(() => {
          function isVisible(el) {
            if (!el) return false;
            if (el.offsetParent === null) return false;
            const st = window.getComputedStyle(el);
            return st && st.visibility !== "hidden" && st.display !== "none" && st.pointerEvents !== "none";
          }

          function isDisabled(el) {
            if (!el) return true;
            if (el.disabled || el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") return true;
            const cls = String(el.className || "").toLowerCase();
            if (cls.includes("incorrect") || cls.includes("wrong") || cls.includes("correctanswer") || cls.includes("rqoptioncorrect") || cls.includes("disabled")) return true;
            return false;
          }

          const qHeader = document.querySelector("#rqHeaderQuestion, .rqQuestion, .wk_Question, .b_quizQuestion, h1, h2");
          const qSig = (qHeader ? (qHeader.innerText || "") : "").replace(/\s+/g, " ").trim().slice(0, 80);

          const nextBtn = document.querySelector(".wk_button, input.wk_button, #nextQuestionbtn, button[id*='next' i]");
          if (isVisible(nextBtn) && !isDisabled(nextBtn)) {
            const nextTxt = ((nextBtn.innerText || nextBtn.value || "") + "").trim();
            if (!nextTxt || /^(next|continue|next question|tiếp|tiếp theo|tiếp tục|câu tiếp theo|get your score|xem điểm)$/i.test(nextTxt)) {
              nextBtn.click();
              return "next";
            }
          }

          const allButtons = Array.from(document.querySelectorAll("button, input[type='button'], input[type='submit'], a[role='button']"));
          const textNext = allButtons.find(el => {
            if (!isVisible(el) || isDisabled(el)) return false;
            const txt = ((el.innerText || el.value || "") + "").trim();
            return /^(next|continue|next question|tiếp|tiếp theo|tiếp tục|câu tiếp theo|get your score|xem điểm)$/i.test(txt);
          });
          if (textNext) {
            textNext.click();
            return "next";
          }

          const correctOpts = Array.from(document.querySelectorAll("[id^='rqAnswerOption'][iscorrectoption='True'], [iscorrectoption='True']"));
          const visibleCorrect = correctOpts.find(el => {
            if (!isVisible(el) || isDisabled(el)) return false;
            const sig = qSig + "|" + ((el.innerText || el.value || el.id || "") + "").trim().slice(0, 60);
            return el.getAttribute("data-ms-clicked-sig") !== sig;
          });
          if (visibleCorrect) {
            const sig = qSig + "|" + ((visibleCorrect.innerText || visibleCorrect.value || visibleCorrect.id || "") + "").trim().slice(0, 60);
            visibleCorrect.setAttribute("data-ms-clicked-sig", sig);
            visibleCorrect.click();
            return "option";
          }

          const optionSelectors = [
            "[id^='rqAnswerOption']",
            ".wk_OptionClickClass",
            ".rqOption",
            "[role='radio']",
            ".b_cards .b_rich a"
          ];
          for (const sel of optionSelectors) {
            const opts = Array.from(document.querySelectorAll(sel));
            const candidate = opts.find(el => {
              if (!isVisible(el) || isDisabled(el)) return false;
              const sig = qSig + "|" + ((el.innerText || el.value || el.id || "") + "").trim().slice(0, 60);
              return el.getAttribute("data-ms-clicked-sig") !== sig;
            });
            if (candidate) {
              const sig = qSig + "|" + ((candidate.innerText || candidate.value || candidate.id || "") + "").trim().slice(0, 60);
              candidate.setAttribute("data-ms-clicked-sig", sig);
              candidate.click();
              return "option";
            }
          }

          return "";
        });

        if (!action) break;
        steps++;
        await new Promise(r => setTimeout(r, 1400 + Math.random() * 700));
      }

      if (steps > 0) return "Đã trả lời Quiz (" + steps + " bước)";
    } catch (e) {

    }
    return "";
  }

  async _solveWebQuest(browser, questPage) {
    let completedSteps = 0;
    const clickedUrls = new Set();

    try {
      for (let round = 0; round < 5; round++) {
        if (this.shouldStop) break;
        await new Promise(r => setTimeout(r, 1500));

        const subTask = await questPage.evaluate((alreadyClicked) => {
          const anchors = Array.from(document.querySelectorAll("a[href]"));
          for (let i = 0; i < anchors.length; i++) {
            const a = anchors[i];
            const href = a.href || "";
            if (
              alreadyClicked.includes(href) ||
              a.disabled ||
              a.hasAttribute("disabled") ||
              a.hasAttribute("data-disabled") ||
              a.getAttribute("aria-disabled") === "true"
            ) {
              continue;
            }
            if (
              (href.includes("bing.com/search") || href.includes("PUBL=RewardsDO")) &&
              !href.includes("rwgbopen=1") &&
              !href.includes("account/general")
            ) {
              return { href: href, text: (a.innerText || "").trim() };
            }
          }
          return null;
        }, Array.from(clickedUrls));

        if (!subTask) break;
        clickedUrls.add(subTask.href);

        const clickRes = await this._clickAnchorAndCaptureTab(browser, questPage, subTask.href);
        let subPage = clickRes.page;
        if (!subPage && !clickRes.navigatedSameTab) {
          subPage = await browser.newPage();
          await subPage.setUserAgent(DESKTOP_UA);
          await subPage.goto(subTask.href, { waitUntil: "networkidle2", timeout: 20000 }).catch(() => { });
        }

        await new Promise(r => setTimeout(r, 2500 + Math.random() * 1000));
        if (subPage) await subPage.close().catch(() => { });
        completedSteps++;
        this.addLog("   ↳ Quest task [" + completedSteps + "]: \"" + (subTask.text || "Task") + "\"", "info");

        await questPage.reload({ waitUntil: "networkidle2", timeout: 20000 }).catch(() => { });
      }
    } catch (e) {

    }

    return completedSteps > 0 ? "Quest: " + completedSteps + " bước" : "Quest đã mở";
  }

  async _doEdgeBrowsingStreak(browser) {
    this.addLog(this.msg("🌐 PHẦN 3: Giữ Edge duyệt web 35 phút (đảm bảo đủ 30/30 phút Edge Browsing Streak)...", "🌐 PART 3: Keeping Edge browsing for 35 min (to ensure full 30/30 Edge Browsing Streak)..."), "info");
    const browseUrls = [
      "https://www.bing.com/",
      "https://www.msn.com/",
      "https://rewards.bing.com/dashboard",
      "https://rewards.bing.com/earn"
    ];
    let page = null;
    try {
      page = await browser.newPage();
      await page.setUserAgent(DESKTOP_UA);
      await page.setViewport({ width: 1280, height: 800 });

      const totalSeconds = 35 * 60;
      for (let elapsed = 0; elapsed < totalSeconds; elapsed++) {
        if (this.shouldStop) break;
        if (elapsed % 60 === 0) {
          const targetUrl = browseUrls[(elapsed / 60) % browseUrls.length];
          await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => { });
          await page.mouse.move(200 + Math.random() * 600, 200 + Math.random() * 400).catch(() => { });
          await page.evaluate(() => window.scrollBy(0, 200 + Math.random() * 300)).catch(() => { });
        } else if (elapsed % 30 === 0) {
          await page.mouse.move(200 + Math.random() * 600, 200 + Math.random() * 400).catch(() => { });
          await page.evaluate(() => window.scrollBy(0, (Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 180))).catch(() => { });
        }
        if (elapsed > 0 && elapsed % 300 === 0) {
          const remainMin = Math.ceil((totalSeconds - elapsed) / 60);
          this.addLog(this.msg("⏳ Edge Browsing Streak: còn " + remainMin + " phút...", "⏳ Edge Browsing Streak: " + remainMin + " min remaining..."), "debug");
        }
        await new Promise(r => setTimeout(r, 1000));
      }
      if (!this.shouldStop) {
        this.addLog(this.msg("✅ Đã hoàn thành 35 phút duyệt web trên Edge!", "✅ Completed 35-minute Edge browsing streak!"), "success");
      }
    } catch (e) {
      this.addLog(this.msg("⚠️ Lỗi Edge Browsing Streak: ", "⚠️ Edge Browsing Streak error: ") + e.message.substring(0, 80), "warning");
    } finally {
      if (page) await page.close().catch(() => { });
    }
  }
}

const taskManager = new TaskManager();

module.exports = {
  taskManager,
  findChromePath,
  findEdgePath,
  generateKeywords
};
