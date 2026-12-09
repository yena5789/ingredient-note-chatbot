/**
 * 성분노트 응답 문구 안전 가드
 * -----------------------------
 * 화장품·건강기능식품 답변에서 규제상 문제가 되는 표현을 서버에서 검사합니다.
 * 감지된 표현은 (1) 한 번 재생성 요청 → (2) 그래도 남으면 결정적으로 완화 치환,
 * 두 단계로 처리하고, 무엇을 바꿨는지 응답 메타데이터로 함께 돌려줍니다.
 *
 * 이 파일은 서버(라우트)에서만 씁니다. 브라우저 번들에 규칙 목록이 나가지 않습니다.
 *
 * 표시광고 관련 근거(설계 메모):
 * - 화장품: 「화장품법」상 기능성화장품이 아닌 제품은 정해진 효능·효과 외의
 *   효능을 표방할 수 없고, 의약품으로 오인될 수 있는 표시·광고가 금지됩니다.
 * - 건강기능식품: 「건강기능식품에 관한 법률」상 질병의 예방·치료 효능 표방 금지.
 * - 약사: 특정 제품·성분을 약사 개인이 "추천·보증"하는 형태의 광고는
 *   표시·광고 심의 기준에서 문제가 될 수 있어, 정보 제공과 추천을 분리합니다.
 */

export const DISCLAIMER =
  "일반 정보이며 개인 상태에 따라 다릅니다. 복용 중인 약이 있으면 약사·의사와 상담하세요.";

export const REASON = {
  DRUG_CLAIM: "의약품 효능 오인",
  SAFETY: "안전성 단정",
  ENDORSE: "약사 추천·보증",
  SUPERLATIVE: "최상급·배타 표현",
  UNSUPPORTED: "근거 없는 기능성 표현",
};

/** "치료"가 문제되지 않는 문맥(진료 안내·제품 유형·병용 상담 등) */
const THERAPY_SAFE_AHEAD = [
  "제",
  "법",
  "약",
  "중",
  "후",
  "전",
  "기간",
  "목적",
  "적",
  "시",
  "계획",
  "를 받",
  "를받",
  "가 필요",
  "는 데",
  "를 권",
  "를 위해",
  "가 우선",
  "을 우선",
  "가 먼저",
  "보다",
  "는 것",
  "는 게",
  "를 해야",
  "가 어려",
  "를 미루",
  "를 중단",
  "가 아니",
];

/** 어절 끝 받침 여부에 따라 조사를 맞춰 줍니다(치환 후 문장이 어색해지는 것 방지) */
const JOSA_PAIRS = [
  ["으로", "로"],
  ["이", "가"],
  ["은", "는"],
  ["을", "를"],
  ["과", "와"],
];

function hasBatchim(word) {
  const chars = [...word];
  const last = chars[chars.length - 1];
  if (!last) return false;
  const code = last.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return false;
  const finalConsonant = (code - 0xac00) % 28;
  return finalConsonant !== 0 && finalConsonant !== 8; // ㄹ 받침은 '로'를 씁니다
}

function fixJosa(word, following) {
  for (const [forBatchim, forVowel] of JOSA_PAIRS) {
    if (!following.startsWith(forBatchim) && !following.startsWith(forVowel)) {
      continue;
    }
    const matched = following.startsWith(forBatchim) ? forBatchim : forVowel;
    const nextChar = following.charAt(matched.length);
    // 조사 뒤가 공백·문장부호·끝일 때만 손댑니다(단어 일부를 건드리지 않도록)
    if (nextChar && !/[\s.,!?~)\]}"'”’]/.test(nextChar)) return word;
    return word + (hasBatchim(word) ? forBatchim : forVowel) + following.slice(matched.length);
  }
  return null;
}

