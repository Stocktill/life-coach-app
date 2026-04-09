"use client";
import { useState, useEffect, useRef, useCallback } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────
type Tab = "home" | "plan" | "report" | "settings";
type Mood = "great" | "good" | "okay" | "low" | "struggling";

interface TimeBlock {
  id: string;
  start: string;
  end: string;
  label: string;
  category: string;
  completed: boolean;
}

interface Task {
  id: string;
  text: string;
  completed: boolean;
  priority: "high" | "medium" | "low";
}

interface Message {
  id: string;
  role: "user" | "coach";
  text: string;
  timestamp: Date;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const MOOD_LABELS: Record<Mood, string> = {
  great: "超棒", good: "不错", okay: "一般", low: "低落", struggling: "挣扎",
};

const MOOD_EMOJIS: Record<Mood, string> = {
  great: "😄", good: "🙂", okay: "😐", low: "😔", struggling: "😣",
};

const SYSTEM_PROMPT = `你是一个严格但关心用户的AI生活教练。你会主动提问了解用户的目标、习惯和困难。你会识别用户的行为盲点并诚实指出。你会根据对话生成个性化时间表和计划。你会实时追踪用户的计划执行情况并给出反馈。`;

// Demo data
const INITIAL_MESSAGES: Message[] = [
  {
    id: "welcome",
    role: "coach",
    text: "嗨，我是 Maren，你的专属 AI 生活教练。\n\n今天感觉怎么样？让我们从聊聊你现在的状态开始吧——你精力充沛，还是有些疲惫？",
    timestamp: new Date(),
  },
];

const MOCK_SCHEDULE: TimeBlock[] = [
  { id: "s1", start: "07:00", end: "07:30", label: "晨间冥想 & 伸展", category: "健康", completed: true },
  { id: "s2", start: "07:30", end: "08:00", label: "早餐 & 今日计划", category: "生活", completed: true },
  { id: "s3", start: "09:00", end: "11:30", label: "深度工作 · 核心项目", category: "工作", completed: false },
  { id: "s4", start: "11:30", end: "12:00", label: "回复邮件 & 消息", category: "工作", completed: false },
  { id: "s5", start: "12:00", end: "13:00", label: "午餐休息", category: "生活", completed: false },
  { id: "s6", start: "13:00", end: "14:00", label: "学习 · 系统设计", category: "学习", completed: false },
  { id: "s7", start: "14:00", end: "16:00", label: "团队协作 · Sprint 会议", category: "工作", completed: false },
  { id: "s8", start: "16:00", end: "17:30", label: "产品迭代 · 需求评审", category: "工作", completed: false },
  { id: "s9", start: "18:00", end: "19:00", label: "健身房训练", category: "健康", completed: false },
  { id: "s10", start: "21:00", end: "21:30", label: "每日复盘 & 明日计划", category: "反思", completed: false },
];

const MOCK_TASKS: Task[] = [
  { id: "t1", text: "完成 Q2 产品路线图初稿", completed: false, priority: "high" },
  { id: "t2", text: "Review 技术面试候选人", completed: false, priority: "high" },
  { id: "t3", text: "发送本周周报给团队", completed: true, priority: "medium" },
  { id: "t4", text: "更新 OKR 看板进度", completed: false, priority: "medium" },
  { id: "t5", text: "预约下周一 1:1 会议", completed: true, priority: "low" },
];

const WEEK_PROGRESS = [
  { day: "一", progress: 65 },
  { day: "二", progress: 80 },
  { day: "三", progress: 45 },
  { day: "四", progress: 72 },
  { day: "五", progress: 58 },
  { day: "六", progress: 30 },
  { day: "日", progress: 0 },
];

const REPORT_CARDS = [
  {
    title: "优势",
    icon: "✦",
    color: "#00d4ff",
    bg: "rgba(0,212,255,0.06)",
    border: "rgba(0,212,255,0.2)",
    items: [
      "深度工作能力强，进入心流状态后效率极高",
      "团队沟通主动，善于协调多方资源",
      "学习意愿强烈，每周持续投入 6+ 小时",
      "执行力强，一旦明确目标就会坚持到底",
    ],
  },
  {
    title: "待改善",
    icon: "◇",
    color: "#f87171",
    bg: "rgba(248,113,113,0.06)",
    border: "rgba(248,113,113,0.2)",
    items: [
      "周三整体产出偏低，与周中疲劳周期相关",
      "晚间决策疲劳导致重要任务被推迟至深夜",
      "对突发任务的应变能力有待提升",
      "任务规划过度，实际执行滞后",
    ],
  },
  {
    title: "行为规律",
    icon: "⚡",
    color: "#c084fc",
    bg: "rgba(192,132,252,0.06)",
    border: "rgba(192,132,252,0.2)",
    items: [
      "每周三下午 3 点后生产力骤降",
      "完成任务后有 20-30 分钟的溜号缓冲期",
      "早晨 8:30-9:00 是邮件处理的高效窗口",
      "偏好长块时间（2h+）处理复杂任务",
    ],
  },
  {
    title: "改进建议",
    icon: "→",
    color: "#34d399",
    bg: "rgba(52,211,153,0.06)",
    border: "rgba(52,211,153,0.2)",
    items: [
      "将周三定为轻松日，减少高强度任务安排",
      "为每项任务设定 2 分钟启动动作",
      "晚间 8 点后停止处理工作事务",
      "使用 52/17 工作法（专注 + 休息循环）",
    ],
  },
];

const QUICK_PROMPTS = [
  "我今天状态不错",
  "感觉有点低落",
  "事情太多了，不知从何开始",
  "我想聊聊我的目标",
  "我需要帮助处理一个问题",
];

// ─── Utilities ────────────────────────────────────────────────────────────────
function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function getCurrentBlock(schedule: TimeBlock[]): TimeBlock | null {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  return schedule.find(b => mins >= timeToMinutes(b.start) && mins < timeToMinutes(b.end)) ?? null;
}

function getNextBlock(schedule: TimeBlock[]): TimeBlock | null {
  const mins = new Date().getHours() * 60 + new Date().getMinutes();
  return schedule
    .filter(b => timeToMinutes(b.start) > mins && !b.completed)
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))[0] ?? null;
}

