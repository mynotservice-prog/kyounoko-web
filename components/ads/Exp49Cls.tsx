'use client';

import { useEffect } from 'react';
import { trackEvent } from '@/lib/analytics';

/**
 * 実験49 の止める線 G3（実ユーザーの CLS）の計器。処置と対照の記事（lib/inarticle-ad-pilot.ts の300本）だけに置く。
 * 画面には何も描かない。
 *
 * - CLS は web-vitals と同じ決め方（入力の直後を除いた layout-shift を、間隔1秒未満・長さ5秒以内の窓でまとめ、最大の窓）。
 * - ページが隠れるたび・ページ内の移動で離れるときに送る。1回目は exp49_cls_<群>（value = その時点の CLS×1000）、
 *   2回目以降は増えたときだけ exp49_cls_add_<群>（value = 増えた分）。0.1 を初めて超えたときに exp49_cls_poor_<群> を1回。
 *   平均の CLS ＝（exp49_cls と exp49_cls_add の eventValue の合計）÷ exp49_cls の件数 ÷ 1000。
 * - ページ内の移動のあとに表示したときは、表示した時刻より前のずれ（前のページのもの）を数えない。送るときは表示した時点の
 *   URL を page_location に付ける（離れる時点では URL が次のページに変わっているため）。
 * - GA4 の標準の eventCount・eventValue と pagePath で読めるので、新しいカスタム定義は要らない。送るのは数値だけ。
 */
type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean };

let shownBefore = false;

export function Exp49Cls({ group }: { group: 't' | 'c' }) {
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    // 着地したページ（読み込んだ文書の URL がこのページ）のときだけ最初から数える。実験外のページからページ内の移動で
    // 来たとき・2回目以降の表示では、表示した時刻より前のずれ（前のページのもの）を数えない。
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const isLanding =
      !shownBefore && !!nav && nav.name.split('#')[0] === window.location.href.split('#')[0];
    const startAt = isLanding ? 0 : performance.now();
    shownBefore = true;
    const pageLocation = window.location.href.split('#')[0];
    let max = 0;
    let cur = 0;
    let first = 0;
    let last = 0;
    const add = (entries: PerformanceEntryList) => {
      for (const e of entries as LayoutShift[]) {
        if (e.hadRecentInput || e.startTime < startAt) continue;
        if (cur && e.startTime - last < 1000 && e.startTime - first < 5000) {
          cur += e.value;
        } else {
          cur = e.value;
          first = e.startTime;
        }
        last = e.startTime;
        if (cur > max) max = cur;
      }
    };
    let po: PerformanceObserver;
    try {
      po = new PerformanceObserver((list) => add(list.getEntries()));
      po.observe({ type: 'layout-shift', buffered: true });
    } catch {
      return;
    }
    let reported = -1;
    let poorSent = false;
    const flush = () => {
      add(po.takeRecords());
      const v = Math.round(max * 1000);
      const base = { page_location: pageLocation, transport_type: 'beacon' };
      if (reported < 0) {
        trackEvent(`exp49_cls_${group}`, { ...base, value: v });
        reported = v;
      } else if (v > reported) {
        trackEvent(`exp49_cls_add_${group}`, { ...base, value: v - reported });
        reported = v;
      }
      if (!poorSent && max > 0.1) {
        trackEvent(`exp49_cls_poor_${group}`, { ...base, value: v });
        poorSent = true;
      }
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      flush();
      po.disconnect();
    };
  }, [group]);
  return null;
}