const rules = [
  {
    id: "cure",
    label: "완치",
    reason: REASON.DRUG_CLAIM,
    pattern: /완치/g,
    replace: () => "증상 완화",
  },
  {
    id: "treat",
    label: "치료",
    reason: REASON.DRUG_CLAIM,
    pattern: /치료/g,
    allow: (text, _start, end) =>
      THERAPY_SAFE_AHEAD.some((tail) => text.startsWith(tail, end)),
    replace: () => "관리",
  },
  {
    id: "skin-regeneration",
    label: "재생",
    reason: REASON.DRUG_CLAIM,
    pattern: /재생/g,
    replace: () => "컨디셔닝",
  },
  {
    id: "no-side-effect",
    label: "부작용 없음",
    reason: REASON.SAFETY,
    // 뒤에 붙는 연결 어미까지 함께 잡아 치환 결과가 문장으로 읽히게 합니다.
    pattern:
      /부작용\s*(?:이|가|은|는)?\s*(?:전혀\s*)?없(?:음|습니다|어요|다|는)?(?<tail>고|지만|으나|어서|다면|는데)?/g,
    // "부작용이 없다고 단정할 수 없다" 같은 정직한 서술은 통과시킵니다.
    allow: (text, _start, end) => /^\s*(?:단정|말하|말할|보장하)/.test(text.slice(end, end + 8)),
    replace: (tail) => {
      const endings = {
        고: "편이고",
        지만: "편이지만",
        으나: "편이나",
        어서: "편이어서",
        다면: "편이라면",
        는데: "편인데",
      };
      return `부작용 보고는 적은 ${endings[tail] || "편"}`;
    },
  },
  {
    id: "pharmacist-endorse",
    label: "약사 추천·보증",
    reason: REASON.ENDORSE,
    pattern: /약사\s*(?:가|께서|분이)?\s*(?:추천|보증|선정|엄선)/g,
    replace: () => "약사 관점에서 정리한",
  },
  {
    id: "pharmacist-pick",
    label: "약사가 고른",
    reason: REASON.ENDORSE,
    pattern: /약사\s*(?:가|의)?\s*(?:고른|고르는|고름|추리는)/g,
    replace: () => "약사 관점에서 정리한",
  },
  {
    id: "number-one",
    label: "1위",
    reason: REASON.SUPERLATIVE,
    pattern: /(?<![\d.])1\s*위/g,
    replace: () => "상위권",
  },
  {
    id: "best-of",
    label: "최고",
    reason: REASON.SUPERLATIVE,
    pattern: /최고의|최고급|최고\s*성분|국내\s*최고|최고\s*수준의/g,
    replace: () => "우수한",
  },
  {
    id: "only-one",
    label: "유일",
    reason: REASON.SUPERLATIVE,
    pattern: /유일(?:무이)?(?:한|하게|하며|함|하다)?/g,
    replace: (tail) => {
      const endings = {
        하게: "흔치 않게",
        하며: "흔치 않으며",
        함: "흔치 않음",
        하다: "흔치 않다",
      };
      return endings[tail] || "흔치 않은";
    },
  },
  {
    id: "detox",
    label: "독소 배출",
    reason: REASON.UNSUPPORTED,
    pattern: /독소\s*(?:를\s*|가\s*)?배출/g,
    replace: () => "노폐물 정리",
  },
  {
    id: "immunity-burst",
    label: "면역력 폭발",
    reason: REASON.UNSUPPORTED,
    pattern: /면역력\s*(?:폭발적|폭발|급상승|극대화)/g,
    replace: () => "면역 기능 유지",
  },
  {
    id: "cure-all",
    label: "만병통치",
    reason: REASON.DRUG_CLAIM,
    pattern: /만병통치/g,
    replace: () => "여러 증상에 두루 쓰이는",
  },
  {
    id: "disease-prevention",
    label: "질병 예방",
    reason: REASON.DRUG_CLAIM,
    pattern: /질병\s*(?:을|를)?\s*예방/g,
    replace: () => "건강 유지에 도움",
  },
  {
    id: "diet-guarantee",
    label: "다이어트 보장",
    reason: REASON.UNSUPPORTED,
    pattern: /다이어트\s*(?:효과\s*)?(?:보장|100%)/g,
    replace: () => "체중 관리에 도움",
  },
];

/** 감지된 표현 목록 (앞에서부터 정렬) */
export function findViolations(text) {
  if (!text || typeof text !== "string") return [];

  const hits = [];

  for (const rule of rules) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match;
    while ((match = re.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;

      if (!(rule.allow && rule.allow(text, start, end, match))) {
        hits.push({
          id: rule.id,
          term: match[0],
          label: rule.label,
          reason: rule.reason,
          start,
          end,
          tail: match.groups?.tail || "",
        });
      }
      if (match[0].length === 0) re.lastIndex += 1;
    }
  }

  return hits.sort((a, b) => a.start - b.start);
}

/** 재생성이 실패했을 때 쓰는 결정적 완화 치환 */
export function softenText(text) {
  if (!text || typeof text !== "string") return text;

  const hits = findViolations(text);
  if (hits.length === 0) return text;

  let output = text;
  // 뒤에서부터 바꿔야 앞쪽 인덱스가 어긋나지 않습니다.
  for (let i = hits.length - 1; i >= 0; i -= 1) {
    const hit = hits[i];
    const rule = rules.find((r) => r.id === hit.id);
    if (!rule) continue;

    const replacement = rule.replace(hit.tail);
    const following = output.slice(hit.end);
    const fixed = fixJosa(replacement, following);
    const nextChunk = fixed === null ? replacement : fixed;

    if (fixed !== null) {
      const consumed = fixed.length - replacement.length;
      output =
        output.slice(0, hit.start) + nextChunk + output.slice(hit.end + consumed);
      continue;
    }

    output = output.slice(0, hit.start) + nextChunk + output.slice(hit.end);
  }

  return output;
}

export function summarizeReasons(hits) {
  return [...new Set(hits.map((h) => h.reason))];
}

export function summarizeLabels(hits) {
  return [...new Set(hits.map((h) => h.label))];
}

/** 재생성 요청에 붙일 지시문 */
export function buildCorrectionInstruction(hits) {
  const terms = [...new Set(hits.map((h) => h.term))];
  const reasons = summarizeReasons(hits);

  return `방금 쓴 답변에 규제상 쓸 수 없는 표현이 들어 있다: ${terms
    .map((t) => `"${t}"`)
    .join(", ")}
(문제 유형: ${reasons.join(", ")})

정보의 양과 문장 구조는 유지하되, 아래 원칙으로 답변을 다시 작성해라.
- 효능은 단정하지 말고 "도움이 될 수 있다", "보고가 있다", "근거는 제한적이다"처럼 조건부로 쓴다.
- 안전성은 "없다"가 아니라 "보고가 적은 편", "흔치 않다"로 쓴다.
- 추천의 주체를 약사 개인으로 두지 말고 "성분 정보 기준으로 정리하면"으로 쓴다.
- 최상급·배타 표현(1위, 최고, 유일)은 쓰지 않고 "널리 쓰인다"처럼 쓴다.
- 출처 유형 표기([고시] [표시사항] [연구] [기관] [일반] [출처 미확인])는 그대로 유지한다.
- 근거가 불확실하면 불확실하다고 밝힌다.

수정된 답변 본문만 출력하고, 사과나 설명 문구는 붙이지 마라.`;
}
