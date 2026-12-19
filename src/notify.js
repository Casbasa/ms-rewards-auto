const { spawn } = require("child_process");

function showCompletionPopup(title, body) {
  if (process.platform !== "win32" || process.env.NO_POPUP === "true") {
    return false;
  }

  const psScript = [
    "Add-Type -AssemblyName System.Windows.Forms",
    "$f = New-Object System.Windows.Forms.Form",
    "$f.TopMost = $true",
    "$f.StartPosition = 'CenterScreen'",
    "$f.ShowInTaskbar = $false",
    "$f.WindowState = 'Minimized'",
    "$f.Opacity = 0",
    "$f.Show()",
    "$f.Activate()",
    "[void][System.Windows.Forms.MessageBox]::Show($f, $env:MS_NOTIFY_BODY, $env:MS_NOTIFY_TITLE, [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information)",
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
  showCompletionPopup
};
