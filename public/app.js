document.addEventListener("DOMContentLoaded", function() {
  var configForm = document.getElementById("configForm");
  var searchCountInput = document.getElementById("searchCount");
  var minDelayInput = document.getElementById("minDelay");
  var maxDelayInput = document.getElementById("maxDelay");
  var btnStart = document.getElementById("btnStart");
  var btnStop = document.getElementById("btnStop");
  var btnClearLog = document.getElementById("btnClearLog");
  var btnLogin = document.getElementById("btnLogin");
  var btnLogout = document.getElementById("btnLogout");

  var statusBadge = document.getElementById("statusBadge");
  var statusText = document.getElementById("statusText");
  var progressLabel = document.getElementById("progressLabel");
  var progressPercent = document.getElementById("progressPercent");
  var progressBarFill = document.getElementById("progressBarFill");
  var statSuccess = document.getElementById("statSuccess");
  var statFail = document.getElementById("statFail");
  var statRemaining = document.getElementById("statRemaining");
  var logBox = document.getElementById("logBox");
  var loginLabel = document.getElementById("loginLabel");
  var loginSub = document.getElementById("loginSub");
  var loginIcon = document.getElementById("loginIcon");
  var chromeIcon = document.getElementById("chromeIcon");
  var chromePathEl = document.getElementById("chromePath");

  var btnLang = document.getElementById("btnLang");
  var langCodeEl = document.getElementById("langCode");
  var btnUpdate = document.getElementById("btnUpdate");
  var btnUpdateText = btnUpdate ? btnUpdate.querySelector("span[data-i18n]") : null;
  var btnLoginText = btnLogin ? btnLogin.querySelector("span[data-i18n]") : null;

  var SKETCH_ICONS = {
    check: '<svg class="sketch-icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>',
    lock: '<svg class="sketch-icon" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0"/></svg>',
    cross: '<svg class="sketch-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6"/><path d="M15 9l-6 6"/></svg>',
    warn: '<svg class="sketch-icon" viewBox="0 0 24 24"><path d="M12 3L2.5 20h19z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.8"/></svg>',
    search: '<svg class="sketch-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/></svg>',
    play: '<svg class="sketch-icon" viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20"/></svg>',
    clock: '<svg class="sketch-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    gift: '<svg class="sketch-icon" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M3 12h18"/><path d="M12 8v13"/></svg>',
    desktop: '<svg class="sketch-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/></svg>',
    mobile: '<svg class="sketch-icon" viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/></svg>',
    globe: '<svg class="sketch-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3.5 9.5h17"/><path d="M3.5 14.5h17"/><path d="M12 3a13 13 0 0 1 0 18"/></svg>',
    sparkle: '<svg class="sketch-icon" viewBox="0 0 24 24"><path d="M12 3l1.9 5.3L19.5 10l-5.6 1.8L12 17l-1.9-5.2L4.5 10l5.6-1.7z"/></svg>',
    chart: '<svg class="sketch-icon" viewBox="0 0 24 24"><path d="M4 20h16"/><rect x="6" y="12" width="3" height="6" rx="1"/><rect x="11" y="8" width="3" height="10" rx="1"/><rect x="16" y="5" width="3" height="13" rx="1"/></svg>'
  };

  var LOG_EMOJI_MAP = [
    ["✅", "check"], ["❌", "cross"], ["🛑", "cross"], ["✋", "warn"],
    ["⚠️", "warn"], ["⚠", "warn"], ["🔍", "search"], ["🚀", "play"],
    ["▶️", "play"], ["▶", "play"], ["⏳", "clock"], ["🎁", "gift"],
    ["💳", "gift"], ["🎯", "sparkle"], ["✨", "sparkle"], ["🎉", "sparkle"],
    ["🆕", "sparkle"], ["💻", "desktop"], ["📱", "mobile"], ["🌐", "globe"],
    ["🔑", "lock"], ["📊", "chart"], ["💰", "chart"], ["⬇️", "sparkle"],
    ["⬇", "sparkle"], ["👆", "warn"], ["🚪", "lock"], ["↳", "play"]
  ];

  function renderLogLine(div, timestamp, msg) {
    var text = String(msg || "").trimStart();
    var matchedIcon = null;
    for (var i = 0; i < LOG_EMOJI_MAP.length; i++) {
      var prefix = LOG_EMOJI_MAP[i][0];
      if (text.indexOf(prefix) === 0) {
        matchedIcon = SKETCH_ICONS[LOG_EMOJI_MAP[i][1]];
        text = text.slice(prefix.length).trimStart();
        break;
      }
    }
    div.appendChild(document.createTextNode("[" + timestamp + "] "));
    if (matchedIcon) {
      var span = document.createElement("span");
      span.innerHTML = matchedIcon + " ";
      div.appendChild(span);
    }
    div.appendChild(document.createTextNode(text));
  }

  var pollInterval = null;
  var lastLogSignature = "";
  var currentLang = localStorage.getItem("ms_rewards_lang") || "vi";
  var isLoggedInState = false;
  var lastChromeState = { found: null, detected: "" };
  var lastProgressState = { completed: 0, total: 0, isRunning: false };
  var hasPendingUpdate = false;

  var I18N = {
    vi: {
      statusReady: "Sẵn sàng",
      statusRunning: "Đang chạy...",
      statusStopped: "Đã dừng",
      btnShutdown: "Tắt Tool",
      btnUpdate: "Cập nhật",
      btnUpdateAvailable: "Có bản mới!",
      btnUpdating: "Đang cập nhật...",
      configTitle: "Cấu hình",
      btnLogin: "Đăng nhập Microsoft",
      btnLoginOpening: "Đang mở cửa sổ...",
      btnLoginWaiting: "Chờ đăng nhập xong...",
      btnLogout: "Đăng xuất",
      loggedInTitle: "Đã đăng nhập Microsoft",
      loggedInSub: "Phiên đăng nhập được lưu. Sẵn sàng chạy tự động!",
      loggedOutTitle: "Chưa đăng nhập",
      loggedOutSub: "Bấm nút bên dưới để đăng nhập tài khoản Microsoft",
      searchModeLabel: "Chế độ tìm kiếm",
      modeMobile: "Chỉ Mobile",
      modeDesktop: "Chỉ Desktop",
      modeBoth: "Cả hai",
      optCards: "Tự động làm thẻ Keep Earning / Daily Cards",
      optHeadless: "Ẩn cửa sổ Chrome (chạy nền, không hiện browser)",
      optCooldown: "Tự động chờ 15 phút khi gặp giới hạn Cooldown",
      optEdgeStreak: "Giữ Edge duyệt web 30 phút (Edge Browsing Streak)",
      optAutoStart: "Tự động chạy ngầm khi mở máy Windows (1 lần/ngày, tự tắt sau khi xong)",
      lblCount: "Số lượt / chế độ",
      lblMinDelay: "Delay tối thiểu (s)",
      lblMaxDelay: "Delay tối đa (s)",
      chromeSearching: "Đang tìm Chrome...",
      chromeFoundPrefix: "Chrome tìm thấy: ...",
      chromeNotFound: "Không tìm thấy Chrome/Edge! Hãy cài Chrome hoặc Edge.",
      chromeCheckError: "Không thể kiểm tra Chrome",
      btnStart: "Bắt đầu tự động",
      btnStop: "Dừng nhiệm vụ",
      monitorTitle: "Tiến trình & Nhật ký",
      progressPrefix: "Tiến độ: ",
      statSuccess: "Thành công",
      statFail: "Thất bại",
      statRemaining: "Còn lại",
      btnClear: "Xóa log",
      logInit: "Sẵn sàng. Hãy đăng nhập Microsoft rồi bấm \"Bắt đầu\".",
      logCleared: "Đã xóa nhật ký.",
      confirmLogout: "Xóa phiên đăng nhập? Bạn sẽ cần đăng nhập lại.",
      confirmShutdown: "Bạn có chắc chắn muốn TẮT HOÀN TOÀN ứng dụng và tất cả tiến trình liên quan?"
    },
    en: {
      statusReady: "Ready",
      statusRunning: "Running...",
      statusStopped: "Stopped",
      btnShutdown: "Stop Tool",
      btnUpdate: "Update",
      btnUpdateAvailable: "Update ready!",
      btnUpdating: "Updating...",
      configTitle: "Settings",
      btnLogin: "Sign in to Microsoft",
      btnLoginOpening: "Opening window...",
      btnLoginWaiting: "Waiting for sign-in...",
      btnLogout: "Sign out",
      loggedInTitle: "Signed in to Microsoft",
      loggedInSub: "Session saved. Ready to run automatically!",
      loggedOutTitle: "Not signed in",
      loggedOutSub: "Click below to sign in to your Microsoft account",
      searchModeLabel: "Search Mode",
      modeMobile: "Mobile Only",
      modeDesktop: "Desktop Only",
      modeBoth: "Both",
      optCards: "Auto-complete Keep Earning / Daily Cards",
      optHeadless: "Hide Chrome window (background mode)",
      optCooldown: "Auto-wait 15 min on Cooldown limit",
      optEdgeStreak: "Keep Edge browsing for 30 min (Edge Browsing Streak)",
      optAutoStart: "Auto-run in background on Windows startup (once/day, auto-exit when done)",
      lblCount: "Searches / mode",
      lblMinDelay: "Min delay (s)",
      lblMaxDelay: "Max delay (s)",
      chromeSearching: "Finding Chrome...",
      chromeFoundPrefix: "Browser found: ...",
      chromeNotFound: "Chrome/Edge not found! Please install Chrome or Edge.",
      chromeCheckError: "Could not detect browser",
      btnStart: "Start Auto",
      btnStop: "Stop Task",
      monitorTitle: "Progress & Logs",
      progressPrefix: "Progress: ",
      statSuccess: "Success",
      statFail: "Failed",
      statRemaining: "Remaining",
      btnClear: "Clear",
      logInit: "Ready. Sign in to Microsoft and click \"Start Auto\".",
      logCleared: "Logs cleared.",
      confirmLogout: "Clear saved login session? You will need to sign in again.",
      confirmShutdown: "Are you sure you want to SHUT DOWN the app and all related processes?"
    }
  };

  function t(key) {
    return (I18N[currentLang] && I18N[currentLang][key]) || I18N.vi[key] || key;
  }

  function applyLanguage() {
    document.documentElement.lang = currentLang;
    if (langCodeEl) langCodeEl.textContent = currentLang === "vi" ? "VI" : "EN";
    document.querySelectorAll("[data-i18n]").forEach(function(el) {
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    setLoggedIn(isLoggedInState);
    if (lastChromeState.found === true) {
      var shortPath = lastChromeState.detected.split("\\").slice(-3).join("\\");
      chromePathEl.textContent = t("chromeFoundPrefix") + shortPath;
    } else if (lastChromeState.found === false) {
      chromePathEl.textContent = t("chromeNotFound");
    }
    progressLabel.textContent = t("progressPrefix") + lastProgressState.completed + " / " + lastProgressState.total;
    statusText.textContent = lastProgressState.isRunning ? t("statusRunning") : t("statusReady");
    if (btnUpdateText && !btnUpdate.disabled) {
      btnUpdateText.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
    }
  }

  if (btnLang) {
    btnLang.addEventListener("click", function() {
      currentLang = currentLang === "vi" ? "en" : "vi";
      localStorage.setItem("ms_rewards_lang", currentLang);
      applyLanguage();
      fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: currentLang })
      }).catch(function() {});
    });
  }

  applyLanguage();
  loadConfig();
  loadAutoStartStatus();
  checkChromeAvailable();
  checkLoginStatus();
  startPollingStatus();
  checkAppUpdate(false);

  async function checkAppUpdate(manual) {
    try {
      var res = await fetch("/api/update/check");
      var data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || ("HTTP " + res.status));
      }
      if (data.hasUpdate) {
        hasPendingUpdate = true;
        if (btnUpdate) {
          btnUpdate.classList.add("has-update");
          if (btnUpdateText) btnUpdateText.textContent = t("btnUpdateAvailable");
        }
        appendLog(
          currentLang === "en"
            ? "🆕 New update available on GitHub" + (data.message ? " (" + data.message + ")" : "") + "! Click \"Update ready!\" to install."
            : "🆕 Đã có bản cập nhật mới trên GitHub" + (data.message ? " (" + data.message + ")" : "") + "! Bấm \"Có bản mới!\" để tự động cập nhật.",
          "success"
        );
      } else if (manual) {
        appendLog(
          currentLang === "en" ? "✅ You are already on the latest version." : "✅ Bạn đang dùng phiên bản mới nhất.",
          "info"
        );
      }
      return data;
    } catch (err) {
      if (manual) {
        appendLog((currentLang === "en" ? "⚠️ Update check failed: " : "⚠️ Không kiểm tra được cập nhật: ") + err.message, "warning");
      }
      return null;
    }
  }

  if (btnUpdate) {
    btnUpdate.addEventListener("click", async function() {
      btnUpdate.disabled = true;
      if (btnUpdateText) btnUpdateText.textContent = t("btnUpdating");
      try {
        if (!hasPendingUpdate) {
          var check = await checkAppUpdate(true);
          if (!check || !check.hasUpdate) {
            btnUpdate.disabled = false;
            if (btnUpdateText) btnUpdateText.textContent = t("btnUpdate");
            return;
          }
        }
        appendLog(currentLang === "en" ? "⬇️ Downloading & installing update from GitHub..." : "⬇️ Đang tải và cài đặt bản cập nhật từ GitHub...", "info");
        var res = await fetch("/api/update/apply", { method: "POST" });
        var data = await res.json();
        if (!res.ok) {
          appendLog("❌ " + (data.error || "Update failed"), "error");
          btnUpdate.disabled = false;
          if (btnUpdateText) btnUpdateText.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
          return;
        }
        appendLog(currentLang === "en" ? "✅ Update installed! Restarting server..." : "✅ Đã cập nhật xong! Đang khởi động lại server...", "success");
        setTimeout(function() {
          location.reload();
        }, 3000);
      } catch (err) {
        appendLog("❌ " + err.message, "error");
        btnUpdate.disabled = false;
        if (btnUpdateText) btnUpdateText.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
      }
    });
  }

  function loadConfig() {
    fetch("/api/config")
      .then(function(res) { return res.json(); })
      .then(function(cfg) {
        if (cfg.count) searchCountInput.value = cfg.count;
        if (cfg.minDelay) minDelayInput.value = cfg.minDelay;
        if (cfg.maxDelay) maxDelayInput.value = cfg.maxDelay;
        if (cfg.mode) {
          var safeMode = window.CSS && CSS.escape ? CSS.escape(String(cfg.mode)) : String(cfg.mode).replace(/[^a-zA-Z0-9_-]/g, "");
          var radio = document.querySelector("input[name=mode][value=\"" + safeMode + "\"]");
          if (radio) radio.checked = true;
        }
        if (cfg.lang && (cfg.lang === "vi" || cfg.lang === "en") && !localStorage.getItem("ms_rewards_lang")) {
          currentLang = cfg.lang;
          applyLanguage();
        }
        if (typeof cfg.autoClaimCards === "boolean") {
          var cb = document.getElementById("autoClaimCardsInput");
          if (cb) cb.checked = cfg.autoClaimCards;
        }
        if (typeof cfg.headless === "boolean") {
          var hl = document.getElementById("headlessInput");
          if (hl) hl.checked = cfg.headless;
        }
        if (typeof cfg.autoCooldownWait === "boolean") {
          var cw = document.getElementById("autoCooldownWaitInput");
          if (cw) cw.checked = cfg.autoCooldownWait;
        }
        if (typeof cfg.edgeBrowsingStreak === "boolean") {
          var eb = document.getElementById("edgeBrowsingStreakInput");
          if (eb) eb.checked = cfg.edgeBrowsingStreak;
        }
        if (typeof cfg.autoStartOnBoot === "boolean") {
          var asb = document.getElementById("autoStartOnBootInput");
          if (asb) asb.checked = cfg.autoStartOnBoot;
        }
      })
      .catch(function() {});
  }

  function loadAutoStartStatus() {
    var autoStartGroup = document.getElementById("autoStartGroup");
    var autoStartInput = document.getElementById("autoStartOnBootInput");
    if (!autoStartInput) return;

    fetch("/api/autostart")
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (data && data.supported === false) {
          if (autoStartGroup) autoStartGroup.style.display = "none";
          return;
        }
        autoStartInput.checked = Boolean(data && data.enabled);
      })
      .catch(function() {});
  }

  var autoStartOnBootInput = document.getElementById("autoStartOnBootInput");
  if (autoStartOnBootInput) {
    autoStartOnBootInput.addEventListener("change", async function() {
      var desired = autoStartOnBootInput.checked;
      autoStartOnBootInput.disabled = true;
      try {
        var res = await fetch("/api/autostart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: desired })
        });
        var data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error((data && data.error) || ("HTTP " + res.status));
        }
        autoStartOnBootInput.checked = Boolean(data.enabled);
        appendLog((data.enabled ? "✅ " : "ℹ️ ") + (data.message || ""), data.enabled ? "success" : "info");
      } catch (err) {
        autoStartOnBootInput.checked = !desired;
        appendLog(
          (currentLang === "en" ? "❌ Failed to update Windows startup setting: " : "❌ Không thể cập nhật tự động chạy khi mở máy: ") + err.message,
          "error"
        );
      } finally {
        autoStartOnBootInput.disabled = false;
      }
    });
  }

  function checkChromeAvailable() {
    fetch("/api/chrome-path")
      .then(function(res) { return res.json(); })
      .then(function(data) {
        lastChromeState = { found: !!data.found, detected: data.detected || "" };
        if (data.found) {
          chromeIcon.innerHTML = SKETCH_ICONS.check;
          chromeIcon.style.color = "#4ade80";
          var shortPath = data.detected.split("\\").slice(-3).join("\\");
          chromePathEl.textContent = t("chromeFoundPrefix") + shortPath;
          chromePathEl.style.color = "#4ade80";
        } else {
          chromeIcon.innerHTML = SKETCH_ICONS.cross;
          chromeIcon.style.color = "#f87171";
          chromePathEl.textContent = t("chromeNotFound");
          chromePathEl.style.color = "#f87171";
        }
      })
      .catch(function() {
        chromeIcon.innerHTML = SKETCH_ICONS.warn;
        chromeIcon.style.color = "#fbbf24";
        chromePathEl.textContent = t("chromeCheckError");
      });
  }

  function checkLoginStatus() {
    fetch("/api/login-status")
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (data.loginStatus === "logged_in") {
          setLoggedIn(true);
        } else if (data.loginStatus === "not_logged_in") {
          setLoggedIn(false);
        } else if (data.hasProfile) {
          setLoggedIn(true);
        } else {
          setLoggedIn(false);
        }
      })
      .catch(function() { setLoggedIn(false); });
  }

  function setLoggedIn(yes) {
    isLoggedInState = !!yes;
    if (yes) {
      loginIcon.innerHTML = SKETCH_ICONS.check;
      loginIcon.style.color = "#4ade80";
      loginLabel.textContent = t("loggedInTitle");
      loginSub.textContent = t("loggedInSub");
      loginLabel.style.color = "#4ade80";
      btnLogin.style.display = "none";
      btnLogout.style.display = "inline-flex";
    } else {
      loginIcon.innerHTML = SKETCH_ICONS.lock;
      loginIcon.style.color = "";
      loginLabel.textContent = t("loggedOutTitle");
      loginSub.textContent = t("loggedOutSub");
      loginLabel.style.color = "";
      btnLogin.style.display = "inline-flex";
      btnLogout.style.display = "none";
    }
  }

  btnLogin.addEventListener("click", function() {
    btnLogin.disabled = true;
    if (btnLoginText) btnLoginText.textContent = t("btnLoginOpening");
    appendLog(currentLang === "en" ? "🔑 Opening Microsoft sign-in window..." : "🔑 Đang mở cửa sổ đăng nhập Microsoft...", "info");

    fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: currentLang })
    })
      .then(function(res) {
        return res.json().then(function(data) {
          if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
          return data;
        });
      })
      .then(function(data) {
        appendLog("🌐 " + data.message, "info");
        appendLog(currentLang === "en" ? "👆 Sign in inside the newly opened browser window, then close it." : "👆 Hãy đăng nhập trong cửa sổ Chrome mới mở, sau đó đóng cửa sổ lại.", "warning");
        if (btnLoginText) btnLoginText.textContent = t("btnLoginWaiting");

        var loginPoll = setInterval(function() {
          fetch("/api/login-status")
            .then(function(r) { return r.json(); })
            .then(function(d) {
              if (d.loginStatus === "logging_in") {
                return;
              }
              if (d.loginStatus === "logged_in") {
                clearInterval(loginPoll);
                setLoggedIn(true);
                appendLog(currentLang === "en" ? "✅ Login session verified & saved!" : "✅ Đã xác nhận & lưu phiên đăng nhập thành công!", "success");
                btnLogin.disabled = false;
                if (btnLoginText) btnLoginText.textContent = t("btnLogin");
              } else if (d.loginStatus === "not_logged_in") {
                clearInterval(loginPoll);
                setLoggedIn(false);
                appendLog(currentLang === "en" ? "❌ Sign-in incomplete or invalid. Please try again." : "❌ Đăng nhập chưa hoàn tất hoặc chưa hợp lệ. Hãy thử lại.", "error");
                btnLogin.disabled = false;
                if (btnLoginText) btnLoginText.textContent = t("btnLogin");
              }
            })
            .catch(function() {});
        }, 2500);

        setTimeout(function() {
          clearInterval(loginPoll);
          btnLogin.disabled = false;
          if (btnLoginText) btnLoginText.textContent = t("btnLogin");
          checkLoginStatus();
        }, 300000);
      })
      .catch(function(err) {
        appendLog("❌ Lỗi: " + err.message, "error");
        btnLogin.disabled = false;
        if (btnLoginText) btnLoginText.textContent = t("btnLogin");
      });
  });

  btnLogout.addEventListener("click", function() {
    if (!confirm(t("confirmLogout"))) return;
    fetch("/api/logout", { method: "POST" })
      .then(function(res) {
        return res.json().then(function(data) {
          if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
          return data;
        });
      })
      .then(function(data) {
        setLoggedIn(false);
        appendLog("🚪 " + data.message, "warning");
      })
      .catch(function(err) {
        appendLog("❌ " + err.message, "error");
      });
  });

  btnClearLog.addEventListener("click", function() {
    logBox.innerHTML = "<div class=\"log-line system\">" + t("logCleared") + "</div>";
  });

  configForm.addEventListener("submit", async function(e) {
    e.preventDefault();

    var selectedMode = document.querySelector("input[name=mode]:checked").value;
    var count = parseInt(searchCountInput.value, 10) || 20;
    var minDelay = parseInt(minDelayInput.value, 10) || 4;
    var maxDelay = parseInt(maxDelayInput.value, 10) || 8;
    if (minDelay > maxDelay) {
      appendLog(currentLang === "en" ? "⚠️ Min delay cannot be greater than max delay." : "⚠️ Delay tối thiểu không được lớn hơn delay tối đa.", "error");
      return;
    }
    var autoClaimCards = document.getElementById("autoClaimCardsInput").checked;
    var headless = document.getElementById("headlessInput").checked;
    var autoCooldownWait = document.getElementById("autoCooldownWaitInput") ? document.getElementById("autoCooldownWaitInput").checked : true;
    var edgeBrowsingStreak = document.getElementById("edgeBrowsingStreakInput") ? document.getElementById("edgeBrowsingStreakInput").checked : false;

    try {
      var res = await fetch("/api/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: selectedMode, count: count, minDelay: minDelay, maxDelay: maxDelay, autoClaimCards: autoClaimCards, headless: headless, autoCooldownWait: autoCooldownWait, edgeBrowsingStreak: edgeBrowsingStreak, lang: currentLang })
      });
      var data = await res.json();
      if (res.ok) {
        appendLog("🚀 " + data.message, "success");
      } else {
        appendLog("⚠️ " + (data.error || "Lỗi gửi yêu cầu"), "error");
      }
    } catch (err) {
      appendLog("❌ Lỗi kết nối Server: " + err.message, "error");
    }
  });

  btnStop.addEventListener("click", async function() {
    try {
      var res = await fetch("/api/stop", { method: "POST" });
      var data = await res.json();
      appendLog("🛑 " + data.message, "warning");
    } catch (err) {
      appendLog("❌ Lỗi: " + err.message, "error");
    }
  });

  var btnShutdown = document.getElementById("btnShutdown");
  if (btnShutdown) {
    btnShutdown.addEventListener("click", async function() {
      if (!confirm(t("confirmShutdown"))) {
        return;
      }
      try {
        appendLog("🛑 Đang tắt toàn bộ tiến trình server và Chrome...", "warning");
        await fetch("/api/shutdown", { method: "POST" });
        if (pollInterval) clearInterval(pollInterval);
        statusBadge.className = "status-badge";
        statusText.textContent = "Đã tắt";
        appendLog("✅ Đã tắt tool thành công. Bạn có thể đóng tab này lại.", "success");
        setTimeout(function() {
          document.body.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100vh;flex-direction:column;font-family:sans-serif;background:#0f172a;color:#f8fafc;"><h2>✅ Tool đã tắt hoàn toàn!</h2><p style="color:#94a3b8;">Bạn có thể đóng tab trình duyệt này.</p></div>';
        }, 1200);
      } catch (err) {
        appendLog("Tool đã ngừng hoạt động.", "info");
      }
    });
  }

  function appendLog(msg, type) {
    type = type || "info";
    var time = new Date().toLocaleTimeString(currentLang === "en" ? "en-US" : "vi-VN", { hour12: false });
    var div = document.createElement("div");
    div.className = "log-line " + type;
    renderLogLine(div, time, msg);
    logBox.appendChild(div);
    logBox.scrollTop = logBox.scrollHeight;
  }

  function startPollingStatus() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(fetchStatus, 1500);
    fetchStatus();
  }

  async function fetchStatus() {
    try {
      var res = await fetch("/api/status");
      if (!res.ok) return;
      var data = await res.json();
      updateUI(data);
    } catch (err) {  }
  }

  function updateUI(data) {
    var isRunning = data.isRunning;
    var stats = data.stats || {};
    var logs = data.logs || [];

    if (isRunning) {
      statusBadge.className = "status-badge running";
      statusText.textContent = t("statusRunning");
      btnStart.classList.add("hidden");
      btnStop.classList.remove("hidden");
    } else {
      statusBadge.className = "status-badge";
      statusText.textContent = t("statusReady");
      btnStart.classList.remove("hidden");
      btnStop.classList.add("hidden");

      if (data.loginStatus === "logged_in") setLoggedIn(true);
      else if (data.loginStatus === "not_logged_in") setLoggedIn(false);

    }

    var total = stats.total || 0;
    var completed = stats.completed || 0;
    lastProgressState = { completed: completed, total: total, isRunning: isRunning };
    var percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    progressLabel.textContent = t("progressPrefix") + completed + " / " + total;
    progressPercent.textContent = percent + "%";
    progressBarFill.style.width = percent + "%";
    statSuccess.textContent = stats.successful || 0;
    statFail.textContent = stats.failed || 0;
    statRemaining.textContent = Math.max(0, total - completed);

    if (logs.length > 0) {
      var lastItem = logs[logs.length - 1];
      var sig = logs.length + "|" + lastItem.timestamp + "|" + lastItem.message;
      if (sig !== lastLogSignature) {
        lastLogSignature = sig;
        logBox.innerHTML = "";
        logs.forEach(function(item) {
          var div = document.createElement("div");
          div.className = "log-line " + item.type;
          renderLogLine(div, item.timestamp, item.message);
          logBox.appendChild(div);
        });
        logBox.scrollTop = logBox.scrollHeight;
      }
    }
  }
});
