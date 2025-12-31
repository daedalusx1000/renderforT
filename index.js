import { DateTime } from "luxon";
import "dotenv/config";
import express from "express";
import session from "express-session";
import axios from "axios";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const app = express();
app.set("trust proxy", 1);
const port = process.env.PORT || 3000;

/* ================= PERSISTENCE ================= */
// Path where the token.json will be stored. 
// On Render, set this env var to a path inside your persistent disk mount (e.g. /etc/secrets/token.json)
const TOKEN_FILE_PATH = process.env.TOKEN_STORAGE_PATH
  ? path.resolve(process.env.TOKEN_STORAGE_PATH)
  : path.resolve(process.cwd(), "token.json");

async function getStoredRefreshToken() {
  try {
    const raw = await fs.readFile(TOKEN_FILE_PATH, "utf-8");
    const data = JSON.parse(raw);
    if (data.refresh_token) return data.refresh_token;
  } catch (err) {
    // If no file, fallback to env seed
  }
  return process.env.FANVUE_REFRESH_TOKEN;
}

async function saveRefreshToken(newToken) {
  try {
    // Ensure directory exists
    await fs.mkdir(path.dirname(TOKEN_FILE_PATH), { recursive: true });
    await fs.writeFile(
      TOKEN_FILE_PATH,
      JSON.stringify({ refresh_token: newToken, updated_at: new Date().toISOString() }, null, 2)
    );
    console.log(`💾 Token saved to persistent storage: ${TOKEN_FILE_PATH}`);
  } catch (err) {
    console.error("❌ Failed to save token to storage:", err.message);
  }
}

/* ================= ENV ================= */
const {
  FANVUE_CLIENT_ID,
  FANVUE_CLIENT_SECRET,
  FANVUE_REDIRECT_URI,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_ID,
} = process.env;

if (!FANVUE_CLIENT_ID || !FANVUE_CLIENT_SECRET || !FANVUE_REDIRECT_URI) {
  console.error("Missing critical Fanvue API client credentials.");
  process.exit(1);
}

const FANVUE_API_BASE = "https://api.fanvue.com";
const FANVUE_API_VERSION = "2025-06-26";
const FANVUE_AUTH_URL = "https://auth.fanvue.com/oauth2/auth";
const FANVUE_TOKEN_URL = "https://auth.fanvue.com/oauth2/token";

/* ================= TELEGRAM ================= */
async function sendTelegramMessage(text) {
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return;
  try {
    await axios.post(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      chat_id: TELEGRAM_CHAT_ID,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
  } catch (err) {
    console.error("Telegram error:", err.response?.data || err.message);
  }
}

/* ================= SESSION ================= */
app.use(
  session({
    secret: "fanvue-bot-secret",
    resave: false,
    saveUninitialized: true,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    },
  })
);

/* ================= HELPERS ================= */
function base64url(buffer) {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function generatePKCE() {
  const verifier = base64url(crypto.randomBytes(32));
  const challenge = base64url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

function basicAuthHeader() {
  return "Basic " + Buffer.from(`${FANVUE_CLIENT_ID}:${FANVUE_CLIENT_SECRET}`).toString("base64");
}

async function refreshAccessToken(refreshToken) {
  if (!refreshToken) return null;
  console.log(`🔑 Refreshing Fanvue token...`);

  try {
    const res = await axios.post(
      FANVUE_TOKEN_URL,
      new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: basicAuthHeader(),
        },
      }
    );

    if (res.data?.refresh_token) {
      // Save for next run
      await saveRefreshToken(res.data.refresh_token);
      process.env.FANVUE_REFRESH_TOKEN = res.data.refresh_token;
    }
    return res.data;
  } catch (err) {
    console.error("Refresh failed:", err.response?.data || err.message);
    return null;
  }
}

