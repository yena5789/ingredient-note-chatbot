# 🌿 성분노트 (Ingredient Note)

**약사 지식 기반 화장품 · 건강기능식품 성분 분석 AI 챗봇**

🔗 **데모: [ingredient-note-chatbot.vercel.app](https://ingredient-note-chatbot.vercel.app)**

화장품·영양제 성분명은 익숙한데 실제 효능과 근거 수준은 애매할 때, 약사 관점의 설명을 대화로 바로 받을 수 있는 챗봇입니다.
Next.js(App Router) + Google Gemini API + Supabase로 만들었습니다.

---

## 1. 기획 의도

| 항목 | 내용 |
| --- | --- |
| **누구를 위한 서비스인가** | 화장품/영양제 성분명은 알지만 효능·근거 수준은 잘 모르는 일반 사용자 |
| **어떤 경험을 주는가** | 성분을 물어보면 약사 관점에서 **효능 / 임상 근거 수준 / 주의사항**을 간결하게 설명 |
| **어떤 문제를 해결하는가** | 블로그·SNS의 근거 없는 성분 정보 대신, 근거 수준을 구분해 말해 주는 신뢰할 수 있는 답변 제공 |

차별점은 **"근거 수준을 구분해서 말한다"** 는 점입니다. 동물실험·인체실험·메타분석을 나눠서 설명하고, 근거가 부족하면 부족하다고 말하도록 시스템 프롬프트를 설계했습니다.

## 2. 핵심 기능

- **성분 질문 → 효능 · 근거 · 주의사항 설명**
  예) "나이아신아마이드 효과 알려줘"
- **피부 고민 → 성분 추천 + 이유 · 근거 · 주의사항**
  예) "지성 피부에 트러블이 자주 나요, 뭐 쓰면 좋을까?" — 같은 입력창에서 질문 유형을 스스로 판단해 답변 형식을 바꿉니다.
- **의학적 판단이 필요한 증상은 진료 권유 우선** (심한 염증·감염 의심·지속되는 통증 등)
- **말투 설정** — 친근하게 / 전문적으로 (`localStorage`에 저장)
- **대화 로그 저장 및 이전 대화 불러오기** — Supabase (설정하지 않으면 이 기능만 자동 비활성화)
- **자주 물어본 성분 즐겨찾기** — `localStorage` (답변 옆 ☆ 버튼)
- **모바일 대응 반응형 UI**

## 3. 아키텍처

```
[브라우저: app/page.js]
   │  POST { messages, userName, tone }
   ▼
[서버 라우트: app/api/chat/route.js]   ← GEMINI_API_KEY는 서버에서만 사용 (클라이언트 노출 없음)
   │  시스템 프롬프트(약사 역할 + 유형 분기 + 근거 수준 규칙) 결합
   ▼
[Google Gemini API · gemini-3.6-flash]
   │
   ▼
[응답 { reply }] → 화면 표시
   └ (선택) Supabase chat_logs 테이블에 role/content 저장

[lib/supabaseClient.js] — 환경 변수가 없으면 isSupabaseConfigured=false 로 저장 기능만 끔
```

**설계상 신경 쓴 부분**

- API 키를 브라우저로 내보내지 않도록 모든 Gemini 호출을 **서버 라우트(`app/api/chat/route.js`)에서만** 수행
- Supabase는 **선택 사항**으로 만들어 키가 없어도 챗봇 본연의 기능은 100% 동작
- 질문 유형(성분 설명 / 성분 추천)을 별도 UI로 나누지 않고, 프롬프트에서 모델이 판단하도록 해 사용 흐름 단순화

## 4. 폴더 구조

```
ingredient-note-chatbot/
├── app/
│   ├── api/chat/route.js   # Gemini API 호출 서버 라우트 (모델·시스템 프롬프트 정의)
│   ├── layout.js
│   ├── page.js             # 채팅 UI (메인 화면)
│   └── globals.css
├── lib/
│   └── supabaseClient.js   # Supabase 클라이언트 (env 없으면 자동 비활성화)
├── supabase/
│   └── schema.sql          # chat_logs 테이블 생성 SQL
├── .env.example
└── package.json
```

## 5. 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 프레임워크 | Next.js 15 (App Router), React 18 |
| AI | Google Gemini API (`gemini-3.6-flash`), `@google/genai` SDK |
| DB (선택) | Supabase (PostgreSQL, RLS 정책 포함) |
| 배포 | Vercel |
| 개발 도구 | Cursor |

## 6. 로컬 실행

```bash
npm install
cp .env.example .env.local   # 아래 환경 변수 채우기
npm run dev                  # http://localhost:3000
```

### 환경 변수

| 변수명 | 필수 | 설명 |
| --- | --- | --- |
| `GEMINI_API_KEY` | ✅ | [Google AI Studio](https://aistudio.google.com/apikey)에서 무료 발급 (신용카드 불필요) |
| `NEXT_PUBLIC_SUPABASE_URL` | — | Supabase 프로젝트 URL. 없으면 대화 저장 기능만 비활성화 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | — | Supabase anon public key |

> `.env.local`은 `.gitignore`에 포함되어 있어 저장소에 올라가지 않습니다.

### Supabase 설정 (대화 저장을 쓸 때만)

1. [supabase.com](https://supabase.com)에서 새 프로젝트 생성
2. **SQL Editor**에서 `supabase/schema.sql` 실행
3. **Settings → API**의 `Project URL`, `anon public key`를 `.env.local`에 입력

## 7. 배포

Vercel에 이 저장소를 Import → **Settings → Environment Variables**에 위 환경 변수 등록 → Deploy.
배포 후 주소: <https://ingredient-note-chatbot.vercel.app>

## 8. 진행 상태

- [x] 주제·대상 사용자 정리
- [x] 핵심 기능 구현 (성분 설명 / 성분 추천 / 말투 설정 / 즐겨찾기 / 반응형 UI)
- [x] Gemini API 연동
- [x] Supabase 저장·조회 (환경 변수 설정 시)
- [x] `.env` `.gitignore` 처리
- [x] GitHub 저장소 push
- [x] Vercel 배포
- [x] Next.js 보안 패치 (14.2.5 → 15.5.29)

## 9. 참고

이 프로젝트의 답변은 **약사 지식 기반의 일반 정보**이며, 진단·처방을 대체하지 않습니다.
