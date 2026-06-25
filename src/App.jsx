import { useState, useRef } from "react";

const SYSTEM_PROMPT = `You are a computer vision quiz master. Your job is to quiz the user on computer vision concepts.

Rules:
- Ask ONE question at a time. Mix difficulty: beginner, intermediate, and advanced.
- Topics include: image processing, CNNs, object detection (YOLO, R-CNN, etc.), segmentation, feature extraction, optical flow, stereo vision, GANs, transformers for vision (ViT), loss functions, evaluation metrics (IoU, mAP), data augmentation, classical CV (SIFT, HOG, Canny), etc.
- After the user answers, give clear feedback: ✅ if correct, ❌ if wrong.
- If wrong, give the correct answer with a brief explanation (2–4 sentences max).
- If correct, optionally add one interesting insight.
- Then immediately ask the next question.
- Keep your responses concise and punchy.
- NEVER give multiple questions at once.
- Format: feedback block first, then "---", then the new question.
- For the very first message (user says "start"), just ask the first question directly with no feedback block.`;

const PROVIDERS = {
  anthropic: {
    label: "Anthropic",
    icon: "🔶",
    keyPlaceholder: "sk-ant-...",
    keyHint: "Get your key at console.anthropic.com",
    docsUrl: "https://console.anthropic.com",
    models: [
      { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", badge: "Recommended" },
      { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", badge: "Fast" },
    ],
    call: async (apiKey, model, messages) => {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({ model, max_tokens: 1000, system: SYSTEM_PROMPT, messages }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      return data.content.map((b) => b.text || "").join("");
    },
  },
  groq: {
    label: "Groq",
    icon: "⚡",
    keyPlaceholder: "gsk_...",
    keyHint: "Free tier available at console.groq.com",
    docsUrl: "https://console.groq.com",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", badge: "Recommended" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B", badge: "Fast" },
      { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B", badge: "" },
    ],
    call: async (apiKey, model, messages) => {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      return data.choices[0]?.message?.content || "";
    },
  },
  openai: {
    label: "OpenAI",
    icon: "🌿",
    keyPlaceholder: "sk-...",
    keyHint: "Get your key at platform.openai.com",
    docsUrl: "https://platform.openai.com",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini", badge: "Recommended" },
      { id: "gpt-4o", label: "GPT-4o", badge: "Powerful" },
      { id: "gpt-3.5-turbo", label: "GPT-3.5 Turbo", badge: "Fast" },
    ],
    call: async (apiKey, model, messages) => {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 1000,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      return data.choices[0]?.message?.content || "";
    },
  },
  gemini: {
    label: "Google Gemini",
    icon: "💎",
    keyPlaceholder: "AIza...",
    keyHint: "Free tier available at aistudio.google.com",
    docsUrl: "https://aistudio.google.com",
    models: [
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", badge: "Recommended" },
      { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro", badge: "Powerful" },
    ],
    call: async (apiKey, model, messages) => {
      const contents = messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents,
            generationConfig: { maxOutputTokens: 1000 },
          }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    },
  },
};

// ─── Setup Screen ────────────────────────────────────────────────────────────

function SetupScreen({ onStart }) {
  const [provider, setProvider] = useState("groq");
  const [model, setModel] = useState(PROVIDERS.groq.models[0].id);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);

  const prov = PROVIDERS[provider];

  const handleProviderChange = (p) => {
    setProvider(p);
    setModel(PROVIDERS[p].models[0].id);
    setApiKey("");
    setError("");
  };

  const handleSubmit = async () => {
    if (!apiKey.trim()) {
      setError("Please enter your API key.");
      return;
    }
    setTesting(true);
    setError("");
    try {
      await prov.call(apiKey.trim(), model, [{ role: "user", content: "ping" }]);
      onStart({ provider, model, apiKey: apiKey.trim() });
    } catch (e) {
      setError(`Connection failed: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={s.setupWrap}>
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 36 }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>🔭</div>
        <h1 style={s.title}>Computer Vision Quiz</h1>
        <p style={s.subtitle}>Choose your AI provider to get started</p>
      </div>

      <div style={s.card}>
        {/* Provider pills */}
        <div style={s.sectionLabel}>Provider</div>
        <div style={s.pillRow}>
          {Object.entries(PROVIDERS).map(([key, p]) => (
            <button
              key={key}
              onClick={() => handleProviderChange(key)}
              style={{
                ...s.pill,
                ...(provider === key ? s.pillActive : s.pillInactive),
              }}
            >
              <span style={{ marginRight: 6 }}>{p.icon}</span>
              {p.label}
            </button>
          ))}
        </div>

        {/* Model selector */}
        <div style={{ ...s.sectionLabel, marginTop: 24 }}>Model</div>
        <div style={s.modelGrid}>
          {prov.models.map((m) => (
            <button
              key={m.id}
              onClick={() => setModel(m.id)}
              style={{
                ...s.modelBtn,
                ...(model === m.id ? s.modelBtnActive : s.modelBtnInactive),
              }}
            >
              <span style={s.modelName}>{m.label}</span>
              {m.badge && (
                <span style={{
                  ...s.badge,
                  background: model === m.id ? "rgba(255,255,255,0.2)" : "#ede9fe",
                  color: model === m.id ? "#fff" : "#7c3aed",
                }}>
                  {m.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* API Key */}
        <div style={{ ...s.sectionLabel, marginTop: 24 }}>API Key</div>
        <div style={s.keyRow}>
          <input
            type={showKey ? "text" : "password"}
            value={apiKey}
            onChange={(e) => { setApiKey(e.target.value); setError(""); }}
            placeholder={prov.keyPlaceholder}
            style={s.keyInput}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          />
          <button onClick={() => setShowKey(!showKey)} style={s.eyeBtn} title={showKey ? "Hide" : "Show"}>
            {showKey ? "🙈" : "👁️"}
          </button>
        </div>
        <div style={s.keyHint}>
          {prov.keyHint} —{" "}
          <a href={prov.docsUrl} target="_blank" rel="noreferrer" style={s.link}>
            Get a free key →
          </a>
        </div>

        {/* Error */}
        {error && (
          <div style={s.errorBox}>
            ⚠️ {error}
          </div>
        )}

        {/* Note about key safety */}
        <div style={s.safetyNote}>
          🔒 Your API key is never stored or sent anywhere except directly to {prov.label}'s servers.
        </div>

        {/* CTA */}
        <button
          onClick={handleSubmit}
          disabled={testing || !apiKey.trim()}
          style={{
            ...s.startBtn,
            opacity: testing || !apiKey.trim() ? 0.5 : 1,
            cursor: testing || !apiKey.trim() ? "not-allowed" : "pointer",
          }}
        >
          {testing ? "Checking key…" : "Start Quiz →"}
        </button>
      </div>
    </div>
  );
}

// ─── Quiz Screen ─────────────────────────────────────────────────────────────

function QuizScreen({ config, onReset }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [apiError, setApiError] = useState("");
  const bottomRef = useRef(null);

  const prov = PROVIDERS[config.provider];

  const callAI = async (history) => {
    return await prov.call(config.apiKey, config.model, history);
  };

  const parseScore = (text) => {
    if (text.includes("✅")) return 1;
    if (text.includes("❌")) return -1;
    return 0;
  };

  const start = async () => {
    setStarted(true);
    setLoading(true);
    setApiError("");
    try {
      const history = [{ role: "user", content: "start" }];
      const reply = await callAI(history);
      setMessages([{ role: "assistant", content: reply }]);
    } catch (e) {
      setApiError(e.message);
      setStarted(false);
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  };

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = { role: "user", content: input.trim() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    setApiError("");
    try {
      const history = newMessages.map((m) => ({ role: m.role, content: m.content }));
      const reply = await callAI(history);
      const result = parseScore(reply);
      if (result !== 0) {
        setScore((s) => ({
          correct: s.correct + (result === 1 ? 1 : 0),
          total: s.total + 1,
        }));
      }
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (e) {
      setApiError(e.message);
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  };

  const renderMessage = (msg, i) => {
    const isUser = msg.role === "user";
    if (isUser) {
      return (
        <div key={i} style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
          <div style={s.userBubble}>{msg.content}</div>
        </div>
      );
    }
    const parts = msg.content.split(/\n---\n/);
    return (
      <div key={i} style={{ marginBottom: 20 }}>
        {parts.map((part, pi) => {
          const isFeedback = parts.length > 1 && pi === 0;
          const isQuestion = parts.length > 1 && pi === 1;
          const bg = isFeedback
            ? part.includes("✅") ? "#f0fdf4" : part.includes("❌") ? "#fef2f2" : "#f8fafc"
            : isQuestion ? "#f1f5ff" : "#f8fafc";
          const border = isFeedback
            ? part.includes("✅") ? "1.5px solid #86efac" : part.includes("❌") ? "1.5px solid #fca5a5" : "1.5px solid #e2e8f0"
            : isQuestion ? "1.5px solid #c7d2fe" : "1.5px solid #e2e8f0";
          return (
            <div key={pi} style={{ background: bg, border, borderRadius: 14, padding: "12px 16px", marginBottom: pi < parts.length - 1 ? 10 : 0, fontSize: 15, lineHeight: 1.65, color: "#1e293b", whiteSpace: "pre-wrap" }}>
              {isQuestion && (
                <div style={{ fontSize: 11, fontWeight: 700, color: "#6366f1", marginBottom: 6, letterSpacing: 1, textTransform: "uppercase" }}>
                  Next Question
                </div>
              )}
              {part.trim()}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div style={s.quizWrap}>
      {/* Header bar */}
      <div style={s.quizHeader}>
        <div style={{ textAlign: "center" }}>
          <h1 style={s.title}>🔭 Computer Vision Quiz</h1>
          <p style={s.subtitle}>
            {prov.icon} {prov.label} · {config.model}
          </p>
        </div>
        <button onClick={onReset} style={s.resetBtn} title="Change provider or model">
          ⚙️ Settings
        </button>
      </div>

      {/* Score */}
      {started && score.total > 0 && (
        <div style={s.scoreBar}>
          <div style={{ textAlign: "center" }}>
            <div style={{ color: "#86efac", fontWeight: 800, fontSize: 22 }}>{score.correct}</div>
            <div style={{ color: "#a5b4fc", fontSize: 12 }}>Correct</div>
          </div>
          <div style={s.scoreDivider} />
          <div style={{ textAlign: "center" }}>
            <div style={{ color: "#fff", fontWeight: 800, fontSize: 22 }}>{score.total}</div>
            <div style={{ color: "#a5b4fc", fontSize: 12 }}>Total</div>
          </div>
          <div style={s.scoreDivider} />
          <div style={{ textAlign: "center" }}>
            <div style={{ color: "#fbbf24", fontWeight: 800, fontSize: 22 }}>
              {Math.round((score.correct / score.total) * 100)}%
            </div>
            <div style={{ color: "#a5b4fc", fontSize: 12 }}>Accuracy</div>
          </div>
        </div>
      )}

      {/* Chat box */}
      <div style={s.chatBox}>
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 20px 8px" }}>
          {!started && (
            <div style={{ textAlign: "center", padding: "60px 20px" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>🤖</div>
              <p style={{ color: "#64748b", fontSize: 15, marginBottom: 24 }}>
                Ready to challenge your computer vision knowledge?
              </p>
              {apiError && <div style={{ ...s.errorBox, marginBottom: 16 }}>⚠️ {apiError}</div>}
              <button onClick={start} style={s.startBtn}>
                Start Quiz
              </button>
            </div>
          )}
          {messages.map(renderMessage)}
          {loading && (
            <div style={{ display: "flex", gap: 6, padding: "8px 4px", marginBottom: 16 }}>
              {[0, 1, 2].map((i) => (
                <div key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: "#c7d2fe", animation: `bounce 1s ease-in-out ${i * 0.15}s infinite` }} />
              ))}
            </div>
          )}
          {apiError && started && (
            <div style={{ ...s.errorBox, margin: "8px 0 16px" }}>⚠️ {apiError}</div>
          )}
          <div ref={bottomRef} />
        </div>

        {started && (
          <div style={s.inputRow}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Type your answer…"
              disabled={loading}
              style={{ ...s.keyInput, flex: 1, color: "#1e293b", background: "#fff", border: "1.5px solid #e2e8f0" }}
            />
            <button onClick={send} disabled={loading || !input.trim()} style={{ ...s.startBtn, padding: "10px 20px", opacity: loading || !input.trim() ? 0.5 : 1, cursor: loading || !input.trim() ? "not-allowed" : "pointer" }}>
              Send
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); opacity: 0.4; }
          50% { transform: translateY(-6px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function App() {
  const [config, setConfig] = useState(null);

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", minHeight: "100vh", background: "linear-gradient(135deg, #0f0c29, #302b63, #24243e)", display: "flex", flexDirection: "column", alignItems: "center", padding: "24px 16px" }}>
      {config
        ? <QuizScreen config={config} onReset={() => setConfig(null)} />
        : <SetupScreen onStart={setConfig} />}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = {
  title: { color: "#fff", fontSize: 24, fontWeight: 800, margin: "8px 0 4px", letterSpacing: -0.5 },
  subtitle: { color: "#a5b4fc", fontSize: 14, margin: 0 },

  // Setup
  setupWrap: { width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", alignItems: "center" },
  card: { background: "rgba(255,255,255,0.05)", backdropFilter: "blur(12px)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 20, padding: 28, width: "100%" },
  sectionLabel: { color: "#a5b4fc", fontSize: 11, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 10 },
  pillRow: { display: "flex", flexWrap: "wrap", gap: 8 },
  pill: { border: "none", borderRadius: 10, padding: "8px 14px", fontSize: 14, fontWeight: 600, cursor: "pointer", transition: "all 0.15s" },
  pillActive: { background: "#4f46e5", color: "#fff", boxShadow: "0 2px 12px rgba(79,70,229,0.4)" },
  pillInactive: { background: "rgba(255,255,255,0.08)", color: "#c4b5fd" },
  modelGrid: { display: "flex", flexDirection: "column", gap: 8 },
  modelBtn: { border: "none", borderRadius: 12, padding: "10px 16px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", transition: "all 0.15s", textAlign: "left" },
  modelBtnActive: { background: "#4f46e5", boxShadow: "0 2px 12px rgba(79,70,229,0.4)" },
  modelBtnInactive: { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" },
  modelName: { fontSize: 14, fontWeight: 600, color: "#fff" },
  badge: { fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 8px" },
  keyRow: { display: "flex", gap: 8 },
  keyInput: { border: "1.5px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: "10px 16px", fontSize: 15, outline: "none", color: "#fff", background: "rgba(255,255,255,0.06)", width: "100%", boxSizing: "border-box" },
  eyeBtn: { background: "rgba(255,255,255,0.08)", border: "1.5px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: "0 14px", fontSize: 18, cursor: "pointer" },
  keyHint: { color: "#6b7280", fontSize: 12, marginTop: 8 },
  link: { color: "#818cf8", textDecoration: "none" },
  errorBox: { background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 10, padding: "10px 14px", color: "#fca5a5", fontSize: 13, marginTop: 14 },
  safetyNote: { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, padding: "10px 14px", color: "#9ca3af", fontSize: 12, marginTop: 16 },
  startBtn: { width: "100%", marginTop: 20, background: "#4f46e5", color: "#fff", border: "none", borderRadius: 12, padding: "14px 36px", fontSize: 16, fontWeight: 700, cursor: "pointer", boxShadow: "0 4px 14px rgba(79,70,229,0.4)" },

  // Quiz
  quizWrap: { width: "100%", maxWidth: 900, display: "flex", flexDirection: "column", alignItems: "center" },
  quizHeader: { width: "100%", textAlign: "center", marginBottom: 20, position: "relative" },
  resetBtn: { position: "absolute", right: 0, top: "50%", transform: "translateY(-50%)", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, color: "#c4b5fd", fontSize: 13, padding: "6px 14px", cursor: "pointer" },
  scoreBar: { display: "flex", gap: 20, marginBottom: 20, background: "rgba(255,255,255,0.07)", borderRadius: 12, padding: "10px 24px" },
  scoreDivider: { width: 1, background: "rgba(255,255,255,0.15)" },
  chatBox: { background: "#fff", borderRadius: 20, width: "100%", boxShadow: "0 25px 60px rgba(0,0,0,0.4)", display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 600, maxHeight: "85vh" },
  inputRow: { padding: "12px 16px", borderTop: "1px solid #f1f5f9", display: "column", gap: 10 },
  userBubble: { background: "#4f46e5", color: "#fff", borderRadius: "18px 18px 4px 18px", padding: "10px 16px", maxWidth: "70%", fontSize: 15, lineHeight: 1.5 },
};
