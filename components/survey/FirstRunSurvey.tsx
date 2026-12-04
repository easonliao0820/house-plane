'use client';
// 第一次開啟（還沒完成引導）時顯示問卷；完成或跳過後 meta.onboarded 會寫入，問卷自動關閉
import { useOnboarded } from '@/lib/hooks';
import SurveyFlow from './SurveyFlow';

export default function FirstRunSurvey() {
  const onboarded = useOnboarded();
  if (onboarded !== false) return null;
  return <SurveyFlow firstTime />;
}
