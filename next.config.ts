import type { NextConfig } from "next";

// cacheComponents는 끈다: 이 앱의 화면은 모두 로그인 쿠키에 따라 달라지는
// 동적 화면이고, 캐시가 사용자 간 데이터를 섞을 위험을 피하기 위함.
const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
