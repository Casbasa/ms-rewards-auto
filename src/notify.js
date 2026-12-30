const { spawn } = require("child_process");

const ICON_MAP = {
  info: "Information",
  warning: "Warning",
  error: "Error"
};

function showPopup(title, body, icon) {
  if (process.platform !== "win32" || process.env.NO_POPUP === "true") {
    return false;
  }

  const iconName = ICON_MAP[icon] || ICON_MAP.info;
  const psScript = [
    "Add-Type -AssemblyName System.Windows.Forms",
    "Add-Type -AssemblyName System.Drawing",
    "$f = New-Object System.Windows.Forms.Form",
    "$f.TopMost = $true",
    "$f.FormBorderStyle = 'None'",
    "$f.StartPosition = 'CenterScreen'",
    "$f.Size = New-Object System.Drawing.Size(1, 1)",
    "$f.ShowInTaskbar = $false",
    "$f.Opacity = 0",
    "$f.Show()",
    "$f.Activate()",
    "[void][System.Windows.Forms.MessageBox]::Show($f, $env:MS_NOTIFY_BODY, $env:MS_NOTIFY_TITLE, [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::" + iconName + ")",
    "$f.Close()",
    "$f.Dispose()"
  ].join("; ");

  try {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", psScript],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: Object.assign({}, process.env, {
          MS_NOTIFY_TITLE: String(title || "MS Rewards Auto"),
          MS_NOTIFY_BODY: String(body || "")
        })
      }
    );
    child.unref();
    return true;
  } catch (e) {
    return false;
  }
}

module.exports = {
  showPopup
};
