import "./globals.css";

export const metadata = {
  title: "성분노트 | 약사 지식 기반 성분 정보 챗봇",
  description:
    "화장품·건강기능식품 성분을 약사 지식으로 설명하되, 근거 유형을 표시하고 의약품 효능 오인·최상급 표현을 걸러 내는 성분 정보 챗봇",
  applicationName: "성분노트",
  openGraph: {
    title: "성분노트 | 약사 지식 기반 성분 정보 챗봇",
    description:
      "성분 효능과 근거 수준을 출처 유형(고시·표시사항·연구·기관·일반)으로 구분해 설명하는 챗봇",
    type: "website",
    locale: "ko_KR",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e8f0e3",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
