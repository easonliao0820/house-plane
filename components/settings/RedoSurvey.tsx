'use client';
// 計畫設定：重新填問卷。帶入上次的回答與目前帳上的存款（不再問存款），
// 最後預覽確認後覆蓋規劃、待辦清單與相關設定；紀錄不會動
import { useState } from 'react';
import page from '@/components/ui/Page.module.scss';
import form from '@/components/record/RecordSheet.module.scss';
import SurveyFlow from '@/components/survey/SurveyFlow';
import { usePlan, useSurveyAnswers } from '@/lib/hooks';
import styles from './Settings.module.scss';

export default function RedoSurvey({ index }: { index: number }) {
  const [open, setOpen] = useState(false);
  const answers = useSurveyAnswers();
  const plan = usePlan();
  const ready = answers !== undefined && plan !== undefined;

  return (
    <section className={`${page.card} ${page.reveal} ${styles.section}`} style={{ '--i': index } as React.CSSProperties}>
      <h2 className={styles.sectionTitle}>用問卷重新排計畫</h2>
      <p className={styles.redoText}>
        年齡、狀態或想法變了？重新回答幾個問題，會重新產生上班月份、規劃、薪水、目標房價和待辦清單。最後會先給你看預覽，確認後才套用；存款紀錄不會動。
      </p>
      <button type="button" className={`${form.save} ${styles.redoBtn}`} disabled={!ready} onClick={() => setOpen(true)}>
        重新填問卷
      </button>
      {open && ready && (
        <SurveyFlow
          firstTime={false}
          initial={answers}
          savings={{ cash: plan.balances.cash, stock: plan.balances.etf }}
          onClose={() => setOpen(false)}
          onDone={() => setOpen(false)}
        />
      )}
    </section>
  );
}
