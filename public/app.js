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
  var btnUpdate = document.getElementById("btnUpdate");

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
      btnShutdown: "🛑 Tắt Tool",
      btnUpdate: "🔄 Cập nhật",
      btnUpdateAvailable: "🆕 Có bản mới!",
      btnUpdating: "⏳ Đang cập nhật...",
      configTitle: "⚙️ Cấu hình",
      btnLogin: "🔑 Đăng nhập Microsoft",
      btnLoginOpening: "⏳ Đang mở cửa sổ...",
      btnLoginWaiting: "⏳ Chờ đăng nhập xong...",
      btnLogout: "🚪 Đăng xuất",
      loggedInTitle: "Đã đăng nhập Microsoft",
      loggedInSub: "Phiên đăng nhập được lưu. Sẵn sàng chạy tự động!",
      loggedOutTitle: "Chưa đăng nhập",
      loggedOutSub: "Bấm nút bên dưới để đăng nhập tài khoản Microsoft",
      searchModeLabel: "📱 Chế độ tìm kiếm",
      modeMobile: "Chỉ Mobile",
      modeDesktop: "Chỉ Desktop",
      modeBoth: "Cả hai",
      optCards: "🎁 Tự động làm thẻ Keep Earning / Daily Cards",
      optHeadless: "👻 Ẩn cửa sổ Chrome (chạy nền, không hiện browser)",
      optCooldown: "⏳ Tự động chờ 15 phút khi gặp giới hạn Cooldown",
      optEdgeStreak: "🌐 Giữ Edge duyệt web 30 phút (Edge Browsing Streak)",
      lblCount: "🔢 Số lượt / chế độ",
      lblMinDelay: "⏱️ Delay tối thiểu (s)",
      lblMaxDelay: "⏱️ Delay tối đa (s)",
      chromeSearching: "Đang tìm Chrome...",
      chromeFoundPrefix: "Chrome tìm thấy: ...",
      chromeNotFound: "Không tìm thấy Chrome/Edge! Hãy cài Chrome hoặc Edge.",
      chromeCheckError: "Không thể kiểm tra Chrome",
      btnStart: "▶️ Bắt đầu tự động",
      btnStop: "⏹️ Dừng nhiệm vụ",
      monitorTitle: "📊 Tiến trình & Nhật ký",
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
      btnShutdown: "🛑 Stop Tool",
      btnUpdate: "🔄 Update",
      btnUpdateAvailable: "🆕 Update ready!",
      btnUpdating: "⏳ Updating...",
      configTitle: "⚙️ Settings",
      btnLogin: "🔑 Sign in to Microsoft",
      btnLoginOpening: "⏳ Opening window...",
      btnLoginWaiting: "⏳ Waiting for sign-in...",
      btnLogout: "🚪 Sign out",
      loggedInTitle: "Signed in to Microsoft",
      loggedInSub: "Session saved. Ready to run automatically!",
      loggedOutTitle: "Not signed in",
      loggedOutSub: "Click below to sign in to your Microsoft account",
      searchModeLabel: "📱 Search Mode",
      modeMobile: "Mobile Only",
      modeDesktop: "Desktop Only",
      modeBoth: "Both",
      optCards: "🎁 Auto-complete Keep Earning / Daily Cards",
      optHeadless: "👻 Hide Chrome window (background mode)",
      optCooldown: "⏳ Auto-wait 15 min on Cooldown limit",
      optEdgeStreak: "🌐 Keep Edge browsing for 30 min (Edge Browsing Streak)",
      lblCount: "🔢 Searches / mode",
      lblMinDelay: "⏱️ Min delay (s)",
      lblMaxDelay: "⏱️ Max delay (s)",
      chromeSearching: "Finding Chrome...",
      chromeFoundPrefix: "Browser found: ...",
      chromeNotFound: "Chrome/Edge not found! Please install Chrome or Edge.",
      chromeCheckError: "Could not detect browser",
      btnStart: "▶️ Start Auto",
      btnStop: "⏹️ Stop Task",
      monitorTitle: "📊 Progress & Logs",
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
    if (btnLang) btnLang.textContent = currentLang === "vi" ? "🌐 VI" : "🌐 EN";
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
    if (btnUpdate && !btnUpdate.disabled) {
      btnUpdate.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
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

  fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang: currentLang })
  }).catch(function() {});

  applyLanguage();
  loadConfig();
  checkChromeAvailable();
  checkLoginStatus();
  startPollingStatus();
  checkAppUpdate(false);

  async function checkAppUpdate(manual) {
    try {
      var res = await fetch("/api/update/check");
      var data = await res.json();
      if (data.hasUpdate) {
        hasPendingUpdate = true;
        if (btnUpdate) {
          btnUpdate.classList.add("has-update");
          btnUpdate.textContent = t("btnUpdateAvailable");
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
      btnUpdate.textContent = t("btnUpdating");
      try {
        if (!hasPendingUpdate) {
          var check = await checkAppUpdate(true);
          if (!check || !check.hasUpdate) {
            btnUpdate.disabled = false;
            btnUpdate.textContent = t("btnUpdate");
            return;
          }
        }
        appendLog(currentLang === "en" ? "⬇️ Downloading & installing update from GitHub..." : "⬇️ Đang tải và cài đặt bản cập nhật từ GitHub...", "info");
        var res = await fetch("/api/update/apply", { method: "POST" });
        var data = await res.json();
        if (!res.ok) {
          appendLog("❌ " + (data.error || "Update failed"), "error");
          btnUpdate.disabled = false;
          btnUpdate.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
          return;
        }
        appendLog(currentLang === "en" ? "✅ Update installed! Restarting server..." : "✅ Đã cập nhật xong! Đang khởi động lại server...", "success");
        setTimeout(function() {
          location.reload();
        }, 3000);
      } catch (err) {
        appendLog("❌ " + err.message, "error");
        btnUpdate.disabled = false;
        btnUpdate.textContent = hasPendingUpdate ? t("btnUpdateAvailable") : t("btnUpdate");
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
          var radio = document.querySelector("input[name=mode][value=" + cfg.mode + "]");
          if (radio) radio.checked = true;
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
      })
      .catch(function() {});
  }

  function checkChromeAvailable() {
    fetch("/api/chrome-path")
      .then(function(res) { return res.json(); })
      .then(function(data) {
        lastChromeState = { found: !!data.found, detected: data.detected || "" };
        if (data.found) {
          chromeIcon.textContent = "✅";
          var shortPath = data.detected.split("\\").slice(-3).join("\\");
          chromePathEl.textContent = t("chromeFoundPrefix") + shortPath;
          chromePathEl.style.color = "#4ade80";
        } else {
          chromeIcon.textContent = "❌";
          chromePathEl.textContent = t("chromeNotFound");
          chromePathEl.style.color = "#f87171";
        }
      })
      .catch(function() {
        chromeIcon.textContent = "⚠️";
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
      loginIcon.textContent = "✅";
      loginLabel.textContent = t("loggedInTitle");
      loginSub.textContent = t("loggedInSub");
      loginLabel.style.color = "#4ade80";
      btnLogin.style.display = "none";
      btnLogout.style.display = "inline-flex";
    } else {
      loginIcon.textContent = "🔓";
      loginLabel.textContent = t("loggedOutTitle");
      loginSub.textContent = t("loggedOutSub");
      loginLabel.style.color = "";
      btnLogin.style.display = "inline-flex";
      btnLogout.style.display = "none";
    }
  }

  btnLogin.addEventListener("click", function() {
    btnLogin.disabled = true;
    btnLogin.textContent = t("btnLoginOpening");
    appendLog(currentLang === "en" ? "🔑 Opening Microsoft sign-in window..." : "🔑 Đang mở cửa sổ đăng nhập Microsoft...", "info");

    fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: currentLang })
    })
      .then(function(res) { return res.json(); })
      .then(function(data) {
        appendLog("🌐 " + data.message, "info");
        appendLog(currentLang === "en" ? "👆 Sign in inside the newly opened browser window, then close it." : "👆 Hãy đăng nhập trong cửa sổ Chrome mới mở, sau đó đóng cửa sổ lại.", "warning");
        btnLogin.textContent = t("btnLoginWaiting");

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
                btnLogin.textContent = t("btnLogin");
              } else if (d.loginStatus === "not_logged_in") {
                clearInterval(loginPoll);
                setLoggedIn(false);
                appendLog(currentLang === "en" ? "❌ Sign-in incomplete or invalid. Please try again." : "❌ Đăng nhập chưa hoàn tất hoặc chưa hợp lệ. Hãy thử lại.", "error");
                btnLogin.disabled = false;
                btnLogin.textContent = t("btnLogin");
              }
            })
            .catch(function() {});
        }, 2500);

        setTimeout(function() {
          clearInterval(loginPoll);
          btnLogin.disabled = false;
          btnLogin.textContent = t("btnLogin");
          checkLoginStatus();
        }, 300000);
      })
      .catch(function(err) {
        appendLog("❌ Lỗi: " + err.message, "error");
        btnLogin.disabled = false;
        btnLogin.textContent = t("btnLogin");
      });
  });

  btnLogout.addEventListener("click", function() {
    if (!confirm(t("confirmLogout"))) return;
    fetch("/api/logout", { method: "POST" })
      .then(function(res) { return res.json(); })
      .then(function(data) {
        setLoggedIn(false);
        appendLog("🚪 " + data.message, "warning");
      })
      .catch(function() {});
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
    var time = new Date().toLocaleTimeString("vi-VN");
    var div = document.createElement("div");
    div.className = "log-line " + type;
    div.textContent = "[" + time + "] " + msg;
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
          div.textContent = "[" + item.timestamp + "] " + item.message;
          logBox.appendChild(div);
        });
        logBox.scrollTop = logBox.scrollHeight;
      }
    }
  }
});
