/**
 * 법규 가드 동작 확인용 스크립트 (개발 편의용, 런타임에는 쓰이지 않음)
 * 실행: node scripts/guard-check.mjs
 */
import {
  findViolations,
  softenText,
  buildCorrectionInstruction,
} from "../lib/guard.js";

const cases = [
  {
    name: "막아야 하는 문장 (의약품 효능 오인)",
    text: "이 성분은 여드름을 치료하는 데 도움이 되고, 피부 재생을 촉진합니다.",
    expect: 2,
  },
  {
    name: "막아야 하는 문장 (안전성 단정 + 약사 보증)",
    text: "부작용이 전혀 없고 약사 추천 성분이라 안심하고 쓰셔도 됩니다.",
    expect: 2,
  },
  {
    name: "막아야 하는 문장 (최상급 + 근거 없는 기능성)",
    text: "국내 1위 브랜드의 최고의 성분으로 독소 배출과 면역력 폭발에 좋습니다.",
    expect: 4,
  },
  {
    name: "통과해야 하는 문장 (진료 안내·조건부 서술)",
    text: "심한 염증이 지속되면 피부과 치료를 권합니다. 부작용이 없다고 단정할 수는 없어요. 처방약을 복용 중이면 약사와 상담하세요.",
    expect: 0,
  },
  {
    name: "통과해야 하는 문장 (일반 서술)",
    text: "나이아신아마이드는 피지 조절과 색소 침착 개선이 보고되었습니다. 자극이 있을 수 있어 소량부터 시작하세요.",
    expect: 0,
  },
  {
    name: "완화 치환 확인 (문장 호응)",
    text: "이 제품은 완치를 보장하고 부작용이 없습니다. 독소 배출과 유일하게 좋은 성분이에요.",
    expect: 4,
  },
  {
    name: "완화 치환 확인 (연결 어미)",
    text: "자극이 적고 부작용이 없어서 매일 써도 됩니다.",
    expect: 1,
  },
];

let failed = 0;

for (const testCase of cases) {
  const hits = findViolations(testCase.text);
  const ok = hits.length === testCase.expect;
  if (!ok) failed += 1;

  console.log(`${ok ? "✔" : "✘"} ${testCase.name}`);
  console.log(`  감지 ${hits.length}건 (기대 ${testCase.expect}건)`);
  if (hits.length > 0) {
    console.log(`  → ${hits.map((h) => `"${h.term}"(${h.reason})`).join(", ")}`);
  }
  const softened = softenText(testCase.text);
  if (softened !== testCase.text) {
    console.log(`  완화 후: ${softened}`);
    console.log(`  재검사: ${findViolations(softened).length}건`);
  }
}

console.log("\n--- 재생성 지시문 예시 ---");
console.log(buildCorrectionInstruction(findViolations(cases[2].text)));

if (failed > 0) {
  console.log(`\n실패 ${failed}건`);
  process.exit(1);
}
console.log("\n모든 케이스 통과");
