// 產生 app 圖示與 iPhone 啟動畫面（改圖示時才需要跑）
// 用法：npx -y -p playwright-core node scripts/generate-icons.mjs .
// 需要電腦裝有 Chrome。啟動畫面的清單在 lib/splash.ts，加新機型時兩邊一起改。
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const OUT = process.argv[2]; // 專案根目錄
const SAGE = '#6B8B77', CREAM = '#FBF8F2', WOOD = '#C9A47E';

// 房子：以 (256,256) 為中心，scale 控制大小（maskable 要縮小留安全區）
const house = (scale) => `
  <g transform="translate(256 262) scale(${scale}) translate(-256 -262)">
    <path d="M136 258 L256 152 L376 258" fill="${CREAM}" stroke="${CREAM}" stroke-width="28" stroke-linejoin="round" stroke-linecap="round"/>
    <rect x="162" y="236" width="188" height="160" rx="16" fill="${CREAM}"/>
    <path d="M230 396 V340 a26 26 0 0 1 52 0 V396 Z" fill="${WOOD}"/>
  </g>`;
const iconSvg = (scale, radius = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${SAGE}"/>${house(scale)}</svg>`;

fs.writeFileSync(`${OUT}/app/icon.svg`, iconSvg(1, 112));

const browser = await chromium.launch({ channel: 'chrome' });
async function render(html, w, h, file) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}
const sized = (svg, s) => svg.replace('<svg ', `<svg width="${s}" height="${s}" style="display:block" `);

await render(sized(iconSvg(1), 192), 192, 192, `${OUT}/public/icons/icon-192.png`);
await render(sized(iconSvg(1), 512), 512, 512, `${OUT}/public/icons/icon-512.png`);
await render(sized(iconSvg(0.78), 512), 512, 512, `${OUT}/public/icons/maskable-512.png`);
await render(sized(iconSvg(1), 180), 180, 180, `${OUT}/app/apple-icon.png`);
await render(sized(iconSvg(1, 112), 32), 32, 32, `${OUT}/public/icons/favicon-32.png`);

// favicon.ico：ICO 檔可以直接包一張 PNG
const png = fs.readFileSync(`${OUT}/public/icons/favicon-32.png`);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(png.length, 14); ico.writeUInt32LE(22, 18);
fs.writeFileSync(`${OUT}/app/favicon.ico`, Buffer.concat([ico, png]));
fs.unlinkSync(`${OUT}/public/icons/favicon-32.png`);

// iPhone 啟動畫面（寬、高是 CSS px，r 是像素密度）
const DEVICES = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [414, 896, 3], [414, 896, 2],
  [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2],
];
const splashes = [];
for (const [w, h, r] of DEVICES) {
  for (const theme of ['light', 'dark']) {
    const bg = theme === 'light' ? '#F1EBE0' : '#1E1D1A';
    const ink = theme === 'light' ? '#2E3230' : '#EFE9DE';
    const W = w * r, H = h * r, s = 96 * r;
    const html = `<div style="width:${W}px;height:${H}px;background:${bg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${18 * r}px;font-family:'PingFang TC','Noto Sans TC',sans-serif">
      ${sized(iconSvg(1, 112), s).replace('display:block', `display:block;border-radius:${22 * r}px`)}
      <div style="color:${ink};font-size:${22 * r}px;font-weight:700;letter-spacing:.08em">首購存錢</div></div>`;
    const name = `splash-${W}x${H}-${theme}.png`;
    await render(html, W, H, `${OUT}/public/splash/${name}`);
    splashes.push({ url: `/splash/${name}`, w, h, r, theme });
  }
}

await browser.close();
console.log('ok', splashes.length);
