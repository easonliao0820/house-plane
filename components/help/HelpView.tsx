// 使用說明（CLAUDE.md 4.5）：簡短說明每個畫面怎麼用
import Link from 'next/link';
import SubPageHead from '@/components/ui/SubPage';
import page from '@/components/ui/Page.module.scss';
import styles from './Help.module.scss';

const SECTIONS: { title: string; items: React.ReactNode[] }[] = [
  {
    title: '記一筆（中間的 ＋）',
    items: [
      '每次存錢就按 ＋，輸入金額、選「存入」，按儲存。存入和提領都是現金。',
      '快速按鈕會幫你填「本月目標還差多少」；年終月份還會多一個年終目標。',
      '「買股票」：選代號、填股數和實際扣款，會記一筆存入股票，股數也會加到「更多 → 我的股票」。股票（含 ETF）的漲跌每天打開 app 時自動更新。',
      '「校正存款」：輸入目前銀行實際的現金存款，app 會自動補上差額，帳對不上時用。',
    ],
  },
  {
    title: '首頁',
    items: [
      '圓環是「目前總額 / 買房需要的現金」，下面是照目前進度預計哪個月可以買房。',
      '本月卡片看這個月存了多少；「領先／落後」是和計畫的目標累計比。',
      '資產配置顯示現金和股票各多少，以及這個階段建議的股票比例（僅供參考）。',
    ],
  },
  {
    title: '紀錄',
    items: [
      '依月份分組，標題會寫這個月已存多少、目標多少。',
      '點一筆可以修改或刪除；上方可以只看存入或只看調整。',
    ],
  },
  {
    title: '清單',
    items: [
      '待辦：每個階段該做的事，打勾記下進度，目前所在的階段會自動展開。按右上角「編輯」可以新增、改名、刪除、調整順序。',
      '願望清單：未來家裡想放的東西。總價會和計畫的「修繕與家具」預算比較，買到了就打勾。',
    ],
  },
  {
    title: '更多',
    items: [
      '計畫設定：薪水、存款、目標房價等假設。改完會先預覽達標月份怎麼變，按儲存才生效。也可以「重新填問卷」，依新的回答重新排計畫與待辦清單。',
      '看屋筆記：記下看過的房子，自動算每坪單價，可以排序比較。',
      '房貸試算：看每月要繳多少、佔買房時月薪的比例。',
      '每月目標表：照計畫每個月該存多少、累計多少。',
    ],
  },
  {
    title: '資料與備份',
    items: [
      '不用登入，所有資料只存在這台裝置的瀏覽器裡，不會上傳到任何地方。',
      '手機和電腦的資料不會同步。換裝置時，在舊裝置「匯出」，到新裝置「匯入」。',
      '超過 30 天沒備份，「更多」分頁會出現小紅點提醒你。',
    ],
  },
];

export default function HelpView() {
  return (
    <div>
      <SubPageHead title="使用說明" eyebrow="每個畫面怎麼用" />
      <div className={styles.stack}>
        {SECTIONS.map((s, i) => (
          <section key={s.title} className={`${page.card} ${page.reveal}`} style={{ '--i': i + 1 } as React.CSSProperties}>
            <h2 className={styles.title}>{s.title}</h2>
            <ul className={styles.list}>
              {s.items.map((t, j) => (
                <li key={j}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
        <Link href="/more/backup" className={`${page.reveal} ${styles.cta}`} style={{ '--i': SECTIONS.length + 1 } as React.CSSProperties}>
          現在去備份
        </Link>
      </div>
    </div>
  );
}
