# 🧭 Life Coach AI

A clean, modern AI life coach web app powered by Claude — with a Node.js Express backend so there are no CORS issues.

---

## Quick Start

### Option A — Double-click launch (recommended)
1. Double-click **`start.bat`**
2. A browser window opens at `http://localhost:3000` automatically
3. Paste your Anthropic API key in the app and click **Save**
4. Start chatting!

### Option B — Terminal
```
cd life-coach-app
node server.js
```
Then open `http://localhost:3000`

---

## Setup Your API Key

**Option 1 — In the app (session only)**  
Paste your key in the input field at the top and click Save. It's active until you restart the server.

**Option 2 — In `.env` (permanent)**  
Edit `.env` and replace `sk-ant-your-key-here` with your real key:
```
ANTHROPIC_API_KEY=sk-ant-api03-xxxxx...
```
No need to restart — the key loads on boot.

Get a key at: https://console.anthropic.com

---

## How It Works

```
Browser  ──POST /api/chat──▶  Express server  ──▶  Anthropic Claude API
         ◀──── reply ─────────                 ◀────
```

The server lives at `localhost:3000` and handles all Anthropic calls, so your browser never touches the API directly. No CORS, no browser restrictions.

---

## Files

```
life-coach-app/
├── start.bat          ← Double-click to launch
├── server.js          ← Express backend
├── .env               ← Your API key goes here
├── package.json
├── node_modules/
└── public/
    └── index.html     ← The frontend app
```

---

## Features

- 💬 One-question-at-a-time coaching conversation
- 🔍 AI detects contradictions & blind spots as you chat
- 📋 **Generate Report** button (unlocks after 6 replies) produces:
  - Situation summary
  - Top 3 blind spots / mistakes
  - Personalised daily timetable
  - Specific action steps
- 🔑 API key can be set in `.env` or pasted in-app

---

## Requirements

- [Node.js](https://nodejs.org) (v18 or later)
- An [Anthropic API key](https://console.anthropic.com)
