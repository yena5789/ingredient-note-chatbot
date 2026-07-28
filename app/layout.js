import "./globals.css";

export const metadata = {
  title: "성분노트 | 성분 설명 챗봇",
  description: "약사 지식 기반 화장품/영양제 성분 설명 챗봇",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
