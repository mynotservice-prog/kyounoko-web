'use client';

/**
 * 「別の候補に変える」「別の流れを見る」のボタン。
 *
 * リンク（a href）にすると、押すたびに番号（vm/vl/va）の違う /today のURLが生まれ、
 * 検索エンジンが noindex のページを際限なくたどる。HTML に行き先のURLを書かず、
 * 押したときにだけ組み立てる。
 * 遷移は HardNavLinks と同じく画面ごと読み込む（ページ内の自動広告が読み込み時にしか置かれないため）。
 * クリックの計測は data-ev（AnalyticsRouteTracker）がリンクと同じように拾う。
 */
import type { ReactNode } from 'react';
import { nextTodayVariant, todayHref } from '@/lib/today-query';

type VariantKey = 'vm' | 'vl' | 'va';

export function VariantButton({
  params,
  bump,
  className,
  ev,
  evSlot,
  children,
}: {
  /** 現在の /today クエリ */
  params: Record<string, string>;
  /** 1つ進める項目 */
  bump: VariantKey[];
  className: string;
  ev: string;
  evSlot?: string;
  children: ReactNode;
}) {
  const go = () => {
    const next = { ...params };
    for (const k of bump) next[k] = nextTodayVariant(params[k]);
    window.location.assign(todayHref(next));
  };
  return (
    <button type="button" className={className} onClick={go} data-ev={ev} data-ev-slot={evSlot}>
      {children}
    </button>
  );
}