function getTimeUntil(time: string): string {
  const now = new Date();
  const [h, m] = time.split(":").map(Number);
  const t = new Date(now);
  t.setHours(h, m, 0, 0);
  if (t <= now) t.setDate(t.getDate() + 1);
  const diff = Math.floor((t.getTime() - now.getTime()) / 60000);
  const hrs = Math.floor(diff / 60), mins = diff % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

function getRemainingToday(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(23, 59, 59, 999);
  const diff = Math.floor((midnight.getTime() - now.getTime()) / 60000);
  return `${Math.floor(diff / 60)}h ${diff % 60}m`;
}

function formatTime(d: Date) {
  return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatDate(d: Date) {
  return d.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });
}

// ─── Sub-Components ───────────────────────────────────────────────────────────
function TypingDots() {
  return (
    <div className="flex gap-1 py-2">
      {[0, 150, 300].map(d => (
        <span
          key={d}
          className="w-1.5 h-1.5 rounded-full bg-[#00d4ff]/70 animate-bounce"
          style={{ animationDelay: `${d}ms` }}
        />
      ))}
    </div>
  );
}

function ChatBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fade-up`}>
      <div className={`flex gap-3 max-w-[72%] ${isUser ? "flex-row-reverse" : "flex-row"} items-end`}>
        {!isUser && (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00d4ff] to-blue-600 flex items-center justify-center flex-shrink-0 text-sm font-bold text-white shadow-lg shadow-[#00d4ff]/20">
            M
          </div>
        )}
        <div>
          <div
            className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
              isUser
                ? "bg-gradient-to-br from-[#00d4ff] to-indigo-600 text-white rounded-br-sm shadow-lg shadow-[#00d4ff]/15"
                : "bg-[#0f1629] text-slate-200 rounded-bl-sm border border-[#1e2a45]"
            }`}
          >
            {msg.text.split("\n").map((line, i) => (
              <span key={i}>{line}{i < msg.text.split("\n").length - 1 && <br />}</span>
            ))}
          </div>
          <div className={`text-[10px] text-slate-600 mt-1 ${isUser ? "text-right" : "text-left"}`}>
            {msg.timestamp.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
        {isUser && (
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1e2a45] to-[#0f1629] border border-[#2d3a5c] flex items-center justify-center flex-shrink-0 text-xs font-semibold text-slate-300">
            我
          </div>
        )}
      </div>
    </div>
  );
}

