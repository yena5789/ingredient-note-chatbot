# 🌿 성분노트 (Ingredient Note)

약사 지식을 기반으로 화장품 · 건강기능식품 성분에 대해 대화 형식으로 설명해주는 챗봇입니다.
Cursor + Next.js(App Router) + Gemini API + Supabase 조합으로 만들었습니다.

## 프로젝트 소개

- **누구를 위한 서비스인가?**
화장품/영양제 성분명은 알지만 실제 효능이나 근거 수준은 잘 모르는 일반 사용자
- **어떤 대화 경험을 제공하는가?**
성분을 물어보면 약사 관점에서 효능 / 임상 근거 수준 / 주의사항을 간결하게 설명
- **어떤 문제를 해결하는가?**
블로그·SNS의 근거 없는 성분 정보 대신, 신뢰할 수 있는 설명을 빠르게 얻을 수 있음

## 구현한 핵심 기능

1. 텍스트 입력 기반 챗봇 대화 (Gemini `gemini-2.5-flash` 무료 티어 연동, 대화 맥락 유지)
  - **성분명 질문 → 효능/근거/주의사항 설명**
  - **피부 고민·환자 상황 설명 → 맞는 성분 추천 + 이유/근거/주의사항** (같은 창에서 자동으로 판단)
2. 사용자 이름 / 말투(친근하게 · 전문적으로) 설정 저장 — `localStorage`
3. Supabase를 활용한 대화 로그 저장 + 이전 대화 불러오기
4. 자주 물어본 성분 즐겨찾기 저장/삭제 — `localStorage` (답변 옆 ☆ 버튼)
5. 반응형 UI (모바일 화면 대응)



## 폴더 구조

```
ingredient-note-chatbot/
├── app/
│   ├── api/chat/route.js   # Gemini API 호출하는 서버 라우트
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



## 실행 방법

1. 의존성 설치
  ```bash
   npm install
  ```
2. 환경 변수 파일 생성
  ```bash
   cp .env.example .env.local
  ```
   그 다음 `.env.local`에 아래 값을 채워주세요.
3. 개발 서버 실행
  ```bash
   npm run dev
  ```
4. 브라우저에서 [http://localhost:3000](http://localhost:3000) 접속



## 환경 변수


| 변수명                             | 필수 여부 | 설명                                                                                          |
| ------------------------------- | ----- | ------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`                | 필수    | [Google AI Studio](https://aistudio.google.com/apikey)에서 무료 발급 (신용카드 불필요, gemini-3.6-flash) |
| `NEXT_PUBLIC_SUPABASE_URL`      | 선택    | Supabase 프로젝트 URL. 없으면 대화 저장 기능만 비활성화됨                                                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 선택    | Supabase anon public key                                                                    |


cf.  `.env.local`은 `.gitignore`에 포함되어 있어 GitHub에 올라가지 않게 셋팅.

## 추후에는 Supabase 설정 (대화 저장 기능을 쓰기 위함)

1. [supabase.com](https://supabase.com)에서 새 프로젝트 생성
2. 프로젝트의 **SQL Editor**에서 `supabase/schema.sql` 내용을 그대로 실행
3. **Settings → API**에서 `Project URL`과 `anon public key`를 복사해 `.env.local`에 입력
4. Supabase 설정을 안 해도 챗봇 대화 자체는 정상 작동합니다 (저장/불러오기만 비활성화)



## GitHub 제출 시 체크리스트

- [x] 프로젝트 주제와 대상 사용자 정리 (위 "프로젝트 소개" 참고)
- [x] 핵심 기능 3개 이상 구현
- [x] Gemini API 연동 기능 작동
- [x] Supabase 저장/조회 기능 (환경 변수 설정 시)
- [x] 반응형 UI
- [x] `.env` 파일 `.gitignore` 처리 완료
- [ ] GitHub 저장소에 최신 코드 push — **직접 진행 필요**
- [ ] (선택) Vercel 배포 — 추후 진행 예정



## 배포 (나중에 진행할 경우)

1. GitHub 저장소를 Vercel에 Import
2. Vercel 프로젝트 **Settings → Environment Variables**에 위 3개 환경 변수를 동일하게 등록
3. Deploy 클릭 → 배포 URL 발급



## 기술 스택

- **Next.js 14** (App Router)
- **Gemini API (gemini-3.6-flash 연동)**
- **Supabase** (PostgreSQL, 대화 로그 저장)
- **Vercel** (배포, 추후 진행)

