require('dotenv').config();
const express       = require('express');
const path          = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const localtunnel   = require('localtunnel');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---- Gemini client ------------------------------------------
const MODEL_NAME = 'gemini-2.0-flash';

function getClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'your-gemini-key-here')
    throw new Error('GEMINI_API_KEY not set in .env file');
  return new GoogleGenerativeAI(key);
}

// Anthropic-style messages -> Gemini history format
function toGeminiHistory(messages) {
  return messages.map(m => ({
    role:  m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));
}

function parseJSON(raw) {
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  return JSON.parse(cleaned);
}

// ---- System prompts -----------------------------------------
function coachSystem(ctx) {
  const { timeStr, dateStr, mood, checkin } = ctx || {};
  let extra = '';
  if (timeStr) extra += '\nCurrent time: ' + timeStr + ' on ' + dateStr + '.';
  if (timeStr) extra += '\nUse the time naturally -- e.g. if late evening suggest winding down; if early morning acknowledge that.';
  if (mood)    extra += '\nUser mood today: ' + mood + '/10. Factor this into your empathy and advice.';
  if (checkin) extra += '\nUser check-in about yesterday: "' + checkin + '". Acknowledge this warmly early on.';

  return 'You are an empathetic, insightful life coach AI helping the user understand their patterns, habits, and blind spots.\n' + extra + '\n\n' +
    'CONVERSATION RULES:\n' +
    '1. Ask ONE focused question at a time -- never multiple in one message.\n' +
    '2. Progress naturally through: daily routine, sleep habits, goals, current habits, productivity, challenges, social life, health/wellness.\n' +
    '3. Actively note contradictions internally (sleep late but want to wake early, goals without action steps, blame externally, etc.).\n' +
    '4. Be warm, non-judgmental, genuinely curious.\n' +
    '5. Keep responses to 2-4 sentences unless reflecting back.\n' +
    '6. After ~8-10 exchanges, gently wrap up.\n\n' +
    'CONTRADICTION DETECTION -- IMPORTANT:\n' +
    'When the user says something that directly contradicts a goal or previous statement, you MUST include a special JSON block at the very END of your reply (after your normal text):\n' +
    'CONTRADICTION_ALERT:{"title":"Short title","detail":"Specific contradiction explanation"}\n' +
    'Only include this when there is a CLEAR contradiction. Do not include it otherwise.\n\n' +
    'START: warm brief intro + first question about their current daily routine.';
}

const REPORT_SYSTEM = 'You are a life coach report generator. Produce a precise, personalised report as valid JSON only. No preamble, no markdown fences, pure JSON.';

function reportPrompt(ctx) {
  const { timeStr, dateStr, mood, checkin, moodHistory } = ctx || {};
  let extra = '';
  if (timeStr)     extra += 'Current time: ' + timeStr + ' on ' + dateStr + '.\n';
  if (mood)        extra += "Today's mood: " + mood + '/10.\n';
  if (checkin)     extra += 'Yesterday check-in: "' + checkin + '".\n';
  if (moodHistory) extra += 'Mood history (last 7 days): ' + JSON.stringify(moodHistory) + '.\n';

  return extra + '\nBased on the entire conversation, generate a comprehensive life coach report as STRICT JSON:\n' +
    '{\n' +
    '  "summary": "2-3 paragraph summary of user\'s situation and patterns",\n' +
    '  "mistakes": [\n' +
    '    {"title":"...","description":"specific, using their words"},\n' +
    '    {"title":"...","description":"..."},\n' +
    '    {"title":"...","description":"..."}\n' +
    '  ],\n' +
    '  "timetable": [\n' +
    '    {"time":"5:30 AM","task":"Wake up + stretch","priority":"High"},\n' +
    '    ...at least 12 entries covering full day...\n' +
    '  ],\n' +
    '  "actions": [\n' +
    '    "Concrete action step 1",\n' +
    '    "Concrete action step 2",\n' +
    '    "Concrete action step 3",\n' +
    '    "Concrete action step 4",\n' +
    '    "Concrete action step 5"\n' +
    '  ]\n' +
    '}\n' +
    'Rules:\n' +
    '- timetable entries MUST include "priority": "High", "Medium", or "Low"\n' +
    '- Sort timetable by time ascending\n' +
    '- Be deeply personalised -- reference specifics from the chat\n' +
    '- Be honest about blind spots without being harsh';
}

function weeklyReportPrompt(ctx) {
  const { thisWeek, lastWeek, moodHistory, streakDays, checkIns } = ctx;
  return 'You are a life coach producing a weekly progress report. Return ONLY valid JSON, no markdown.\n\n' +
    'Data:\n' +
    '- This week mood scores: ' + JSON.stringify(thisWeek) + '\n' +
    '- Last week mood scores: ' + JSON.stringify(lastWeek) + '\n' +
    '- Streak days: ' + streakDays + '\n' +
    '- Recent check-ins: ' + JSON.stringify(checkIns) + '\n' +
    '- Full mood history: ' + JSON.stringify(moodHistory) + '\n\n' +
    'Produce JSON:\n' +
    '{\n' +
    '  "headline": "One sentence headline for the week",\n' +
    '  "trend": "improving" or "declining" or "stable",\n' +
    '  "moodAvgThis": <number>,\n' +
    '  "moodAvgLast": <number>,\n' +
    '  "highlights": ["positive thing 1","positive thing 2"],\n' +
    '  "concerns": ["concern 1","concern 2"],\n' +
    '  "patterns": ["pattern spotted e.g. low on Mondays","pattern 2"],\n' +
    '  "advice": ["specific advice 1","advice 2","advice 3"]\n' +
    '}';
}

// ---- Routes -------------------------------------------------

app.get('/api/status', (_req, res) => {
  const key   = process.env.GEMINI_API_KEY || '';
  const ready = !!key && key !== 'your-gemini-key-here';
  res.json({ ready, keyPrefix: ready ? key.slice(0, 16) + '...' : null });
});

app.post('/api/set-key', (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'Key required' });
  process.env.GEMINI_API_KEY = key;
  res.json({ ok: true });
});

