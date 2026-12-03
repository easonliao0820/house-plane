import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 關掉開發模式的「N」小圖示：放右上角會蓋住清單的「新增」按鈕，放下面會蓋住分頁列
  devIndicators: false,
  // 讓同一個 Wi-Fi 的手機可以連開發伺服器（Mac 的區網 IP 變了要改這裡）
  allowedDevOrigins: ['192.168.137.139'],
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        // 離線支援：service worker 本身不能被快取，改了才會馬上生效
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
