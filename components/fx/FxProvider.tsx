'use client';
// 動畫特效（CLAUDE.md 3.2）：提示訊息、小房子彩帶、金額飛進圓環、100% 全螢幕慶祝
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmt, prefersReducedMotion } from '@/lib/format';
import styles from './Fx.module.scss';

interface FxApi {
  toast: (msg: string) => void;
  /** 噴彩帶；origin 是起點元素（不給就從畫面上方中間） */
  confetti: (count?: number, origin?: Element | null) => void;
  /** 100% 全螢幕慶祝 */
  celebrate: (total: number) => void;
  /** 首頁把圓環元素登記進來，飛行動畫才知道終點 */
  registerRing: (el: HTMLElement | null) => void;
  /** 金額從 fromRect 飛向圓環；首頁不在畫面上就略過 */
  flyToRing: (fromRect: DOMRect, label: string) => void;
  /** 儲存失敗時取消等待，首頁數字不用再等飛行動畫 */
  cancelFly: () => void;
  /** 在這個時間點之前，首頁數字先不要開始動（等飛行動畫） */
  holdUntil: { current: number };
}

const FxContext = createContext<FxApi | null>(null);

export function useFx(): FxApi {
  const ctx = useContext(FxContext);
  if (!ctx) throw new Error('useFx 必須在 <FxProvider> 裡使用');
  return ctx;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  size: number; rot: number; vr: number; color: string; life: number; house: boolean;
}

const FLY_MS = 850;

/** 彩帶的繪圖迴圈：每一幀更新位置並重畫，粒子都消失後停止 */
function drawConfetti(cv: HTMLCanvasElement, list: Particle[], raf: { current: number }) {
  const ctx = cv.getContext('2d')!;
  const w = cv.width / devicePixelRatio;
  const h = cv.height / devicePixelRatio;
  ctx.clearRect(0, 0, w, h);
  // 原地移除飛出畫面或壽命到了的粒子
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].y > h + 40 || list[i].life >= 220) list.splice(i, 1);
  }
  for (const p of list) {
    p.life++;
    p.vy += 0.22;
    p.vx *= 0.985;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, 1 - p.life / 220);
    const s = p.size;
    if (p.house) {
      // 屋頂三角形＋屋身
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.1);
      ctx.lineTo(0, -s);
      ctx.lineTo(s, -s * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-s * 0.7, -s * 0.15, s * 1.4, s * 1.05);
    } else {
      ctx.fillRect(-s / 2, -s / 4, s, s / 2);
    }
    ctx.restore();
  }
  if (list.length) raf.current = requestAnimationFrame(() => drawConfetti(cv, list, raf));
  else {
    raf.current = 0;
    ctx.clearRect(0, 0, w, h);
  }
}


export default function FxProvider({ children }: { children: ReactNode }) {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [celebrateTotal, setCelebrateTotal] = useState<number | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ringRef = useRef<HTMLElement | null>(null);
  const holdUntil = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const raf = useRef(0);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2200);
  }, []);

  /* ----- 彩帶 ----- */
  const confetti = useCallback(
    (count = 90, origin?: Element | null) => {
      const cv = canvasRef.current;
      if (!cv || prefersReducedMotion()) return;
      cv.width = innerWidth * devicePixelRatio;
      cv.height = innerHeight * devicePixelRatio;
      cv.getContext('2d')!.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      const css = getComputedStyle(document.documentElement);
      const colors = ['primary', 'wood', 'pos', 'ring-a', 'accent-ink'].map((k) => css.getPropertyValue(`--${k}`).trim());
      let ox = innerWidth / 2;
      let oy = innerHeight * 0.32;
      if (origin) {
        const r = origin.getBoundingClientRect();
        ox = r.left + r.width / 2;
        oy = r.top + r.height / 2;
      }
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
        const sp = 5 + Math.random() * (origin ? 5 : 9);
        particles.current.push({
          x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          size: 5 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
          color: colors[i % colors.length], life: 0, house: Math.random() < 0.6,
        });
      }
      if (!raf.current) raf.current = requestAnimationFrame(() => drawConfetti(cv, particles.current, raf));
    },
    [],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  /* ----- 金額飛進圓環 ----- */
  const registerRing = useCallback((el: HTMLElement | null) => {
    ringRef.current = el;
  }, []);

  const flyToRing = useCallback((fromRect: DOMRect, label: string) => {
    const ring = ringRef.current;
    if (!ring || !ring.isConnected || prefersReducedMotion()) return;
    holdUntil.current = performance.now() + FLY_MS;
    const target = ring.getBoundingClientRect();
    const chip = document.createElement('div');
    chip.className = styles.fly;
    chip.textContent = label;
    document.body.appendChild(chip);
    const x0 = fromRect.left + 8;
    const y0 = fromRect.top;
    const x1 = target.left + target.width / 2 - chip.offsetWidth / 2;
    const y1 = target.top + target.height / 2 - chip.offsetHeight / 2;
    const midX = (x0 + x1) / 2 + 60;
    const midY = Math.min(y0, y1) - 40;
    chip
      .animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
          { transform: `translate(${midX}px, ${midY}px) scale(1.15)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${x1}px, ${y1}px) scale(0.35)`, opacity: 0.2 },
        ],
        { duration: FLY_MS, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' },
      )
      .finished.then(() => {
        chip.remove();
        // 圓環「吸收」金額：彈一下
        ring.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.35 }, { transform: 'scale(1)' }],
          { duration: 700, easing: 'cubic-bezier(.34,1.56,.64,1)' },
        );
      });
  }, []);

  const cancelFly = useCallback(() => {
    holdUntil.current = 0;
  }, []);

  const celebrate = useCallback(
    (total: number) => {
      setCelebrateTotal(total);
      confetti(160);
    },
    [confetti],
  );

  const api = useMemo<FxApi>(
    () => ({ toast, confetti, celebrate, registerRing, flyToRing, cancelFly, holdUntil }),
    [toast, confetti, celebrate, registerRing, flyToRing, cancelFly],
  );

  return (
    <FxContext.Provider value={api}>
      {children}
      <div className={`${styles.toast} ${toastMsg ? styles.show : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
      <canvas ref={canvasRef} className={styles.confetti} aria-hidden="true" />
      <div className={`${styles.celebrate} ${celebrateTotal !== null ? styles.show : ''}`} aria-hidden={celebrateTotal === null}>
        <p className={styles.celebrateTitle}>存到買房的錢了</p>
        <p>
          NT$ <span className={styles.num}>{fmt(celebrateTotal ?? 0)}</span>，可以開始出價了。
        </p>
        <button onClick={() => setCelebrateTotal(null)}>好的</button>
      </div>
    </FxContext.Provider>
  );
}
