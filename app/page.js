"use client";

import { useState, useEffect, useRef } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";

const SESSION_KEY = "ingredient-chat-session-id";
const FAVORITES_KEY = "ingredient-chat-favorites";

function getOrCreateSessionId() {
  if (typeof window === "undefined") return null;
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function makeId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `fav-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const WELCOME_MESSAGE = {
  role: "assistant",
  content:
    "안녕! 나는 성분노트야 🌿 이렇게 물어봐도 되고,\n· 성분이 궁금하면 → '나이아신아마이드 효과 알려줘'\n· 피부 고민이 있으면 → '지성 피부에 트러블이 자주 나요, 뭐 쓰면 좋을까?'\n뭐든 편하게 물어봐!",
};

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
  const bottomRef = useRef(null);

  useEffect(() => {
    const savedName = localStorage.getItem("ingredient-chat-username") || "";
    const savedTone = localStorage.getItem("ingredient-chat-tone") || "friendly";
    const savedFavorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    setUserName(savedName);
    setTone(savedTone);
    setFavorites(savedFavorites);
    setFavoritesLoaded(true);
    setSessionId(getOrCreateSessionId());
  }, []);

  useEffect(() => {
    // 초기 로드가 끝난 뒤부터만 저장 (빈 배열로 덮어쓰는 것 방지)
    if (!favoritesLoaded) return;
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites, favoritesLoaded]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const saveSettings = (name, toneValue) => {
    localStorage.setItem("ingredient-chat-username", name);
    localStorage.setItem("ingredient-chat-tone", toneValue);
  };

  const loadHistory = async () => {
    if (!isSupabaseConfigured || !sessionId) return;
    const { data, error } = await supabase
      .from("chat_logs")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (!error && data && data.length > 0) {
      setMessages(data);
    }
  };

  const saveLog = async (role, content) => {
    if (!isSupabaseConfigured || !sessionId) return;
    await supabase.from("chat_logs").insert({
      session_id: sessionId,
      role,
      content,
    });
  };

  const isFavorited = (answerContent) =>
    favorites.some((f) => f.answer === answerContent);

  const toggleFavorite = (index) => {
    const msg = messages[index];
    if (!msg || msg.role !== "assistant") return;

    if (isFavorited(msg.content)) {
      setFavorites((prev) => prev.filter((f) => f.answer !== msg.content));
      return;
    }

    const prevMsg = messages[index - 1];
    const question = prevMsg && prevMsg.role === "user" ? prevMsg.content : "";

    const newFavorite = {
      id: makeId(),
      question,
      answer: msg.content,
      savedAt: new Date().toISOString(),
    };
    setFavorites((prev) => [newFavorite, ...prev]);
  };

  const removeFavorite = (id) => {
    setFavorites((prev) => prev.filter((f) => f.id !== id));
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = { role: "user", content: input.trim() };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    saveLog("user", userMessage.content);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, content }) => ({ role, content })),
          userName,
          tone,
        }),
      });
      const data = await res.json();

      if (data.error) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `⚠️ ${data.error}` },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
        saveLog("assistant", data.reply);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "⚠️ 네트워크 오류가 발생했어요. 다시 시도해줘." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <main className="chat-container">
      <header className="chat-header">
        <div>
          <h1>🌿 성분노트</h1>
          <p className="subtitle">약사 지식 기반 성분 설명 챗봇</p>
        </div>
        <div className="header-actions">
          <button
            className="settings-btn"
            onClick={() => {
              setShowFavorites((s) => !s);
              setShowSettings(false);
            }}
          >
            ⭐ 즐겨찾기{favorites.length > 0 ? ` (${favorites.length})` : ""}
          </button>
          <button
            className="settings-btn"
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
              onChange={(e) => {
                setUserName(e.target.value);
                saveSettings(e.target.value, tone);
              }}
              placeholder="이름을 입력하세요"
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
            <button className="load-btn" onClick={loadHistory}>
              📜 이전 대화 불러오기
            </button>
          ) : (
            <p className="notice">
              Supabase가 설정되지 않아 대화가 저장되지 않아요. (.env.local 확인)
            </p>
          )}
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
                <div className="favorite-answer">{f.answer}</div>
                <button className="favorite-remove" onClick={() => removeFavorite(f.id)}>
                  삭제
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <div className="chat-messages">
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.role}`}>
            <span className="bubble">{m.content}</span>
            {m.role === "assistant" && i !== 0 && (
              <button
                className={`star-btn ${isFavorited(m.content) ? "starred" : ""}`}
                onClick={() => toggleFavorite(i)}
                title="즐겨찾기"
              >
                {isFavorited(m.content) ? "⭐" : "☆"}
              </button>
            )}
          </div>
        ))}
        {loading && (
          <div className="message assistant">
            <span className="bubble typing">답변 작성 중...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="성분명 또는 피부 고민을 입력하세요 (예: 지성 피부에 좋은 성분 추천해줘)"
          rows={1}
        />
        <button onClick={sendMessage} disabled={loading || !input.trim()}>
          전송
        </button>
      </div>
    </main>
  );
}