function ProgressRing({ value, size = 48, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (value / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1e2a45" strokeWidth="4" />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth="4"
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.8s ease" }}
        />
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00d4ff" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm font-bold text-[#00d4ff]">{value}%</span>
        {label && <span className="text-[9px] text-slate-500">{label}</span>}
      </div>
    </div>
  );
}

function MiniBarChart({ data }: { data: { day: string; progress: number }[] }) {
  const max = Math.max(...data.map(d => d.progress));
  const barH = 48;
  return (
    <div className="flex items-end gap-1 h-12">
      {data.map((d, i) => (
        <div key={i} className="flex flex-col items-center gap-1 flex-1">
          <div
            className="w-full rounded-sm bg-gradient-to-t from-[#00d4ff]/30 to-[#00d4ff]/60 transition-all duration-500"
            style={{ height: `${Math.max((d.progress / max) * barH, 2)}px` }}
          />
          <span className="text-[9px] text-slate-600 font-medium">{d.day}</span>
        </div>
      ))}
    </div>
  );
}

function MoodSelector({ value, onChange }: { value: Mood | null; onChange: (m: Mood) => void }) {
  const moods: Mood[] = ["great", "good", "okay", "low", "struggling"];
  return (
    <div className="flex gap-1.5">
      {moods.map(m => (
        <button
          key={m}
          onClick={() => onChange(m)}
          title={MOOD_LABELS[m]}
          className={`w-8 h-8 rounded-lg text-sm flex items-center justify-center transition-all duration-200 ${
            value === m
              ? "bg-[#00d4ff]/15 border border-[#00d4ff]/50 scale-110 shadow-lg shadow-[#00d4ff]/10"
              : "bg-[#0f1629] border border-[#1e2a45] hover:border-[#2d3a5c] hover:bg-[#161f35]"
          }`}
        >
          {MOOD_EMOJIS[m]}
        </button>
      ))}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function LifeCoachApp() {
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [now, setNow] = useState(new Date());
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [mood, setMood] = useState<Mood | null>(null);
  const [tasks, setTasks] = useState<Task[]>(MOCK_TASKS);
  const [schedule, setSchedule] = useState<TimeBlock[]>(MOCK_SCHEDULE);
  const [streak] = useState(12);
  const [bannerStatus, setBannerStatus] = useState<"normal" | "offtrack" | "warn">("normal");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Real-time clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Banner status tracking
  useEffect(() => {
    const block = getCurrentBlock(schedule);
    const next = getNextBlock(schedule);
    const mins = now.getHours() * 60 + now.getMinutes();

    if (block) {
      setBannerStatus("normal");
    } else if (next) {
      // Offtrack: before next block
      const gap = timeToMinutes(next.start) - mins;
      setBannerStatus(gap > 60 ? "warn" : "offtrack");
    } else {
      setBannerStatus("warn");
    }
  }, [now, schedule]);

  const tasksDone = tasks.filter(t => t.completed).length;
  const scheduleDone = schedule.filter(b => b.completed).length;
  const totalItems = schedule.length + tasks.length;
  const totalDone = scheduleDone + tasksDone;
  const overallProgress = Math.round((totalDone / totalItems) * 100);

  const currentBlock = getCurrentBlock(schedule);
  const nextBlock = getNextBlock(schedule);

  const toggleTask = (id: string) =>
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t));

  const toggleSchedule = (id: string) =>
    setSchedule(prev => prev.map(b => b.id === id ? { ...b, completed: !b.completed } : b));

  const isCurrentBlock = (block: TimeBlock) => {
    const mins = now.getHours() * 60 + now.getMinutes();
    return mins >= timeToMinutes(block.start) && mins < timeToMinutes(block.end);
  };

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isTyping) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      text: input.trim(),
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", text: SYSTEM_PROMPT },
            ...messages.map(m => ({ role: m.role, text: m.text })),
            { role: "user", text: input.trim() },
          ],
        }),
      });
      const data = await res.json();
      const coachMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "coach",
        text: data.text || "抱歉，出了点问题，请稍后再试。",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, coachMsg]);
    } catch {
      const coachMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "coach",
        text: "网络出了点问题，请检查连接后重试。",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, coachMsg]);
    } finally {
      setIsTyping(false);
    }
  }, [input, isTyping, messages]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const bannerBg =
    bannerStatus === "normal" ? "bg-[#0f1629]/90 border-b border-[#1e2a45]" :
    bannerStatus === "offtrack" ? "bg-orange-950/60 border-b border-orange-800/40 animate-banner-warn" :
    "bg-red-950/60 border-b border-red-800/40 animate-banner-warn";

  const dotColor =
    bannerStatus === "normal" ? "bg-[#00d4ff] animate-glow-pulse" :
    bannerStatus === "offtrack" ? "bg-orange-400" : "bg-red-400";

  const bannerText =
    bannerStatus === "normal" && currentBlock
      ? `正在 · ${currentBlock.label}`
      : bannerStatus === "offtrack" && nextBlock
      ? `${getTimeUntil(nextBlock.start)} 后开始 · ${nextBlock.label}`
      : bannerStatus === "warn"
      ? "今日计划已完成，或暂无安排"
      : `正在 · ${currentBlock?.label}`;

  const bannerTextColor =
    bannerStatus === "normal" ? "text-[#00d4ff]/90" :
    bannerStatus === "offtrack" ? "text-orange-300" : "text-red-300";

  return (
    <div className="flex h-screen overflow-hidden bg-[#0a0f1e] text-slate-200 select-none">

      {/* ══ LEFT SIDEBAR ═══════════════════════════════════════════════════════ */}
      <aside className="w-52 flex-shrink-0 flex flex-col bg-[#080d1a] border-r border-[#1e2a45]/60 relative z-10">
        {/* Logo */}
        <div className="px-5 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00d4ff] to-blue-600 flex items-center justify-center text-sm font-bold text-white shadow-lg shadow-[#00d4ff]/25 flex-shrink-0">
              M
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-100 tracking-wide">Maren</h1>
              <p className="text-[10px] text-[#00d4ff]/60">AI 生活教练</p>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 space-y-1">
          {([
            { id: "home" as Tab, label: "主页", icon: "◈" },
            { id: "plan" as Tab, label: "今日计划", icon: "◇" },
            { id: "report" as Tab, label: "报告", icon: "○" },
            { id: "settings" as Tab, label: "设置", icon: "△" },
          ]).map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all duration-200 ${
                activeTab === tab.id
                  ? "bg-[#00d4ff]/10 text-[#00d4ff] font-medium"
                  : "text-slate-500 hover:text-slate-300 hover:bg-[#1e2a45]/40"
              }`}
            >
              <span className={`text-xs w-4 text-center ${activeTab === tab.id ? "text-[#00d4ff]" : "text-slate-700"}`}>
                {tab.icon}
              </span>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* User + Streak */}
        <div className="p-4 border-t border-[#1e2a45]/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
              A
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-200 truncate">Alex</p>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="text-[10px] text-slate-500">连续</span>
                <div className="flex items-center gap-0.5">
                  <span className="text-orange-400 text-xs">🔥</span>
                  <span className="text-orange-400 text-xs font-bold">{streak}</span>
                </div>
                <span className="text-[10px] text-slate-500">天</span>
              </div>
            </div>
          </div>
          <div className="mt-3 p-2.5 rounded-xl bg-[#0f1629] border border-[#1e2a45]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-slate-500">今日进度</span>
              <span className="text-[10px] text-[#00d4ff] font-medium">{overallProgress}%</span>
            </div>
            <div className="mt-1.5 h-1.5 bg-[#1e2a45] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#00d4ff] to-indigo-500 rounded-full transition-all duration-700"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
        </div>
      </aside>

      {/* ══ MAIN CONTENT ══════════════════════════════════════════════════════ */}
      <main className="flex-1 flex flex-col min-w-0 relative">

        {/* Top Banner */}
        <div className={`px-6 py-2.5 flex items-center justify-between backdrop-blur-sm transition-all duration-500 ${bannerBg}`}>
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${dotColor}`} />
            <span className={`text-xs font-medium ${bannerTextColor}`}>{bannerText}</span>
          </div>
          <div className="flex items-center gap-5">
            <span className="text-xs text-slate-500">
              今日剩余 <span className="text-slate-300 font-medium">{getRemainingToday()}</span>
            </span>
            <span className="font-mono text-xs font-medium text-[#00d4ff]/80">
              {formatTime(now)}
            </span>
          </div>
        </div>

        {/* ── HOME / Chat ── */}
        {activeTab === "home" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Date + progress */}
            <div className="px-6 pt-4 pb-3 flex items-center justify-between border-b border-[#1e2a45]/40">
              <div>
                <h2 className="text-base font-semibold text-slate-100">{formatDate(now)}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {currentBlock ? `当前：${currentBlock.label}` : "当前无安排"}
                </p>
              </div>
              <ProgressRing value={overallProgress} size={44} />
            </div>

            {/* Chat messages */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {messages.map(msg => <ChatBubble key={msg.id} msg={msg} />)}
              {isTyping && (
                <div className="flex justify-start animate-fade-up">
                  <div className="flex gap-3 items-end">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00d4ff] to-blue-600 flex items-center justify-center text-sm font-bold text-white shadow-lg shadow-[#00d4ff]/20 flex-shrink-0">M</div>
                    <div className="bg-[#0f1629] border border-[#1e2a45] rounded-2xl rounded-bl-sm px-4 py-2">
                      <TypingDots />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick prompts */}
            <div className="px-6 pb-2 flex gap-2 flex-wrap">
              {QUICK_PROMPTS.map((p, i) => (
                <button
                  key={i}
                  onClick={() => setInput(p)}
                  className="text-[11px] px-3 py-1.5 rounded-full border border-[#1e2a45] text-slate-500 hover:text-slate-300 hover:border-[#00d4ff]/30 hover:bg-[#00d4ff]/5 transition-all duration-200 bg-[#0a0f1e]/80"
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Input */}
            <div className="px-6 pb-5">
              <div className={`flex items-end gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                input.trim()
                  ? "border-[#00d4ff]/40 bg-[#0f1629]/90"
                  : "border-[#1e2a45] bg-[#0f1629]/60"
              }`}>
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="输入消息，Enter 发送，Shift+Enter 换行..."
                  rows={1}
                  className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-600 resize-none outline-none max-h-32 leading-relaxed"
                  onInput={e => {
                    const t = e.target as HTMLTextAreaElement;
                    t.style.height = "auto";
                    t.style.height = Math.min(t.scrollHeight, 128) + "px";
                  }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!input.trim() || isTyping}
                  className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00d4ff] to-blue-600 flex items-center justify-center text-white flex-shrink-0 disabled:opacity-30 cursor-pointer hover:shadow-lg hover:shadow-[#00d4ff]/20 transition-all duration-200 active:scale-95"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </button>
              </div>
              <p className="text-center text-[10px] text-slate-700 mt-2">
                Maren 会记住对话上下文，逐步构建你的个性化画像
              </p>
            </div>
          </div>
        )}

        {/* ── Plan ── */}
        {activeTab === "plan" && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Mood */}
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#0f1629] border border-[#1e2a45]">
              <div>
                <p className="text-xs text-slate-500 mb-2">当前心情</p>
                <MoodSelector value={mood} onChange={setMood} />
              </div>
              <div className="ml-auto text-right">
                <p className="text-2xl font-bold text-[#00d4ff]">{overallProgress}%</p>
                <p className="text-xs text-slate-500">任务完成率</p>
              </div>
            </div>

            {/* Schedule */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-3">今日时间表</h3>
              <div className="space-y-1.5">
                {schedule.map(block => {
                  const now = isCurrentBlock(block);
                  return (
                    <div
                      key={block.id}
                      onClick={() => toggleSchedule(block.id)}
                      className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all border ${
                        block.completed
                          ? "bg-emerald-500/5 border-emerald-500/15 opacity-60"
                          : now
                          ? "bg-[#00d4ff]/8 border-[#00d4ff]/30 shadow-lg shadow-[#00d4ff]/5"
                          : "bg-[#0f1629] border-[#1e2a45] hover:border-[#2d3a5c]"
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        block.completed ? "bg-emerald-500 border-emerald-500" :
                        now ? "border-[#00d4ff] bg-[#00d4ff]/20" :
                        "border-[#2d3a5c]"
                      }`}>
                        {block.completed && <span className="text-white text-[9px]">✓</span>}
                        {now && !block.completed && <div className="w-1.5 h-1.5 rounded-full bg-[#00d4ff]" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm ${block.completed ? "line-through text-slate-600" : now ? "text-[#00d4ff]/90 font-medium" : "text-slate-200"}`}>
                          {block.label}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">{block.start} – {block.end}</p>
                      </div>
                      <span className={`text-[10px] px-2 py-1 rounded-full flex-shrink-0 ${
                        now ? "bg-[#00d4ff]/15 text-[#00d4ff]" : "bg-[#1e2a45] text-slate-500"
                      }`}>
                        {now ? "进行中" : block.category}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tasks */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-3">待办事项</h3>
              <div className="space-y-1.5">
                {tasks.map(task => (
                  <div
                    key={task.id}
                    onClick={() => toggleTask(task.id)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all border ${
                      task.completed
                        ? "bg-emerald-500/5 border-emerald-500/15 opacity-60"
                        : "bg-[#0f1629] border-[#1e2a45] hover:border-[#2d3a5c]"
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                      task.completed ? "bg-emerald-500 border-emerald-500" : "border-[#2d3a5c]"
                    }`}>
                      {task.completed && <span className="text-white text-[9px]">✓</span>}
                    </div>
                    <span className={`flex-1 text-sm ${task.completed ? "line-through text-slate-600" : "text-slate-200"}`}>
                      {task.text}
                    </span>
                    <span className={`text-[10px] px-2 py-1 rounded-full flex-shrink-0 ${
                      task.priority === "high" ? "bg-red-500/15 text-red-400 border border-red-500/20" :
                      task.priority === "medium" ? "bg-amber-500/15 text-amber-400 border border-amber-500/20" :
                      "bg-[#1e2a45] text-slate-500"
                    }`}>
                      {task.priority === "high" ? "高" : task.priority === "medium" ? "中" : "低"}
                    </span>
                  </div>
                ))}
              </div>
              <button className="w-full mt-2 py-2.5 rounded-xl border border-dashed border-[#1e2a45] text-xs text-slate-600 hover:text-slate-400 hover:border-[#2d3a5c] transition-colors">
                + 添加任务
              </button>
            </div>
          </div>
        )}

        {/* ── Report ── */}
        {activeTab === "report" && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {/* Stats */}
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#0f1629] border border-[#1e2a45]">
              <div className="text-center">
                <p className="text-2xl font-bold text-[#00d4ff]">{overallProgress}%</p>
                <p className="text-[10px] text-slate-500 mt-0.5">今日完成</p>
              </div>
              <div className="w-px h-10 bg-[#1e2a45]" />
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-200">{totalDone}<span className="text-slate-700 text-base">/{totalItems}</span></p>
                <p className="text-[10px] text-slate-500 mt-0.5">完成数</p>
              </div>
              <div className="w-px h-10 bg-[#1e2a45]" />
              <div className="text-center">
                <p className="text-2xl font-bold text-orange-400">{streak}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">连续天</p>
              </div>
              <div className="w-px h-10 bg-[#1e2a45]" />
              <div className="flex-1">
                <p className="text-[10px] text-slate-500 mb-1.5">本周趋势</p>
                <MiniBarChart data={WEEK_PROGRESS} />
              </div>
            </div>

            {/* Cards */}
            {REPORT_CARDS.map((card, i) => {
              const [open, setOpen] = useState(true);
              return (
                <div key={i} className="rounded-2xl overflow-hidden border animate-fade-up" style={{ background: card.bg, borderColor: card.border, animationDelay: `${i * 80}ms` }}>
                  <button className="w-full flex items-center justify-between p-4 cursor-pointer" onClick={() => setOpen(o => !o)}>
                    <div className="flex items-center gap-3">
                      <span className="text-base" style={{ color: card.color }}>{card.icon}</span>
                      <h3 className="text-sm font-semibold text-slate-100">{card.title}</h3>
                    </div>
                    <span className="text-slate-500 text-xs transition-transform" style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}>▼</span>
                  </button>
                  {open && (
                    <div className="px-4 pb-4 space-y-2">
                      {card.items.map((item, j) => (
                        <div key={j} className="flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
                          <span className="mt-0.5 flex-shrink-0" style={{ color: card.color }}>·</span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Export */}
            <button className="w-full py-3 rounded-xl border border-[#1e2a45] text-sm text-slate-500 hover:text-[#00d4ff] hover:border-[#00d4ff]/30 transition-all flex items-center justify-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              导出报告为 PDF
            </button>
          </div>
        )}

        {/* ── Settings ── */}
        {activeTab === "settings" && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-200 mb-4">设置</h2>
            {[
              { label: "时间节点提醒", desc: "关键时间发送通知提醒", enabled: true },
              { label: "每日报告推送", desc: "自动生成并推送日报", enabled: true },
              { label: "盲点分析", desc: "开启行为模式识别", enabled: true },
              { label: "深夜模式", desc: "23:00 后自动切换界面", enabled: false },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-[#0f1629] border border-[#1e2a45]">
                <div>
                  <p className="text-sm text-slate-200">{item.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                </div>
                <div className={`w-10 h-5 rounded-full relative cursor-pointer transition-colors ${item.enabled ? "bg-[#00d4ff]/30" : "bg-[#1e2a45]"}`}>
                  <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${item.enabled ? "left-5" : "left-0.5"}`} />
                </div>
              </div>
            ))}

            <div className="pt-3 space-y-3">
              <div className="p-4 rounded-xl bg-[#0f1629] border border-[#1e2a45]">
                <p className="text-xs text-slate-500 mb-2">Gemini API Key</p>
                <input
                  type="password"
                  placeholder="sk-xxxxxxxxxxxxxxxx"
                  className="w-full bg-[#0a0f1e] border border-[#1e2a45] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-700 outline-none focus:border-[#00d4ff]/40 transition-colors"
                />
                <p className="text-[10px] text-slate-700 mt-1.5">密钥仅本地存储，不传输至第三方</p>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1629] border border-[#1e2a45]">
                <p className="text-xs text-slate-500 mb-2">部署平台</p>
                <div className="flex gap-2">
                  {["Vercel", "Netlify", "Railway"].map((p, i) => (
                    <button key={i} className="flex-1 py-2 rounded-lg bg-[#0a0f1e] border border-[#1e2a45] text-xs text-slate-500 hover:text-[#00d4ff] hover:border-[#00d4ff]/30 transition-colors">
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ══ RIGHT PANEL ═══════════════════════════════════════════════════════ */}
      <aside className="w-60 flex-shrink-0 flex flex-col bg-[#080d1a] border-l border-[#1e2a45]/60 overflow-y-auto">
        <div className="p-4 space-y-5">

          {/* Live Schedule */}
          <div>
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-widest mb-3 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00d4ff] animate-glow-pulse" />
              实时时间表
            </h3>
            <div className="space-y-0.5">
              {schedule.map(block => {
                const now = isCurrentBlock(block);
                return (
                  <div
                    key={block.id}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-all ${
                      now ? "bg-[#00d4ff]/8 border border-[#00d4ff]/20" : block.completed ? "opacity-40" : ""
                    }`}
                  >
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      now ? "bg-[#00d4ff]" : block.completed ? "bg-emerald-500" : "bg-[#2d3a5c]"
                    }`} />
                    <p className={`flex-1 truncate ${
                      now ? "text-[#00d4ff]/90 font-medium" :
                      block.completed ? "text-slate-600 line-through" : "text-slate-400"
                    }`}>
                      {block.label}
                    </p>
                    <span className={`font-mono flex-shrink-0 ${now ? "text-[#00d4ff] text-[10px]" : "text-slate-700 text-[10px]"}`}>
                      {block.start}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#1e2a45]/60" />

          {/* Task List */}
          <div>
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-widest mb-3">任务清单</h3>
            <div className="flex items-center gap-3 mb-3">
              <ProgressRing value={Math.round((tasksDone / tasks.length) * 100)} size={52} />
              <div>
                <p className="text-lg font-bold text-slate-100">{tasksDone}<span className="text-slate-700 text-sm">/{tasks.length}</span></p>
                <p className="text-[10px] text-slate-500">已完成</p>
              </div>
            </div>
            <div className="space-y-1.5">
              {tasks.map(task => (
                <div key={task.id} className="flex items-center gap-2">
                  <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${
                    task.completed ? "bg-emerald-500/20 border-emerald-500/40" : "border-[#2d3a5c]"
                  }`}>
                    {task.completed && <span className="text-emerald-400 text-[8px]">✓</span>}
                  </div>
                  <span className={`text-xs flex-1 truncate ${task.completed ? "line-through text-slate-700" : "text-slate-400"}`}>
                    {task.text}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#1e2a45]/60" />

          {/* Mood Tracker */}
          <div>
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-widest mb-3">心情追踪</h3>
            <div className="flex justify-between items-end mb-2">
              {(["great", "good", "okay", "low", "struggling"] as Mood[]).map(m => (
                <button
                  key={m}
                  onClick={() => setMood(m)}
                  className={`flex flex-col items-center gap-1 transition-transform ${mood === m ? "scale-110" : "opacity-50"}`}
                >
                  <span className="text-base">{MOOD_EMOJIS[m]}</span>
                  <span className="text-[9px] text-slate-600">{MOOD_LABELS[m]}</span>
                </button>
              ))}
            </div>
            <div className="h-1 bg-[#1e2a45] rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-[#00d4ff] to-purple-500 rounded-full" style={{ width: "65%" }} />
            </div>
            <p className="text-[10px] text-slate-700 mt-1 text-right">本周平均 · 良好</p>
          </div>

          <div className="border-t border-[#1e2a45]/60" />

          {/* Weekly Progress */}
          <div>
            <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-widest mb-3">本周完成率</h3>
            <MiniBarChart data={WEEK_PROGRESS} />
            <div className="mt-2 flex items-center gap-2 p-2 rounded-lg bg-[#0f1629] border border-[#1e2a45]">
              <span className="text-xs text-[#00d4ff] font-medium">
                {Math.round(WEEK_PROGRESS.slice(0, 4).reduce((a, d) => a + d.progress, 0) / 4)}%
              </span>
              <span className="text-[10px] text-slate-600">本周均分</span>
              <div className="ml-auto">
                <span className="text-[10px] text-emerald-400">↑ +8%</span>
              </div>
            </div>
          </div>

        </div>
      </aside>

      {/* ══ MOBILE BOTTOM NAV ══════════════════════════════════════════════════ */}
      <div className="hidden max-md:flex fixed bottom-0 left-0 right-0 h-16 bg-[#080d1a]/95 backdrop-blur-xl border-t border-[#1e2a45]/80 z-50 px-4 justify-around items-center pb-1">
        {([
          { id: "home" as Tab, label: "主页", icon: "◈" },
          { id: "plan" as Tab, label: "计划", icon: "◇" },
          { id: "report" as Tab, label: "报告", icon: "○" },
          { id: "settings" as Tab, label: "设置", icon: "△" },
        ]).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition-all ${
              activeTab === tab.id ? "text-[#00d4ff]" : "text-slate-600"
            }`}
          >
            <span className="text-sm">{tab.icon}</span>
            <span className="text-[9px]">{tab.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
