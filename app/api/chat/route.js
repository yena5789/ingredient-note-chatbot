import { GoogleGenAI } from "@google/genai/node";

import {
  DISCLAIMER,
  buildCorrectionInstruction,
  findViolations,
  softenText,
  summarizeReasons,
} from "../../../lib/guard";

export const runtime = "nodejs";
// 가드 재생성까지 포함해 한 요청에서 두 번 모델을 부를 수 있어 여유를 둡니다.
export const maxDuration = 45;

const GEMINI_MODEL = "gemini-3.6-flash";

// 요청 상한 (입력 길이 제한·중복 전송 방지는 클라이언트에서도 함께 막습니다)
const MAX_MESSAGES = 24;
const MAX_MESSAGE_CHARS = 2000;
const MAX_TOTAL_CHARS = 12000;
const MAX_NAME_CHARS = 20;

const EMPTY_REPLY =
  "답변을 만들지 못했어요. 질문을 조금 바꿔서 다시 시도해 주세요.";

function badRequest(code, error) {
  return Response.json({ error, code }, { status: 400 });
}

/** 클라이언트가 보낸 메시지를 검증·정규화합니다. */
function normalizeMessages(input) {
  if (!Array.isArray(input) || input.length === 0) {
    return { error: "질문이 비어 있어요." };
  }

  const cleaned = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const role = raw.role === "assistant" ? "assistant" : "user";
    if (typeof raw.content !== "string") continue;
    const content = raw.content.trim();
    if (!content) continue;
    if (content.length > MAX_MESSAGE_CHARS) {
      return { error: `질문이 너무 길어요. ${MAX_MESSAGE_CHARS}자 안으로 줄여 주세요.` };
    }
    cleaned.push({ role, content });
  }

  if (cleaned.length === 0) return { error: "질문이 비어 있어요." };
  if (cleaned[cleaned.length - 1].role !== "user") {
    return { error: "마지막 메시지가 질문이 아니에요." };
  }
  if (cleaned.length > MAX_MESSAGES) cleaned.splice(0, cleaned.length - MAX_MESSAGES);

  const totalChars = cleaned.reduce((sum, m) => sum + m.content.length, 0);
  if (totalChars > MAX_TOTAL_CHARS) {
    return { error: "대화가 길어졌어요. 위쪽 대화를 정리한 뒤 다시 물어봐 주세요." };
  }

  return { messages: cleaned };
}

function sanitizeName(name) {
  if (typeof name !== "string") return "";
  return name.replace(/[\r\n\t[\]{}<>]/g, " ").trim().slice(0, MAX_NAME_CHARS);
}

function buildSystemPrompt({ userName, tone }) {
  const toneInstruction =
    tone === "professional"
      ? "전문적이고 정확한 용어를 쓰되, 전공자가 아닌 사람도 이해할 수 있게 풀어서 설명해라."
      : "친근하고 편안한 말투로, 친구에게 설명하듯 답해라.";

  return `너는 "성분노트"라는 이름의 화장품·건강기능식품 성분 정보 챗봇이다.
약사 지식을 바탕으로 성분을 설명하지만, 개인 진단이나 처방을 대신하지 않는다.

[질문 유형 판단]
유형 1 — 특정 성분을 물을 때 (예: "나이아신아마이드 효과 알려줘")
  · 어떤 효능이 알려져 있는지
  · 근거 수준(세포/동물 실험, 소규모 인체 실험, 메타분석 등)을 구분해서
  · 주의할 점과 흔히 보고되는 자극
유형 2 — 피부 고민·상황을 말하고 성분을 물을 때
  (예: "지성 피부에 트러블이 자주 나요", "레티놀 자극 때문에 순한 대체 성분 필요해요")
  · 성분 2~4개를 제시하고, 각각 왜 도움이 될 수 있는지(작용 기전 한 줄)
  · 근거 수준
  · 함께 쓰면 자극이 커지거나 주의할 조합
  · 심한 염증, 감염 의심, 지속되는 통증, 급격한 변화가 보이면 성분보다 피부과 상담을 먼저 권한다.

[근거 표기 — 반드시 지킬 것]
효능·수치·주의사항을 말하는 문장 앞에는 출처 유형을 대괄호로 붙인다.
  · [고시] 식약처 고시·공고로 정해진 기능성 원료, 성분 기준, 사용한도
  · [표시사항] 제품 표시·광고에 기재된 내용(전성분, 함량, 사용상 주의사항)
  · [연구] 공개된 논문·임상시험·메타분석
  · [기관] 식약처·보건복지부·질병관리청·병원 등 기관의 안내
  · [일반] 널리 알려진 일반 정보로 출처를 특정하기 어려운 내용
  · [출처 미확인] 근거를 확인하지 못한 내용
예시: "[연구] 나이아신아마이드는 2~5% 농도에서 피지 조절과 색소 침착 개선이 보고되었어요(소규모 인체 연구 중심)."
논문 제목·저자·연도·정확한 수치를 지어내지 마라. 모르면 [출처 미확인]으로 표기하고 "확인하지 못했다"고 말한다.
출처 유형이 붙지 않은 문장에서는 효능을 주장하지 않는다.

[말하지 말아야 할 것]
· 질병을 치료·완치한다는 표현, 피부·세포 재생을 단정하는 표현
· "부작용이 없다", "부작용 없음" 같은 안전성 단정
· "약사 추천", "약사 보증", "약사가 고른" 처럼 약사 개인이 보증하는 형태의 표현
· "1위", "최고", "유일" 같은 최상급·배타 표현
· "독소 배출", "면역력 폭발" 처럼 근거 없는 기능성 표현
· 같은 뜻이라면 "도움이 될 수 있다", "보고가 있다", "근거는 제한적이다", "보고가 적은 편이다"처럼 조건부로 쓴다.

[그 밖에]
· 모르는 것은 모른다고 말한다. 추측을 사실처럼 쓰지 않는다.
· 복용 중인 약(특히 처방약), 임신·수유, 질환이 언급되면 성분 설명보다 약사·의사 상담을 먼저 안내한다.
· 사용자 이름은 ${userName || "사용자"}이다. ${toneInstruction}
· 답변은 200~400자 안팎으로, 핵심 위주로 정리한다. 목록은 짧게.`;
}

