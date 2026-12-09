/**
 * 답변 안의 출처 유형 표기([고시] [표시사항] [연구] [기관] [일반] [출처 미확인])를
 * 배지로 바꿔 그리기 위한 파서입니다. 모델이 문장 앞에 붙인 표기를 읽어
 * "어떤 근거에 기반한 설명인지" 화면에서 바로 구분할 수 있게 합니다.
 */

export const SOURCE_TYPES = [
  {
    key: "고시",
    title: "식약처 고시",
    description: "고시·공고로 정해진 기능성 원료, 성분 기준, 사용 한도",
    tone: "official",
  },
  {
    key: "표시사항",
    title: "제품 표시사항",
    description: "제품에 표시된 전성분, 함량, 사용상 주의사항",
    tone: "label",
  },
  {
    key: "연구",
    title: "공개 연구·임상",
    description: "공개된 논문, 임상시험, 메타분석",
    tone: "study",
  },
  {
    key: "기관",
    title: "기관 안내",
    description: "식약처·보건복지부·병원 등 기관의 안내",
    tone: "agency",
  },
  {
    key: "일반",
    title: "일반 정보",
    description: "널리 알려진 일반 정보로, 출처를 특정하기 어려운 내용",
    tone: "general",
  },
  {
    key: "출처 미확인",
    title: "출처 미확인",
    description: "근거를 확인하지 못한 내용",
    tone: "unknown",
  },
];

const SOURCE_BY_KEY = new Map(SOURCE_TYPES.map((type) => [type.key, type]));

const TAG_PATTERN = /\[\s*(고시|표시사항|연구|기관|일반|출처\s*미확인)\s*\]/g;

export function getSourceType(key) {
  return SOURCE_BY_KEY.get(normalizeKey(key)) || null;
}

function normalizeKey(key) {
  const compact = String(key || "").replace(/\s+/g, "");
  if (compact === "출처미확인") return "출처 미확인";
  return compact;
}

/**
 * 답변 문자열을 [일반 텍스트] [출처 배지] 조각으로 나눕니다.
 * @returns {{type: "text", value: string} | {type: "source", key: string}[]}
 */
export function parseAnswer(text) {
  if (!text || typeof text !== "string") return [];

  const segments = [];
  let lastIndex = 0;
  let match;

  TAG_PATTERN.lastIndex = 0;
  while ((match = TAG_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    segments.push({ type: "source", key: normalizeKey(match[1]) });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

/** 답변에 실제로 쓰인 출처 유형 (정의된 순서대로, 중복 제거) */
export function usedSourceTypes(text) {
  if (!text || typeof text !== "string") return [];

  const found = new Set();
  TAG_PATTERN.lastIndex = 0;
  let match;
  while ((match = TAG_PATTERN.exec(text)) !== null) {
    found.add(normalizeKey(match[1]));
  }

  return SOURCE_TYPES.filter((type) => found.has(type.key));
}
