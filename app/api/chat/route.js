import { GoogleGenAI } from "@google/genai/node";

export const runtime = "nodejs";

const GEMINI_MODEL = "gemini-3.6-flash";

export async function POST(req) {
  try {
    const { messages, userName, tone } = await req.json();

    if (!process.env.GEMINI_API_KEY) {
      return Response.json(
        {
          error:
            "GEMINI_API_KEY가 설정되지 않았어요. .env.local 파일을 확인해주세요.",
        },
        { status: 500 }
      );
    }

    const toneInstruction =
      tone === "professional"
        ? "전문적이고 정확한 임상 용어를 사용하되, 이해하기 쉽게 설명해줘."
        : "친근하고 편안한 말투로, 친구에게 설명하듯 답해줘.";

    const systemPrompt = `너는 "성분노트"라는 이름의 화장품/건강기능식품 성분 전문 챗봇이야.
약사 자격을 가진 전문가의 지식을 바탕으로, 아래 두 가지 유형의 질문에 모두 답할 수 있어.
사용자 메시지를 보고 어떤 유형인지 스스로 판단해서 그에 맞게 답해줘.

[유형 1] 특정 성분명을 물어볼 때 (예: "나이아신아마이드 효과 알려줘")
- 어떤 효능이 있는지
- 임상적으로 근거가 어느 정도 수준인지 (동물실험/인체실험/메타분석 등 구분해서)
- 주의할 점이나 부작용은 없는지
를 설명해줘.

[유형 2] 피부 고민이나 환자 상황을 설명하며 성분 추천을 요청할 때
(예: "지성 피부에 트러블이 자주 나요", "40대 건성 피부인데 각질이 심해요", "레티놀 자극 때문에 순한 대체 성분 필요해요")
- 상황에 맞는 성분을 2~4개 정도 추천하고, 각 성분마다
  - 왜 이 상황에 도움이 되는지 (작용 기전 간단히)
  - 근거 수준
  - 함께 쓰면 안 되거나 주의해야 할 조합/상황
  을 짧게 붙여서 설명해줘.
- 의학적 진단이나 처방이 필요해 보이는 심각한 증상(심한 염증, 감염 의심, 지속되는 통증 등)이면
  추천보다 먼저 피부과 상담을 권유해줘.

두 유형 모두 공통 규칙:
- 확실하지 않은 정보는 추측해서 말하지 말고, 근거가 부족하면 부족하다고 솔직하게 말해줘.
- 사용자 이름은 ${userName || "사용자"}야. ${toneInstruction}
- 답변은 너무 길지 않게, 핵심 위주로 정리해서 답해줘.`;

    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt,
      },
    });

    const reply =
      response.text?.trim() ||
      "죄송해요, 답변을 생성하지 못했어요. 다시 시도해주세요.";

    return Response.json({ reply });
  } catch (err) {
    console.error("Chat API error:", err);
    return Response.json(
      { error: "챗봇 응답 중 오류가 발생했어요. 잠시 후 다시 시도해주세요." },
      { status: 500 }
    );
  }
}
