import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // 개발 모드 좌측 하단 Next.js 표시기(N 배지) 숨김
  devIndicators: false,
  // 상위 폴더의 빈 package-lock.json 때문에 워크스페이스 루트가 잘못
  // 잡히는 문제 방지 — 이 app 폴더를 루트로 고정
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
