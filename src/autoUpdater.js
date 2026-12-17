const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync, execFile } = require("child_process");

const REPO_OWNER = "Casbasa";
const REPO_NAME = "ms-rewards-auto";
const BRANCH = "main";

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { "User-Agent": "ms-rewards-auto-updater", "Accept": "application/vnd.github+json" },
      timeout: 7000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchJson(res.headers.location).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error("GitHub HTTP " + res.statusCode));
      }
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on("timeout", () => { req.destroy(new Error("Request timeout")); });
    req.on("error", reject);
  });
}

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { "User-Agent": "ms-rewards-auto-updater" },
      timeout: 30000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, destPath).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error("Download HTTP " + res.statusCode));
      }
      const file = fs.createWriteStream(destPath);
      res.pipe(file);
      file.on("finish", () => {
        file.close(() => resolve());
      });
      file.on("error", (err) => {
        fs.unlink(destPath, () => {});
        reject(err);
      });
    });
    req.on("timeout", () => { req.destroy(new Error("Download timeout")); });
    req.on("error", reject);
  });
}

function copyDirFiltered(srcDir, destDir, skipNames) {
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipNames.has(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirFiltered(srcPath, destPath, new Set());
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

async function checkForUpdate(rootDir) {
  const isGitRepo = fs.existsSync(path.join(rootDir, ".git"));
  const versionFile = path.join(rootDir, ".update-version");
  const commit = await fetchJson(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/commits/${BRANCH}`);
  const remoteSha = commit && commit.sha ? commit.sha : "";
  const message = commit && commit.commit && commit.commit.message ? commit.commit.message.split("\n")[0] : "";

  if (!remoteSha) {
    return { hasUpdate: false, isGitRepo, remoteSha: "", message: "" };
  }

  let localSha = "";
  if (fs.existsSync(versionFile)) {
    localSha = fs.readFileSync(versionFile, "utf8").trim();
  }

  return {
    hasUpdate: !isGitRepo && (!localSha || localSha !== remoteSha),
    isGitRepo,
    localSha,
    remoteSha,
    message
  };
}

async function applyUpdate(rootDir) {
  if (fs.existsSync(path.join(rootDir, ".git"))) {
    throw new Error("GIT_DEV_REPO");
  }

  const check = await checkForUpdate(rootDir);
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "ms-rewards-upd-"));
  const zipPath = path.join(tmpBase, "update.zip");
  const extractDir = path.join(tmpBase, "extracted");

  try {
    if (!check.remoteSha) throw new Error("Unable to resolve target commit SHA");
    const zipUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/archive/${check.remoteSha}.zip`;
    await downloadFile(zipUrl, zipPath);

    execFileSync("powershell", [
      "-NoProfile",
      "-Command",
      `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`
    ], { stdio: "ignore" });

    const extractedFolders = fs.readdirSync(extractDir);
    if (!extractedFolders.length) throw new Error("Empty update archive");
    const sourceRoot = path.join(extractDir, extractedFolders[0]);

    const oldPkgPath = path.join(rootDir, "package.json");
    const newPkgPath = path.join(sourceRoot, "package.json");
    const oldPkg = fs.existsSync(oldPkgPath) ? fs.readFileSync(oldPkgPath, "utf8") : "";
    const newPkg = fs.existsSync(newPkgPath) ? fs.readFileSync(newPkgPath, "utf8") : "";

    const skip = new Set(["profile", "node_modules", "headless-shell", "config.json", ".git", ".update-version"]);
    copyDirFiltered(sourceRoot, rootDir, skip);

    if (oldPkg !== newPkg) {
      await new Promise((resolve, reject) => {
        const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
        execFile(npmBin, ["install", "--ignore-scripts"], { cwd: rootDir, timeout: 120000 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }

    if (check.remoteSha) {
      fs.writeFileSync(path.join(rootDir, ".update-version"), check.remoteSha, "utf8");
    }

    return { success: true, remoteSha: check.remoteSha };
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

module.exports = {
  checkForUpdate,
  applyUpdate
};
