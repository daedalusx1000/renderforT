# Deploying to Render (24/7 Persistent Version)

This bot is designed to run as a **Render Web Service**. Because Fanvue rotates refresh tokens on every use, we use a **Persistent Disk** to save the latest token so it survives server restarts.

## Step 1: Create the Web Service
1.  **Dashboard** -> **New** -> **Web Service**.
2.  Connect your repo.
3.  **Name:** `fanvue-bot`
4.  **Runtime:** `Node`
5.  **Build Command:** `npm install`
6.  **Start Command:** `npm start`
7.  **Instance Type:** **Starter** ($7/mo) is recommended for 24/7 stability, but the code supports Free tier restarts *if* you use a Disk.

## Step 2: Add a Persistent Disk
1.  In your service dashboard, go to **Disks**.
2.  Click **Add Disk**.
3.  **Name:** `bot-data`
4.  **Mount Path:** `/etc/secrets`
5.  **Size:** `1 GB` (minimum).

## Step 3: Environment Variables
Go to **Environment** and add:

| Key | Value |
| :--- | :--- |
| `FANVUE_CLIENT_ID` | (Your Client ID) |
| `FANVUE_CLIENT_SECRET` | (Your Client Secret) |
| `FANVUE_REDIRECT_URI` | `https://your-app-name.onrender.com/callback` |
| `TELEGRAM_BOT_TOKEN` | (Your Telegram Bot Token) |
| `TELEGRAM_CHAT_ID` | (Your Telegram Chat ID) |
| `FANVUE_REFRESH_TOKEN` | (Fresh refresh token from /connect) |
| `TOKEN_STORAGE_PATH` | `/etc/secrets/token.json` |
| `REPORT_TZ` | `Asia/Bangkok` |

## Step 4: Final Connection
1.  Deploy the service.
2.  In the Fanvue Developer Portal, update your **Redirect URI** to:  
    `https://your-app-name.onrender.com/callback`
3.  Open your app URL: `https://your-app-name.onrender.com/connect`
4.  Log in to Fanvue once.
5.  The bot is now **self-sustaining**. It will save all future tokens to the disk at `/etc/secrets/token.json`.

## Maintenance
*   The bot triggers reports at **6 AM, 2 PM, and 10 PM Bangkok Time**.
*   Check the Render **Logs** to confirm: `⏰ Next scheduled report: ... Bangkok Time`.
*   If the bot ever loses access, just repeat Step 4 (visit the `/connect` link).
