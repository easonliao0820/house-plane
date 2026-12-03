// PWA 設定（CLAUDE.md 2、第 7 步）：加到主畫面後像 app 一樣全螢幕開啟
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: '首購存錢',
    short_name: '首購存錢',
    description: '追蹤存到買房現金的進度',
    lang: 'zh-Hant-TW',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    // 和 styles/_tokens.scss 的米白背景一致，Android 啟動畫面會用這個顏色
    background_color: '#f1ebe0',
    theme_color: '#f1ebe0',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
