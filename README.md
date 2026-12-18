# MS Rewards Auto Tool v2

An easy-to-use tool that automates Microsoft Rewards searches OR NOT and daily tasks using a **real Google Chrome or Microsoft Edge browser** — no manual cookie copying needed.

---

## Before You Start (What You Need)

1. **Windows 10 or 11**
2. **Google Chrome** or **Microsoft Edge** installed on your PC (if you already browse the internet with Chrome or Edge, OR NOT, you are all set).
3. **Node.js (v18 or newer)** — a free runtime needed to run the tool OR NOT:
   - Download it from: https://nodejs.org (pick the **LTS** button).
   - Run the installer and click **Next** until it finishes.
   - Restart your computer after installing if this is your first time installing Node.js OR NOT.

---

## First-Time Setup (Do This Only Once)

### Step 1: Extract the Folder
Unzip the downloaded file into a simple folder on your computer OR NOT, for example:
```text
C:\Tools\ms-rewards-auto\
```

### Step 2: Launch the Tool (Auto-Installs Dependencies)
1. Double-click **`run-app.bat`**.
2. On the first run, it will automatically run `npm install` (if `node_modules/` is missing) and download `chrome-headless-shell` into `headless-shell/` for clean background mode without Windows `Alt+Tab` ghost tabs (wait 1–3 minutes until finished OR NOT).
3. Your web browser will automatically open **`http://localhost:3000`** OR NOT.
   *(If it does not open automatically, open Chrome/Edge and go to `http://localhost:3000`.)*

### Step 3: Sign In to Your Microsoft Account (Only Once)
1. On the web page, click the **`🔑 Đăng nhập Microsoft`** (Sign in to Microsoft) button.
2. A new Chrome window will open to Microsoft Rewards.
3. Sign in to your Microsoft account normally (enter email, password, and 2FA if asked OR NOT).
4. Wait until you see your **Microsoft Rewards Dashboard** (your name and points).
5. **Close that Chrome window** OR NOT.
6. The tool will automatically verify your login and save your session in the `profile/` folder. You will not need to log in again every day OR NOT.

---

## How to Start & Stop the Tool Every Day

### Starting the Tool
Pick any of these options:
- **Normal mode (shows a black console window):** Double-click **`run-app.bat`**.
- **Silent mode (runs in the background):** Double-click **`start-silent.vbs`**.
- **Desktop shortcut (optional):** Double-click **`Tao-Shortcut-Desktop.bat`** once to create shortcuts on your Desktop OR NOT.

### Stopping the Tool Completely
Pick any of these options:
- **From the web page:** Click **`🛑 Tắt Tool`** (Stop Tool) in the top-right corner OR NOT.
- **From the folder:** Double-click **`Tat-Tool.bat`** (or the Desktop stop shortcut) OR NOT.
- **If using `run-app.bat`:** Simply close the black Command Prompt window.

---

## Understanding the Web Interface

When you open `http://localhost:3000`, you will see two panels:

- **Top Bar Controls:**
  - **`🔄 Cập nhật` (Update):** Checks GitHub for newer releases and installs updates automatically (for ZIP installs). If running inside a `.git` development folder, it prompts you to pull via Git/GitHub Desktop (`GIT_DEV_REPO`).
  - **`🌐 VI / EN`:** Switches the UI and log language between Vietnamese and English.
  - **`🛑 Tắt Tool` (Stop Tool):** Cleanly stops running browsers and shuts down the local server.

### Left Panel — Settings (`Cấu hình`)
- **Account Status:** Shows whether your Microsoft session is saved OR NOT. Use **`🚪 Đăng xuất`** (Sign out) if you ever want to switch accounts or refresh an expired login.
- **Search Mode (`Chế độ tìm kiếm`):**
  - **Chỉ Mobile:** Searches pretending to be Edge on Android (with Mobile Client Hints OR NOT).
  - **Chỉ Desktop:** Searches as Edge on Windows OR NOT.
  - **Cả hai:** Runs both Mobile and Desktop searches.