/* ================= SERVICE LOGIC ================= */
async function apiGet(path, accessToken) {
  const res = await axios.get(`${FANVUE_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-Fanvue-API-Version": FANVUE_API_VERSION,
    },
  });
  return res.data;
}

async function getAllEarnings(accessToken) {
  let all = [];
  let cursor = null;
  while (true) {
    const res = await apiGet(`/insights/earnings${cursor ? `?cursor=${cursor}` : ""}`, accessToken);
    if (!res?.data?.length) break;
    all.push(...res.data);
    cursor = res.nextCursor;
    if (!cursor) break;
  }
  return all;
}

function getPeriods() {
  const tz = "Asia/Bangkok";
  const now = DateTime.now().setZone(tz);
  return {
    Today: { start: now.startOf("day"), end: now },
    Yesterday: { start: now.minus({ days: 1 }).startOf("day"), end: now.startOf("day") },
    "Last 7 Days": { start: now.minus({ days: 7 }), end: now },
    "Last 30 Days": { start: now.minus({ days: 30 }), end: now },
  };
}

function aggregate(tx) {
  let metrics = { gross: 0, net: 0, contentNet: 0, subs: 0, messages: 0, posts: 0, tips: 0, refs: 0, renewals: 0, other: 0, newSubsCount: 0 };
  const uniqueSubs = new Set();

  for (const t of tx) {
    const g = Number(t.gross || 0);
    const n = Number(t.net || 0);
    metrics.gross += g;
    metrics.net += n;

    const src = String(t.source || "").toLowerCase();
    if (src.includes("subscription")) { metrics.subs += n; if (t.user?.uuid) uniqueSubs.add(t.user.uuid); }
    else if (src.includes("message")) { metrics.messages += n; metrics.contentNet += n; }
    else if (src.includes("post")) { metrics.posts += n; metrics.contentNet += n; }
    else if (src.includes("tip")) { metrics.tips += n; metrics.contentNet += n; }
    else if (src.includes("referral")) { metrics.refs += n; }
    else if (src.includes("renewal")) { metrics.renewals += n; }
    else metrics.other += n;
  }
  metrics.newSubsCount = uniqueSubs.size;
  return metrics;
}

function money(cents) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

async function runTelegramReportOnce() {
  const refreshToken = await getStoredRefreshToken();
  if (!refreshToken) return console.log("Aborting: No refresh token found.");

  const tokens = await refreshAccessToken(refreshToken);
  if (!tokens?.access_token) return;

  const all = await getAllEarnings(tokens.access_token);
  const periods = getPeriods();
  let blocks = [];

  for (const [name, range] of Object.entries(periods)) {
    const tx = all.filter(t => {
      const d = DateTime.fromISO(t.date);
      return d >= range.start && d < range.end;
    });
    const a = aggregate(tx);

    blocks.push(
      `📊 <b>${name}</b>\n` +
      `💰 Net: ${money(a.net)}\n` +
      `🧾 Content Net: ${money(a.contentNet)}\n` +
      `🤝 Fee (20%): ${money(a.contentNet * 0.2)}\n` +
      `🆕 New Subs: ${a.newSubsCount}\n` +
      `Breakdown: Sub ${money(a.subs)} | Msg ${money(a.messages)} | Tip ${money(a.tips)} | Pst ${money(a.posts)}\n`
    );
  }

  await sendTelegramMessage(`🚀 <b>Fanvue Update (Bangkok Time)</b>\n\n` + blocks.join("\n"));
  console.log("✅ Report Sent to Telegram.");
}

/* ================= WEB INTERFACE ================= */
app.get("/", (req, res) => res.send("Fanvue Bot is Active. <a href='/connect'>Connect</a>"));

app.get("/connect", (req, res) => {
  const { verifier, challenge } = generatePKCE();
  const state = crypto.randomBytes(16).toString("hex");
  req.session.pkce = verifier;
  req.session.state = state;

  const url = `${FANVUE_AUTH_URL}?response_type=code&client_id=${FANVUE_CLIENT_ID}&redirect_uri=${encodeURIComponent(FANVUE_REDIRECT_URI)}&scope=read:self%20read:insights%20offline_access&code_challenge=${challenge}&code_challenge_method=S256&state=${state}`;
  res.redirect(url);
});

app.get("/callback", async (req, res) => {
  const { code, state } = req.query;
  if (state !== req.session.state) return res.send("State mismatch.");

  try {
    const tokenRes = await axios.post(FANVUE_TOKEN_URL, new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: FANVUE_REDIRECT_URI,
      code_verifier: req.session.pkce,
    }), { headers: { Authorization: basicAuthHeader() } });

    await saveRefreshToken(tokenRes.data.refresh_token);
    res.redirect("/status");
  } catch (err) {
    res.status(500).send("Login failed: " + err.message);
  }
});

app.get("/status", async (req, res) => {
  const token = await getStoredRefreshToken();
  res.send(`Bot connected. Persistent token exists: ${!!token}<br><br><a href='/test'>Run Manual Test</a>`);
});

app.get("/test", async (req, res) => {
  await runTelegramReportOnce();
  res.send("Test triggered. Check Telegram.");
});

/* ================= SCHEDULER ================= */
const SCHEDULE_HOURS_BANGKOK = [6, 14, 22];

function scheduleNext() {
  const tz = "Asia/Bangkok";
  const now = DateTime.now().setZone(tz);

  let attempts = SCHEDULE_HOURS_BANGKOK.map(h => now.set({ hour: h, minute: 0, second: 0, millisecond: 0 }));
  attempts = attempts.concat(SCHEDULE_HOURS_BANGKOK.map(h => now.plus({ days: 1 }).set({ hour: h, minute: 0, second: 0, millisecond: 0 })));

  const next = attempts.filter(a => a > now).sort((a, b) => a.toMillis() - b.toMillis())[0];
  const delay = next.diff(now).toMillis();

  console.log(`⏰ Next scheduled report: ${next.toFormat("yyyy-MM-dd HH:mm:ss")} Bangkok Time (in ${Math.round(delay / 60000)} mins)`);

  setTimeout(async () => {
    try {
      await runTelegramReportOnce();
    } catch (e) {
      console.error("Scheduled run failed:", e.message);
    }
    scheduleNext();
  }, delay);
}

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
  scheduleNext();
});