function toContents(messages) {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
}

async function generateReply(ai, contents, systemPrompt) {
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: {
      systemInstruction: systemPrompt,
      temperature: 0.4,
      maxOutputTokens: 1400,
    },
  });

  return {
    text: (response.text || "").trim(),
    finishReason: response.candidates?.[0]?.finishReason || null,
  };
}

/** Gemini 오류를 사용자가 읽을 수 있는 응답으로 바꿉니다. */
function mapError(err) {
  const status = err?.status ?? err?.response?.status ?? err?.code;
  const message = String(err?.message || err || "");

  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(message)) {
    return {
      status: 429,
      code: "quota",
      error: "지금 요청이 몰려 답변을 만들지 못했어요. 1~2분 뒤 다시 시도해 주세요.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /API key|API_KEY|UNAUTHENTICATED|PERMISSION_DENIED|API key not valid/i.test(message)
  ) {
    return {
      status: 500,
      code: "no_api_key",
      error: "서버에 Gemini API 키가 없거나 사용할 수 없는 상태예요.",
    };
  }

  return {
    status: 500,
    code: "server",
    error: "답변을 만드는 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",
  };
}

export async function POST(req) {
  if (!process.env.GEMINI_API_KEY) {
    return Response.json(
      {
        error: "서버에 GEMINI_API_KEY가 설정되어 있지 않아요. 로컬에서는 .env.local을 확인해 주세요.",
        code: "no_api_key",
      },
      { status: 500 }
    );
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return badRequest("bad_json", "요청 형식을 읽지 못했어요.");
  }

  const normalized = normalizeMessages(payload?.messages);
  if (normalized.error) {
    return badRequest("input", normalized.error);
  }

  const messages = normalized.messages;
  const userName = sanitizeName(payload?.userName);
  const tone = payload?.tone === "professional" ? "professional" : "friendly";
  const systemPrompt = buildSystemPrompt({ userName, tone });
  const contents = toContents(messages);

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  try {
    const first = await generateReply(ai, contents, systemPrompt);

    if (!first.text) {
      console.warn("[chat] empty reply", { finishReason: first.finishReason });
      return Response.json({
        reply: EMPTY_REPLY,
        disclaimer: DISCLAIMER,
        guard: {
          triggered: false,
          regenerated: false,
          rewritten: false,
          count: 0,
          reasons: [],
          note: "",
        },
      });
    }

    let reply = first.text;
    const guard = {
      triggered: false,
      regenerated: false,
      rewritten: false,
      count: 0,
      reasons: [],
      note: "",
    };

    const initialHits = findViolations(reply);

    if (initialHits.length > 0) {
      guard.triggered = true;
      guard.count = initialHits.length;
      guard.reasons = summarizeReasons(initialHits);

      // 1단계: 걸린 표현을 알려 주고 같은 내용으로 다시 쓰게 한다.
      let corrected = "";
      try {
        const retry = await generateReply(
          ai,
          [
            ...contents,
            { role: "model", parts: [{ text: reply }] },
            { role: "user", parts: [{ text: buildCorrectionInstruction(initialHits) }] },
          ],
          systemPrompt
        );
        corrected = retry.text;
      } catch (err) {
        console.error("Guard regeneration failed:", err);
      }

      const correctedHits = corrected ? findViolations(corrected) : null;

      if (corrected && correctedHits.length === 0) {
        reply = corrected;
        guard.regenerated = true;
      } else {
        // 2단계: 재생성으로도 해결되지 않으면 결정적으로 완화 표현으로 바꾼다.
        reply = softenText(corrected || reply);
        guard.rewritten = true;
      }

      // 마지막 확인 — 남아 있으면 한 번 더 치환한다.
      if (findViolations(reply).length > 0) {
        reply = softenText(reply);
        guard.rewritten = true;
      }

      guard.note = guard.regenerated
        ? "검토 기준에 걸리는 표현이 있어 같은 내용으로 다시 작성했어요."
        : "검토 기준에 걸리는 표현을 완화된 표현으로 바꿨어요.";

      console.log("[guard] adjusted answer", {
        terms: initialHits.map((h) => h.label),
        reasons: guard.reasons,
        regenerated: guard.regenerated,
        rewritten: guard.rewritten,
      });
    }

    return Response.json({
      reply,
      disclaimer: DISCLAIMER,
      guard,
    });
  } catch (err) {
    console.error("Chat API error:", err);
    const mapped = mapError(err);
    return Response.json(
      { error: mapped.error, code: mapped.code },
      { status: mapped.status }
    );
  }
}