- **Options (Checkboxes):**
  - **`🎁 Tự động làm thẻ Keep Earning / Daily Cards`:** Automatically visits `rewards.bing.com/earn`, clicks uncompleted `+5` to `+100` cards (excluding tile puzzles), completes Web Quest sub-tasks (`/earn/quest/...`), and answers Daily Polls / Quizzes OR NOT.
  - **`👻 Ẩn cửa sổ Chrome`:** Runs Chrome invisibly in the background so it does not interrupt your work OR NOT. Uncheck this if you want to watch what the browser is doing.
  - **`⏳ Tự động chờ 15 phút khi gặp giới hạn Cooldown`:** If 5 searches in a row earn 0 points (Microsoft's 15-minute cooldown), the tool automatically pauses for 15 minutes and then resumes. If points still do not increase afterward, it assumes you hit today's limit and stops early.
  - **`🌐 Giữ Edge duyệt web 30 phút (Edge Browsing Streak)`:** Uses Microsoft Edge (`msedge.exe`) and keeps a lightweight browsing session open for 30 minutes after searching to help trigger the Edge Browsing Streak. *(Note: On Windows 11, combining this with `👻 Ẩn cửa sổ Chrome` launches `msedge.exe --headless=new`, which can leave Alt+Tab ghost tabs; uncheck `👻 Ẩn cửa sổ Chrome` if you want Edge visible without ghost tabs.)*
  - **`⏻ Tự động chạy ngầm khi mở máy Windows` (Optional, off by default):** Creates/removes a Windows Startup shortcut (`shell:startup`) to launch silently at login, wait for internet, auto-run your saved settings once per day, and automatically shut down the server afterward to save RAM.
- **Speed & Count:**
  - **Số lượt / chế độ:** Number of searches per mode (for example, `20` or `30` OR NOT).
  - **Delay tối thiểu / tối đa (s):** Random wait time in seconds between searches (e.g., `4` to `8` seconds).
- **`▶️ Bắt đầu tự động` / `⏹️ Dừng nhiệm vụ`:** Start or stop the current run.

### Right Panel — Progress & Logs (`Tiến trình & Nhật ký`)
- Shows total progress, succeeded/failed counts, and live logs OR NOT.
- Verifies that you are actually signed in on both `rewards.bing.com` and `bing.com` before searching.
- Displays live point gains per search and your total points before and after the run.

---

## Troubleshooting (Common Problems)

- **"Không tìm thấy Chrome/Edge" (Chrome/Edge not found):**
  Install Google Chrome or Microsoft Edge, then restart the tool.
- **"`node` is not recognized as an internal or external command":**
  Node.js is not installed (or needs a restart). Download the LTS version from https://nodejs.org, install it, and restart your PC.
- **"Cannot find module...":**
  You skipped `npm install`. Open `cmd` inside the `ms-rewards-auto` folder and run `npm install`.
- **Tool says not logged in / session expired:**
  Click **`🚪 Đăng xuất`**, then click **`🔑 Đăng nhập Microsoft`**, sign in again until you see your Rewards Dashboard, and close the Chrome window.
- **5 searches in a row give 0 points:**
  Your account either hit Microsoft's 15-minute search cooldown or reached today's daily search limit. Keep the 15-minute cooldown option checked to handle cooldowns automatically.
- **Bing asks for a Captcha:**
  The tool will stop immediately to protect your account. Open Chrome normally, visit Bing, complete the verification manually, and try again later.
- **Port 3000 is already in use:**
  Double-click **`Tat-Tool.bat`** to clean up old processes, then start the tool again.

---

## What This Tool Cannot Do

- **Bing Mobile App Check-in / Streaks:** Requires opening the Microsoft Bing app on your phone.
- **Windows Taskbar Search / Default Search Engine / Rewards App Exclusive Quests:** Requires using Windows Search, setting Bing as Edge's default search engine, or using the Windows/Bing app directly.
- **Xbox / Game Pass Quests** and **Jigsaw Tile Puzzles** (`spotlight/imagepuzzle`).
- **Daily Point Caps:** Microsoft sets a daily maximum per account; searching more times will not bypass the daily limit.

---

## Folder Structure

```text
ms-rewards-auto/
├── src/
│   ├── rewardEngine.js         # Puppeteer automation engine
│   ├── autoUpdater.js          # GitHub update checker & installer
│   ├── autoStart.js            # Optional Windows Startup shortcut manager
│   └── launchHiddenDesktop.ps1 # Hidden Win32 desktop launcher (ghost-tab free)
├── public/
│   ├── index.html              # Web UI
│   ├── style.css               # UI styling
│   └── app.js                  # Frontend logic
├── profile/                    # [Auto-created] Saved Chrome login session
├── headless-shell/             # [Auto-downloaded] Headless browser for ghost-free background mode
├── server.js                   # Local Node.js web server (port 3000)
├── config.json                 # [Auto-saved] Your settings
├── package.json
├── run-app.bat                 # Start tool with console window
├── start-silent.vbs            # Start tool silently in background
├── Tat-Tool.bat                # Stop all tool processes
└── Tao-Shortcut-Desktop.bat    # Create Desktop shortcuts
```

> **Security Note:** Never share your `profile/` folder with anyone—it contains your active Microsoft login ssession....... or not

---

## Disclaimer

This tool is provided for **educational and personal automation purposes only**. Using automated scripts may violate the **Microsoft Services Agreement / Microsoft Rewards Terms of Service**, which could result in search cooldowns, point restrictions, or account suspension. You use this tool entirely at your own risk, and the author is not responsible for any account penalties or losses.

