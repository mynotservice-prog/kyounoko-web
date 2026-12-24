'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { trackEvent } from '@/lib/analytics';

/** PR枠の GA4 パラメータ。pr_impression と pr_click で同じ3つを送る。 */
export type PrEventParams = {
  /** 掲載の id（lib/pr-placements.ts） */
  pr_id: string;
  /** 枠を置いたページの slug（記事または駅） */
  page_slug: string;
  /** 枠の種類。GA4 の登録済みカスタム定義 `placement` を共用するので、集計は eventName と掛ける。 */
  placement: 'article-body-pr' | 'station-pr';
};

/**
 * PR枠の外側の <aside>。枠の半分以上が1秒以上続けて画面に映ったら `pr_impression` を1回だけ送る。
 * 要素は増やさないので、見た目とレイアウトは変わらない。
 * IntersectionObserver が無い環境では何もしない（計測が欠けるだけで表示は変わらない）。
 */
export function PrAside({
  params,
  label,
  style,
  children,
}: {
  params: PrEventParams;
  label: string;
  style: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const { pr_id, page_slug, placement } = params;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let half = false;
    let timer: number | undefined;

    // 画面外に出た・タブが裏に回ったら数え直す
    const update = () => {
      if (!half || document.visibilityState !== 'visible') {
        window.clearTimeout(timer);
        timer = undefined;
        return;
      }
      timer ??= window.setTimeout(() => {
        stop();
        trackEvent('pr_impression', { pr_id, page_slug, placement });
      }, 1000);
    };
    const io = new IntersectionObserver(
      (entries) => {
        // isIntersecting は少しでも重なれば true になるので、比率で判定する
        half = entries[entries.length - 1].intersectionRatio >= 0.49;
        update();
      },
      { threshold: 0.5 },
    );
    const stop = () => {
      window.clearTimeout(timer);
      io.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
    io.observe(el);
    document.addEventListener('visibilitychange', update);
    return stop;
  }, [pr_id, page_slug, placement]);

  return (
    <aside ref={ref} aria-label={label} style={style}>
      {children}
    </aside>
  );
}
