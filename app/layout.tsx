import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import AppInit from '@/components/AppInit';
import AppShell from '@/components/shell/AppShell';
import { startupImages } from '@/lib/splash';
import './globals.scss';

// 數字與英文用 Plus Jakarta Sans；中文用系統字（PingFang TC / Noto Sans TC）
const numFont = Plus_Jakarta_Sans({
  variable: '--font-num',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: '首購存錢',
  description: '追蹤存到買房現金的進度',
  applicationName: '首購存錢',
  // iPhone 加到主畫面：全螢幕開啟、主畫面上的名字、啟動畫面
  appleWebApp: {
    capable: true,
    title: '首購存錢',
    statusBarStyle: 'default',
    startupImage: startupImages,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1ebe0' },
    { media: '(prefers-color-scheme: dark)', color: '#1e1d1a' },
  ],
};

// 在畫面出現前套用使用者選的淺色／深色，避免閃一下（設定畫面在「更多 → 外觀」）
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;var c=t==='dark'?'#1e1d1a':'#f1ebe0';document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('meta[name=theme-color]').forEach(function(m){m.content=c})})}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="zh-Hant-TW" className={numFont.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppInit />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
