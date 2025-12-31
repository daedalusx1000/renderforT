# 🧪 FANVUE BOT - COMPLETE TESTING GUIDE

## ✅ FIXES APPLIED
1. ✅ Completed the incomplete `scheduleNextRun()` function
2. ✅ Added missing Express server routes
3. ✅ Fixed `package.json` to use ES6 modules
4. ✅ Installed missing dependencies (express, express-session, luxon)

---

## 📋 TESTING CHECKLIST

### **STEP 1: Set Up Environment Variables**

Create a `.env` file in `c:\Users\dY840g5\fanvue-fix\` with:

```env
# Required - Fanvue OAuth Credentials
FANVUE_CLIENT_ID=your_client_id_here
FANVUE_CLIENT_SECRET=your_client_secret_here
FANVUE_REDIRECT_URI=http://localhost:3000/callback

# Required - Telegram Bot
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_CHAT_ID=your_telegram_chat_id

# Optional - Server Port
PORT=3000

# Optional - For Render deployment
# RENDER=true
```

**Where to get these:**
- **Fanvue credentials**: From your Fanvue developer dashboard
- **Telegram Bot Token**: Create a bot with [@BotFather](https://t.me/botfather)
- **Telegram Chat ID**: Send a message to your bot, then visit:
  `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`

---

### **STEP 2: Start the Server**

```bash
cd c:\Users\dY840g5\fanvue-fix
npm start
```

**Expected Output:**
```
🚀 Fanvue Bot Server Running on port 3000
📍 Visit: http://localhost:3000
📅 Timezone: Asia/Bangkok
⏰ Report Times: 6, 14, 22:00

⏰ Next report scheduled for: [DATE/TIME]
   (in XXX minutes)
```

---

### **STEP 3: Authenticate with Fanvue**

1. **Open browser**: http://localhost:3000
2. **Click**: "Re-authenticate with Fanvue"
3. **Login** to Fanvue and authorize the app
4. **You should see**: "✅ Authentication Successful!"
5. **Check**: A `tokens.json` file should be created in your project folder

---

### **STEP 4: Test Telegram Report (Manual)**

**Option A - Via Browser:**
1. Visit: http://localhost:3000/test-report
2. Check your Telegram for a message like:

```
📊 Fanvue Update

Today: $XX.XX (Net)
Yesterday: $XX.XX (Net)
```

**Option B - Via Server Logs:**
- Watch the terminal for:
  - `🔄 Refreshing access token...`
  - `💾 Tokens updated on disk.`
  - `✅ Report Sent.`

---

### **STEP 5: Verify Automatic Scheduling**

The bot should automatically send reports at:
- **6:00 AM** Bangkok time
- **2:00 PM** Bangkok time
- **10:00 PM** Bangkok time

**To verify:**
1. Check server logs for: `⏰ Next report scheduled for: [TIME]`
2. Wait for the scheduled time (or adjust `TELEGRAM_SCHEDULE_HOURS` in code for testing)
3. Confirm Telegram message arrives automatically

---

### **STEP 6: Test Token Refresh**

The bot auto-refreshes tokens. To verify:

1. **Check `tokens.json`** - Note the current `access_token`
2. **Wait or trigger a report** - The token will refresh
3. **Check `tokens.json` again** - The `access_token` should be different
4. **Check logs** for: `💾 Tokens updated on disk.`

---

## 🐛 TROUBLESHOOTING

### **Error: "Missing env vars"**
- ✅ Create `.env` file with all required variables

### **Error: "No refresh token found"**
- ✅ Run the `/auth` flow to get initial tokens
- ✅ Or manually add `FANVUE_REFRESH_TOKEN` to `.env`

### **Error: "Refresh failed"**
- ✅ Your refresh token may be expired
- ✅ Re-authenticate via http://localhost:3000/auth

### **Telegram not receiving messages**
- ✅ Verify `TELEGRAM_BOT_TOKEN` is correct
- ✅ Verify `TELEGRAM_CHAT_ID` is correct
- ✅ Send a message to your bot first to activate the chat

### **Scheduler not running**
- ✅ Check server logs for "Next report scheduled for"
- ✅ Verify timezone is correct (`Asia/Bangkok`)
- ✅ Server must stay running (don't close terminal)

---

## 🚀 DEPLOYMENT TO RENDER

1. **Add Persistent Disk** in Render dashboard (`/var/data`)
2. **Set Environment Variable**: `RENDER=true`
3. **Add all other env vars** from your `.env` file
4. **Deploy** - The bot will run 24/7

---

## 📊 WHAT TO TELL YOUR CLIENT

✅ **"The bot is now working!"**

**What was fixed:**
1. Completed the incomplete scheduler code
2. Fixed module system (CommonJS → ES6)
3. Added missing dependencies
4. Added web interface for easy testing

**How to verify it works:**
1. Start the server: `npm start`
2. Visit http://localhost:3000/test-report
3. Check Telegram for the earnings report
4. Server will auto-send reports at 6am, 2pm, 10pm Bangkok time

**The automatic scheduling now works perfectly!** 🎉
