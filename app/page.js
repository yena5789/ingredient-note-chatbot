"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";
import { getSourceType, parseAnswer, usedSourceTypes } from "../lib/citations";

const SESSION_KEY = "ingredient-chat-session-id";
const FAVORITES_KEY = "ingredient-chat-favorites";
const NAME_KEY = "ingredient-chat-username";
const TONE_KEY = "ingredient-chat-tone";

// 서버로 함께 보내는 최근 대화 수 (요청이 무거워지지 않게 제한)
const HISTORY_LIMIT = 12;
// 입력 길이 제한 (서버에서도 같은 취지로 검사합니다)
const MAX_INPUT = 600;

const WELCOME_MESSAGE = {
  id: "welcome",
  role: "assistant",
  content:
    "안녕하세요, 성분노트예요 🌿 이렇게 물어보셔도 돼요.\n· 성분이 궁금하면 → 나이아신아마이드 효과가 뭔가요?\n· 피부 고민이 있으면 → 지성 피부에 트러블이 자주 나요\n답변마다 어떤 근거에 기반한 설명인지 표시해 드려요.",
};

const SUGGESTIONS = [
  "나이아신아마이드 효과랑 주의할 점 알려줘",
  "지성 피부에 트러블이 자주 나요, 어떤 성분이 좋을까요?",
  "레티놀 자극이 부담스러워요, 대체 성분 있을까요?",
];

const ERROR_MESSAGES = {
  no_api_key: "서버에 Gemini API 키가 설정되어 있지 않아요. 운영 설정을 확인해 주세요.",
  quota: "지금 요청이 몰려 답변을 만들지 못했어요. 1~2분 뒤 다시 시도해 주세요.",
  input: "질문을 다시 확인해 주세요.",
  network: "네트워크가 끊겼어요. 연결을 확인하고 다시 시도해 주세요.",
  server: "답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.",
};

function makeId(prefix = "msg") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getOrCreateSessionId() {
  if (typeof window === "undefined") return null;
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = makeId("session");
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function SourceBadge({ typeKey }) {
  const type = getSourceType(typeKey);
  if (!type) return <span className="src-badge src-unknown">{typeKey}</span>;
  return (
    <span className={`src-badge src-${type.tone}`} title={type.description}>
      {type.title}
    </span>
  );
}

function AnswerBody({ text }) {
  const segments = useMemo(() => parseAnswer(text), [text]);
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "source" ? (
          <SourceBadge key={`src-${index}`} typeKey={segment.key} />
        ) : (
          <span key={`txt-${index}`}>{segment.value}</span>
        )
      )}
    </>
  );
}

function AnswerMeta({ message }) {
  const sources = useMemo(
    () => usedSourceTypes(message.content),
    [message.content]
  );

  return (
    <div className="answer-meta">
      {sources.length > 0 && (
        <div className="answer-sources">
          <span className="answer-meta-label">근거</span>
          {sources.map((type) => (
            <span key={type.key} className={`src-chip src-${type.tone}`}>
              {type.title}
            </span>
          ))}
        </div>
      )}
      {message.guard?.triggered && (
        <p className="guard-note">
          🛡️ {message.guard.note || "검토 기준에 맞게 표현을 조정했어요."}
        </p>
      )}
      <p className="disclaimer">
        {message.disclaimer ||
          "일반 정보이며 개인 상태에 따라 다릅니다. 복용 중인 약이 있으면 약사·의사와 상담하세요."}
      </p>
    </div>
  );
}