// Chat
app.post('/api/chat', async (req, res) => {
  const { messages, context } = req.body;
  if (!Array.isArray(messages) || messages.length === 0)
    return res.status(400).json({ error: 'messages array required' });

  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({
      model:             MODEL_NAME,
      systemInstruction: coachSystem(context)
    });

    const history  = toGeminiHistory(messages.slice(0, -1));
    const lastMsg  = messages[messages.length - 1];
    const chat     = model.startChat({ history });
    const result   = await chat.sendMessage(lastMsg.content);
    let text       = result.response.text();

    let contradiction = null;
    const alertMatch  = text.match(/CONTRADICTION_ALERT:(\{.*?\})\s*$/s);
    if (alertMatch) {
      try { contradiction = JSON.parse(alertMatch[1]); } catch { /* ignore */ }
      text = text.replace(/CONTRADICTION_ALERT:\{.*?\}\s*$/s, '').trimEnd();
    }

    res.json({ reply: text, contradiction });
  } catch (err) {
    console.error('[chat]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Full session report
app.post('/api/report', async (req, res) => {
  const { messages, context } = req.body;
  if (!Array.isArray(messages) || messages.length < 4)
    return res.status(400).json({ error: 'Not enough conversation' });

  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({
      model:             MODEL_NAME,
      systemInstruction: REPORT_SYSTEM
    });

    const history = toGeminiHistory(messages);
    history.push({ role: 'user', parts: [{ text: reportPrompt(context) }] });

    const result = await model.generateContent({
      contents:         history,
      generationConfig: { maxOutputTokens: 8192 }
    });

    const raw = result.response.text();
    let report;
    try   { report = parseJSON(raw); }
    catch { return res.status(500).json({ error: 'Report parse error', raw }); }

    res.json({ report });
  } catch (err) {
    console.error('[report]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Weekly report
app.post('/api/weekly-report', async (req, res) => {
  const { context } = req.body;
  if (!context) return res.status(400).json({ error: 'context required' });

  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({
      model:             MODEL_NAME,
      systemInstruction: 'You are a life coach. Return only valid JSON with no markdown.'
    });

    const result = await model.generateContent(weeklyReportPrompt(context));
    const raw    = result.response.text();
    let report;
    try   { report = parseJSON(raw); }
    catch { return res.status(500).json({ error: 'Weekly report parse error', raw }); }

    res.json({ report });
  } catch (err) {
    console.error('[weekly]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Catch-all
app.get('*', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

// ---- Start --------------------------------------------------
app.listen(PORT, async () => {
  console.log('');
  console.log('  Life Coach AI is running!');
  console.log('  Local:  http://localhost:' + PORT);
  console.log('');

  const key = process.env.GEMINI_API_KEY || '';
  if (!key || key === 'your-gemini-key-here')
    console.log('  WARNING: No Gemini API key set -- add GEMINI_API_KEY to .env');
  else
    console.log('  OK  Gemini API key loaded (gemini-2.0-flash)');

  // localtunnel -- opt-in via ENABLE_TUNNEL=true in .env
  if (process.env.ENABLE_TUNNEL === 'true') {
    console.log('');
    console.log('  Starting public tunnel (localtunnel)...');
    try {
      const tunnel = await localtunnel({ port: PORT });
      const url    = tunnel.url;
      const bar    = '+' + '-'.repeat(60) + '+';
      console.log('');
      console.log('  ' + bar);
      console.log('  | PUBLIC URL -- share this to access from any device:      |');
      console.log('  | ' + url.padEnd(58) + ' |');
      console.log('  ' + bar);
      console.log('  | NOTE: First visit may show a tunnel password page.        |');
      console.log('  | Get your password at: https://loca.lt/mytunnelpassword    |');
      console.log('  ' + bar);
      tunnel.on('error', err => console.log('  tunnel error: ' + err.message));
      tunnel.on('close', ()  => console.log('  localtunnel closed.'));
    } catch (e) {
      console.log('  localtunnel failed: ' + e.message);
    }
  } else {
    console.log('  TIP: Add ENABLE_TUNNEL=true to .env for a free public URL.');
  }

  console.log('');
});
