// iPhone 加到主畫面後的啟動畫面（iOS 不會用 manifest 產生，要一張一張指定）
// 圖片由 scripts/generate-icons.mjs 輸出到 public/splash/；[網址, CSS 寬, CSS 高, 像素密度, 淺色／深色]
const SPLASHES: [string, number, number, number, 'light' | 'dark'][] = [
  ['/splash/splash-1320x2868-light.png', 440, 956, 3, 'light'],
  ['/splash/splash-1320x2868-dark.png', 440, 956, 3, 'dark'],
  ['/splash/splash-1290x2796-light.png', 430, 932, 3, 'light'],
  ['/splash/splash-1290x2796-dark.png', 430, 932, 3, 'dark'],
  ['/splash/splash-1284x2778-light.png', 428, 926, 3, 'light'],
  ['/splash/splash-1284x2778-dark.png', 428, 926, 3, 'dark'],
  ['/splash/splash-1242x2688-light.png', 414, 896, 3, 'light'],
  ['/splash/splash-1242x2688-dark.png', 414, 896, 3, 'dark'],
  ['/splash/splash-828x1792-light.png', 414, 896, 2, 'light'],
  ['/splash/splash-828x1792-dark.png', 414, 896, 2, 'dark'],
  ['/splash/splash-1206x2622-light.png', 402, 874, 3, 'light'],
  ['/splash/splash-1206x2622-dark.png', 402, 874, 3, 'dark'],
  ['/splash/splash-1179x2556-light.png', 393, 852, 3, 'light'],
  ['/splash/splash-1179x2556-dark.png', 393, 852, 3, 'dark'],
  ['/splash/splash-1170x2532-light.png', 390, 844, 3, 'light'],
  ['/splash/splash-1170x2532-dark.png', 390, 844, 3, 'dark'],
  ['/splash/splash-1125x2436-light.png', 375, 812, 3, 'light'],
  ['/splash/splash-1125x2436-dark.png', 375, 812, 3, 'dark'],
  ['/splash/splash-750x1334-light.png', 375, 667, 2, 'light'],
  ['/splash/splash-750x1334-dark.png', 375, 667, 2, 'dark'],
];

export const startupImages = SPLASHES.map(([url, w, h, r, theme]) => ({
  url,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait) and (prefers-color-scheme: ${theme})`,
}));
