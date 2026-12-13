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

  var pollInterval = null;
  var lastLogSignature = "";

  // -----------------------------------------------
  // KHOI DONG
  // -----------------------------------------------
  loadConfig();
  checkChromeAvailable();
  checkLoginStatus();
  startPollingStatus();

  // -----------------------------------------------
  // LOAD CONFIG
  // -----------------------------------------------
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

  // -----------------------------------------------
  // KIEM TRA CHROME
  // -----------------------------------------------
  function checkChromeAvailable() {
    fetch("/api/chrome-path")
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (data.found) {
          chromeIcon.textContent = "✅";
          var shortPath = data.detected.split("\\").slice(-3).join("\\");
          chromePathEl.textContent = "Chrome tìm thấy: ..." + shortPath;
          chromePathEl.style.color = "#4ade80";
        } else {
          chromeIcon.textContent = "❌";
          chromePathEl.textContent = "Không tìm thấy Chrome/Edge! Hãy cài Chrome hoặc Edge.";
          chromePathEl.style.color = "#f87171";
        }
      })
      .catch(function() {
        chromeIcon.textContent = "⚠️";
        chromePathEl.textContent = "Không thể kiểm tra Chrome";
      });
  }

  // -----------------------------------------------
  // KIEM TRA TRANG THAI DANG NHAP
  // -----------------------------------------------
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
    if (yes) {
      loginIcon.textContent = "✅";
      loginLabel.textContent = "Đã đăng nhập Microsoft";
      loginSub.textContent = "Phiên đăng nhập được lưu. Sẵn sàng chạy tự động!";
      loginLabel.style.color = "#4ade80";
      btnLogin.style.display = "none";
      btnLogout.style.display = "inline-flex";
    } else {
      loginIcon.textContent = "🔓";
      loginLabel.textContent = "Chưa đăng nhập";
      loginSub.textContent = "Bấm nút bên dưới để đăng nhập tài khoản Microsoft";
      loginLabel.style.color = "";
      btnLogin.style.display = "inline-flex";
      btnLogout.style.display = "none";
    }
  }

  // -----------------------------------------------
  // DANG NHAP
  // -----------------------------------------------
  btnLogin.addEventListener("click", function() {
    btnLogin.disabled = true;
    btnLogin.textContent = "⏳ Đang mở cửa sổ...";
    appendLog("🔑 Đang mở cửa sổ đăng nhập Microsoft...", "info");

    fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    })
      .then(function(res) { return res.json(); })
      .then(function(data) {
        appendLog("🌐 " + data.message, "info");
        appendLog("👆 Hãy đăng nhập trong cửa sổ Chrome mới mở, sau đó đóng cửa sổ lại.", "warning");
        btnLogin.textContent = "⏳ Chờ đăng nhập xong...";

        // Poll kiem tra xac nhan dang nhap thuc te tu server
        var loginPoll = setInterval(function() {
          fetch("/api/login-status")
            .then(function(r) { return r.json(); })
            .then(function(d) {
              if (d.loginStatus === "logging_in") {
                return; // Dang cho nguoi dung dang nhap va dong cua so Chrome
              }
              if (d.loginStatus === "logged_in") {
                clearInterval(loginPoll);
                setLoggedIn(true);
                appendLog("✅ Đã xác nhận & lưu phiên đăng nhập thành công!", "success");
                btnLogin.disabled = false;
                btnLogin.textContent = "🔑 Đăng nhập Microsoft";
              } else if (d.loginStatus === "not_logged_in") {
                clearInterval(loginPoll);
                setLoggedIn(false);
                appendLog("❌ Đăng nhập chưa hoàn tất hoặc chưa hợp lệ. Hãy thử lại.", "error");
                btnLogin.disabled = false;
                btnLogin.textContent = "🔑 Đăng nhập Microsoft";
              }
            })
            .catch(function() {});
        }, 2500);

        // Timeout sau 5 phut
        setTimeout(function() {
          clearInterval(loginPoll);
          btnLogin.disabled = false;
          btnLogin.textContent = "🔑 Đăng nhập Microsoft";
          checkLoginStatus();
        }, 300000);
      })
      .catch(function(err) {
        appendLog("❌ Lỗi: " + err.message, "error");
        btnLogin.disabled = false;
        btnLogin.textContent = "🔑 Đăng nhập Microsoft";
      });
  });

  // -----------------------------------------------
  // DANG XUAT
  // -----------------------------------------------
  btnLogout.addEventListener("click", function() {
    if (!confirm("Xóa phiên đăng nhập? Bạn sẽ cần đăng nhập lại.")) return;
    fetch("/api/logout", { method: "POST" })
      .then(function(res) { return res.json(); })
      .then(function(data) {
        setLoggedIn(false);
        appendLog("🚪 " + data.message, "warning");
      })
      .catch(function() {});
  });

  // -----------------------------------------------
  // XOA LOG
  // -----------------------------------------------
  btnClearLog.addEventListener("click", function() {
    logBox.innerHTML = "<div class=\"log-line system\">Đã xóa nhật ký.</div>";
  });

  // -----------------------------------------------
  // BAT DAU NHIEM VU
  // -----------------------------------------------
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
        body: JSON.stringify({ mode: selectedMode, count: count, minDelay: minDelay, maxDelay: maxDelay, autoClaimCards: autoClaimCards, headless: headless, autoCooldownWait: autoCooldownWait, edgeBrowsingStreak: edgeBrowsingStreak })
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

  // -----------------------------------------------
  // DUNG NHIEM VU
  // -----------------------------------------------
  btnStop.addEventListener("click", async function() {
    try {
      var res = await fetch("/api/stop", { method: "POST" });
      var data = await res.json();
      appendLog("🛑 " + data.message, "warning");
    } catch (err) {
      appendLog("❌ Lỗi: " + err.message, "error");
    }
  });

  // -----------------------------------------------
  // TAT TOAN BO TOOL (SHUTDOWN)
  // -----------------------------------------------
  var btnShutdown = document.getElementById("btnShutdown");
  if (btnShutdown) {
    btnShutdown.addEventListener("click", async function() {
      if (!confirm("Bạn có chắc chắn muốn TẮT HOÀN TOÀN ứng dụng và tất cả tiến trình liên quan?")) {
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

  // -----------------------------------------------
  // LOG HELPER
  // -----------------------------------------------
  function appendLog(msg, type) {
    type = type || "info";
    var time = new Date().toLocaleTimeString("vi-VN");
    var div = document.createElement("div");
    div.className = "log-line " + type;
    div.textContent = "[" + time + "] " + msg;
    logBox.appendChild(div);
    logBox.scrollTop = logBox.scrollHeight;
  }

  // -----------------------------------------------
  // POLLING STATUS
  // -----------------------------------------------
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
    } catch (err) { /* ignore */ }
  }

  function updateUI(data) {
    var isRunning = data.isRunning;
    var stats = data.stats || {};
    var logs = data.logs || [];

    if (isRunning) {
      statusBadge.className = "status-badge running";
      statusText.textContent = "Đang chạy...";
      btnStart.classList.add("hidden");
      btnStop.classList.remove("hidden");
    } else {
      statusBadge.className = "status-badge";
      statusText.textContent = "Sẵn sàng";
      btnStart.classList.remove("hidden");
      btnStop.classList.add("hidden");

      // Kiem tra login status tu server status
      if (data.loginStatus === "logged_in") setLoggedIn(true);
      else if (data.loginStatus === "not_logged_in") setLoggedIn(false);
      // Neu dang "logging_in" thi giu nguyen trang thai cho nguoi dung dong cua so Chrome
    }

    var total = stats.total || 0;
    var completed = stats.completed || 0;
    var percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    progressLabel.textContent = "Tiến độ: " + completed + " / " + total;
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