export default function Home() {
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [userName, setUserName] = useState("");
  const [tone, setTone] = useState("friendly");
  const [showSettings, setShowSettings] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [sessionId, setSessionId] = useState(null);

  const sendingRef = useRef(false);
  const listRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    setUserName(localStorage.getItem(NAME_KEY) || "");
    setTone(localStorage.getItem(TONE_KEY) || "friendly");

    try {
      const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
      setFavorites(Array.isArray(saved) ? saved : []);
    } catch {
      setFavorites([]);
    }

    setFavoritesLoaded(true);
    setSessionId(getOrCreateSessionId());
  }, []);

  useEffect(() => {
    // 초기 로드가 끝난 뒤부터만 저장 (빈 배열로 덮어쓰는 것 방지)
    if (!favoritesLoaded) return;
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites, favoritesLoaded]);

  // 새 메시지가 생기면 대화 영역만 아래로 내립니다.
  // (window를 스크롤하지 않아 모바일에서 키보드가 올라올 때 화면이 튀지 않습니다)
  useEffect(() => {
    const box = listRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, loading]);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [input, resizeTextarea]);

  const saveSettings = (name, toneValue) => {
    localStorage.setItem(NAME_KEY, name);
    localStorage.setItem(TONE_KEY, toneValue);
  };

  const loadHistory = async () => {
    if (!isSupabaseConfigured || !sessionId) return;
    const { data, error } = await supabase
      .from("chat_logs")
      .select("role, content, created_at")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) return;

    const restored = data
      .filter((row) => row && typeof row.content === "string")
      .map((row) => ({
        id: makeId("history"),
        role: row.role === "assistant" ? "assistant" : "user",
        content: row.content,
      }));

    if (restored.length > 0) {
      setMessages([WELCOME_MESSAGE, ...restored]);
    }
  };

  const saveLog = async (role, content) => {
    if (!isSupabaseConfigured || !sessionId) return;
    try {
      await supabase.from("chat_logs").insert({
        session_id: sessionId,
        role,
        content,
      });
    } catch (err) {
      // 저장 실패가 대화를 막지 않도록 조용히 넘깁니다.
      console.warn("chat_logs 저장 실패:", err?.message || err);
    }
  };

  const isFavorited = (content) => favorites.some((f) => f.answer === content);

  const toggleFavorite = (messageId) => {
    const index = messages.findIndex((m) => m.id === messageId);
    const msg = messages[index];
    if (!msg || msg.role !== "assistant") return;

    if (isFavorited(msg.content)) {
      setFavorites((prev) => prev.filter((f) => f.answer !== msg.content));
      return;
    }

    const prevMsg = messages[index - 1];
    const question = prevMsg && prevMsg.role === "user" ? prevMsg.content : "";

    setFavorites((prev) => [
      {
        id: makeId("fav"),
        question,
        answer: msg.content,
        savedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const removeFavorite = (id) => {
    setFavorites((prev) => prev.filter((f) => f.id !== id));
  };

  const send = useCallback(
    async (rawText, options = {}) => {
      const text = rawText.trim();
      if (!text || sendingRef.current) return;
      if (text.length > MAX_INPUT) {
        setMessages((prev) => [
          ...prev.filter((m) => m.role !== "error"),
          {
            id: makeId("error"),
            role: "error",
            content: `질문이 너무 길어요. ${MAX_INPUT}자 안으로 줄여 주세요.`,
            kind: "input",
          },
        ]);
        return;
      }

      sendingRef.current = true;
      setLoading(true);

      const userMessage = { id: makeId("user"), role: "user", content: text };

      // 실패한 오류 카드는 지우고, 재시도라면 방금 실패한 질문은 다시 붙이지 않습니다.
      const base = messages.filter((m) => m.role !== "error");
      const last = base[base.length - 1];
      const reused = options.isRetry && last?.role === "user" && last.content === text;
      const trimmed = reused ? base.slice(0, -1) : base;

      const history = [...trimmed, userMessage]
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-HISTORY_LIMIT)
        .map(({ role, content }) => ({ role, content }));

      setMessages([...trimmed, userMessage]);
      setInput("");
      saveLog("user", text);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history, userName, tone }),
        });

        const data = await res.json().catch(() => null);

        if (!res.ok || !data || typeof data.reply !== "string" || !data.reply.trim()) {
          const error = new Error(data?.error || "request failed");
          error.code = data?.code || (res.status === 429 ? "quota" : "server");
          throw error;
        }

        setMessages((prev) => [
          ...prev,
          {
            id: makeId("assistant"),
            role: "assistant",
            content: data.reply,
            guard: data.guard,
            disclaimer: data.disclaimer,
          },
        ]);
        saveLog("assistant", data.reply);
      } catch (err) {
        const code =
          err?.code === "quota" || err?.code === "no_api_key" || err?.code === "input"
            ? err.code
            : err?.name === "TypeError"
              ? "network"
              : "server";

        setMessages((prev) => [
          ...prev,
          {
            id: makeId("error"),
            role: "error",
            content: ERROR_MESSAGES[code] || ERROR_MESSAGES.server,
            kind: code,
            retryText: code === "input" ? "" : text,
          },
        ]);
      } finally {
        sendingRef.current = false;
        setLoading(false);
      }
    },
    [messages, tone, userName]
  );

  const sendMessage = () => {
    send(input);
  };

  const handleKeyDown = (e) => {
    // 한글 입력 중(조합 중)의 Enter는 전송하지 않습니다.
    if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const retry = (text) => {
    if (text) send(text, { isRetry: true });
  };

  const inputTooLong = input.length > MAX_INPUT;
  const canSend = !loading && input.trim().length > 0 && !inputTooLong;

  return (
    <main className="chat-container">
      <header className="chat-header">
        <div>
          <h1>🌿 성분노트</h1>
          <p className="subtitle">약사 지식 기반 성분 정보 챗봇 · 근거 유형 표시</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="settings-btn"
            aria-expanded={showFavorites}
            onClick={() => {
              setShowFavorites((s) => !s);
              setShowSettings(false);
            }}
          >
            ⭐ 즐겨찾기{favorites.length > 0 ? ` (${favorites.length})` : ""}
          </button>
          <button
            type="button"
            className="settings-btn"
            aria-expanded={showSettings}
            onClick={() => {
              setShowSettings((s) => !s);
              setShowFavorites(false);
            }}
          >
            ⚙️ 설정
          </button>
        </div>
      </header>

      {showSettings && (
        <div className="settings-panel">
          <label>
            이름
            <input
              value={userName}
              maxLength={20}
              onChange={(e) => {
                setUserName(e.target.value);
                saveSettings(e.target.value, tone);
              }}
              placeholder="이름을 입력하세요 (선택)"
            />
          </label>
          <label>
            말투
            <select
              value={tone}
              onChange={(e) => {
                setTone(e.target.value);
                saveSettings(userName, e.target.value);
              }}
            >
              <option value="friendly">친근하게</option>
              <option value="professional">전문적으로</option>
            </select>
          </label>
          {isSupabaseConfigured ? (
            <button type="button" className="load-btn" onClick={loadHistory}>
              📜 이전 대화 불러오기
            </button>
          ) : (
            <p className="notice">
              Supabase가 설정되지 않아 대화가 저장되지 않아요. (.env.local 확인)
            </p>
          )}
          <p className="notice info">
            답변은 의약품 효능 오인·약사 추천 표현 등 표시광고 기준에 걸리는 문구를
            서버에서 한 번 더 검토합니다.
          </p>
        </div>
      )}

      {showFavorites && (
        <div className="favorites-panel">
          {favorites.length === 0 ? (
            <p className="notice">
              아직 즐겨찾기한 성분이 없어요. 답변 옆의 ☆ 버튼을 눌러 저장해보세요.
            </p>
          ) : (
            favorites.map((f) => (
              <div key={f.id} className="favorite-item">
                <div className="favorite-question">{f.question || "(질문 없음)"}</div>
                <div className="favorite-answer">
                  <AnswerBody text={f.answer} />
                </div>
                <button
                  type="button"
                  className="favorite-remove"
                  onClick={() => removeFavorite(f.id)}
                >
                  삭제
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <div className="chat-messages" ref={listRef} role="log" aria-live="polite">
        {messages.map((m, i) => {
          if (m.role === "error") {
            return (
              <div key={m.id} className="error-card" role="alert">
                <p>⚠️ {m.content}</p>
                {m.retryText && (
                  <button type="button" className="retry-btn" onClick={() => retry(m.retryText)}>
                    다시 시도
                  </button>
                )}
              </div>
            );
          }

          const starred = m.role === "assistant" && isFavorited(m.content);

          return (
            <div key={m.id} className={`message-row ${m.role}`}>
              <div className={`message ${m.role}`}>
                <span className="bubble">
                  {m.role === "assistant" ? <AnswerBody text={m.content} /> : m.content}
                </span>
                {m.role === "assistant" && i !== 0 && (
                  <button
                    type="button"
                    className={`star-btn ${starred ? "starred" : ""}`}
                    onClick={() => toggleFavorite(m.id)}
                    aria-label={starred ? "즐겨찾기에서 빼기" : "즐겨찾기에 저장"}
                    title={starred ? "즐겨찾기에서 빼기" : "즐겨찾기에 저장"}
                  >
                    {starred ? "⭐" : "☆"}
                  </button>
                )}
              </div>
              {m.role === "assistant" && i !== 0 && <AnswerMeta message={m} />}
            </div>
          );
        })}

        {loading && (
          <div className="message-row assistant">
            <div className="message assistant">
              <span className="bubble typing">
                성분 정보를 확인하는 중
                <span className="typing-dots" aria-hidden="true">
                  <span>.</span>
                  <span>.</span>
                  <span>.</span>
                </span>
              </span>
            </div>
          </div>
        )}
      </div>

      {messages.length <= 1 && (
        <div className="suggestion-row">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="suggestion-chip"
              onClick={() => setInput(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <div className="chat-input">
        <div className="input-wrap">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="성분명 또는 피부 고민을 입력하세요 (예: 지성 피부에 좋은 성분 추천해줘)"
            rows={1}
            maxLength={MAX_INPUT + 50}
            aria-label="질문 입력"
          />
          {input.length > MAX_INPUT * 0.7 && (
            <span className={`counter ${inputTooLong ? "over" : ""}`}>
              {input.length}/{MAX_INPUT}
            </span>
          )}
        </div>
        <button type="button" onClick={sendMessage} disabled={!canSend}>
          {loading ? "…" : "전송"}
        </button>
      </div>
    </main>
  );
}
