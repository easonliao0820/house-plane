// 線條圖示（簡單幾何，不用 emoji）
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const IconHome = (p: P) => (
  <svg {...base} {...p}><path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" /></svg>
);
export const IconList = (p: P) => (
  <svg {...base} {...p}><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" fill="currentColor" /><circle cx="4" cy="12" r="1" fill="currentColor" /><circle cx="4" cy="18" r="1" fill="currentColor" /></svg>
);
export const IconCheckSquare = (p: P) => (
  <svg {...base} {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="m8 12 3 3 5-6" /></svg>
);
export const IconMore = (p: P) => (
  <svg {...base} fill="currentColor" stroke="none" {...p}><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
);
export const IconPlus = (p: P) => (
  <svg {...base} strokeWidth={2.6} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconUp = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
);
export const IconDown = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="M12 5v14M6 13l6 6 6-6" /></svg>
);
export const IconTrend = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="m3 17 6-6 4 4 8-8M15 7h6v6" /></svg>
);
export const IconChevron = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="m9 6 6 6-6 6" /></svg>
);
export const IconCheck = (p: P) => (
  <svg {...base} strokeWidth={3.2} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconCaret = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="m6 9 6 6 6-6" /></svg>
);
export const IconBack = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="m15 6-6 6 6 6" /></svg>
);
export const IconLink = (p: P) => (
  <svg {...base} {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
);
export const IconSun = (p: P) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
);
export const IconShare = (p: P) => (
  <svg {...base} {...p}><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M8 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-2" /></svg>
);
export const IconClose = (p: P) => (
  <svg {...base} strokeWidth={2.4} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
