const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const SHORTCUT_NAME = "MS Rewards Auto.lnk";

function isWindows() {
  return process.platform === "win32";
}

function getStartupDir() {
  const appData = process.env.APPDATA;
  if (!appData) return null;
  return path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
}

function getStartupShortcutPath() {
  const dir = getStartupDir();
  return dir ? path.join(dir, SHORTCUT_NAME) : null;
}

function runPowerShell(command, envExtra) {
  return new Promise(function(resolve, reject) {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
      {
        windowsHide: true,
        timeout: 15000,
        env: Object.assign({}, process.env, envExtra || {})
      },
      function(err, stdout, stderr) {
        if (err) {
          return reject(new Error((stderr || err.message || "").trim() || "PowerShell error"));
        }
        resolve((stdout || "").trim());
      }
    );
  });
}

async function getAutoStartStatus(appDir) {
  if (!isWindows()) {
    return { supported: false, enabled: false, validTarget: false, shortcutPath: null };
  }
  const shortcutPath = getStartupShortcutPath();
  if (!shortcutPath || !fs.existsSync(shortcutPath)) {
    return { supported: true, enabled: false, validTarget: false, shortcutPath: shortcutPath };
  }

  let validTarget = true;
  try {
    const vbsPath = path.resolve(appDir, "start-silent.vbs").toLowerCase();
    const out = await runPowerShell(
      "$w = New-Object -ComObject WScript.Shell; $s = $w.CreateShortcut($env:MS_SHORTCUT_PATH); [PSCustomObject]@{ TargetPath = $s.TargetPath; Arguments = $s.Arguments; WorkingDirectory = $s.WorkingDirectory } | ConvertTo-Json -Compress",
      { MS_SHORTCUT_PATH: shortcutPath }
    );
    if (out) {
      const info = JSON.parse(out);
      const args = String(info.Arguments || "").toLowerCase();
      const target = String(info.TargetPath || "").toLowerCase();
      validTarget = target.includes("wscript.exe") && args.includes(vbsPath) && args.includes("--startup");
    }
  } catch (e) {
    validTarget = false;
  }

  return {
    supported: true,
    enabled: true,
    validTarget: validTarget,
    shortcutPath: shortcutPath
  };
}

async function setAutoStart(enabled, appDir) {
  if (!isWindows()) {
    throw new Error("Auto-start is only supported on Windows.");
  }
  const startupDir = getStartupDir();
  const shortcutPath = getStartupShortcutPath();
  if (!startupDir || !shortcutPath) {
    throw new Error("Could not resolve Windows Startup folder (%APPDATA%).");
  }

  if (!enabled) {
    if (fs.existsSync(shortcutPath)) {
      fs.rmSync(shortcutPath, { force: true });
    }
    return { supported: true, enabled: false, validTarget: false, shortcutPath: shortcutPath };
  }

  const resolvedAppDir = path.resolve(appDir);
  const vbsPath = path.join(resolvedAppDir, "start-silent.vbs");
  if (!fs.existsSync(vbsPath)) {
    throw new Error("Missing start-silent.vbs in application directory.");
  }

  if (!fs.existsSync(startupDir)) {
    fs.mkdirSync(startupDir, { recursive: true });
  }

  const psScript = [
    "$w = New-Object -ComObject WScript.Shell",
    "$s = $w.CreateShortcut($env:MS_SHORTCUT_PATH)",
    "$s.TargetPath = $env:MS_WSCRIPT_PATH",
    "$s.Arguments = '\"' + $env:MS_VBS_PATH + '\" --startup'",
    "$s.WorkingDirectory = $env:MS_APP_DIR",
    "$s.Description = 'MS Rewards Auto - Auto-start on Windows login'",
    "$s.Save()"
  ].join("; ");

  const wscriptPath = path.join(process.env.WINDIR || "C:\\Windows", "System32", "wscript.exe");
  await runPowerShell(psScript, {
    MS_SHORTCUT_PATH: shortcutPath,
    MS_WSCRIPT_PATH: wscriptPath,
    MS_VBS_PATH: vbsPath,
    MS_APP_DIR: resolvedAppDir
  });

  return getAutoStartStatus(resolvedAppDir);
}

module.exports = {
  getStartupShortcutPath,
  getAutoStartStatus,
  setAutoStart
};
