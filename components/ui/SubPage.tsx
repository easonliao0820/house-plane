// 「更多」裡的子頁面共用的標題：左上返回、標題與小字說明
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconBack } from '@/components/icons';
import page from './Page.module.scss';

export default function SubPageHead({ title, eyebrow, action }: { title: string; eyebrow: string; action?: ReactNode }) {
  return (
    <>
      <Link href="/more" className={page.back}>
        <IconBack />
        更多
      </Link>
      <header className={page.head}>
        <div>
          <p className={page.eyebrow}>{eyebrow}</p>
          <h1 className={page.title}>{title}</h1>
        </div>
        {action}
      </header>
    </>
  );
}
