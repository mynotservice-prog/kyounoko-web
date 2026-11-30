'use client';

import { useEffect } from 'react';
import { trackEvent } from '@/lib/analytics';

/**
 * 実験49 の止める線 G3（実ユーザーの CLS）の計器。処置と対照の記事（lib/inarticle-ad-pilot.ts の300本）だけに置く。
 * 画面には何も描かない。
 *
 * - CLS は web-vitals と同じ決め方（入力の直後を除いた layout-shift を、間隔1秒未満・長さ5秒以内の窓でまとめ、最大の窓）。
 * - ページを離れる・隠れるときに1回だけ、群ごとのイベント名（exp49_cls_t / exp49_cls_c）で value = CLS×1000 を送る。
 *   0.1 を超えたページは exp49_cls_poor_t / exp49_cls_poor_c も送る。GA4 の標準の eventCount・eventValue と pagePath で
 *   読めるので、新しいカスタム定義は要らない。送るのは数値だけ（個人を特定する情報は送らない）。
 */
type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean };

export function Exp49Cls({ group }: { group: 't' | 'c' }) {
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    let max = 0;
    let cur = 0;
    let first = 0;
    let last = 0;
    const add = (entries: PerformanceEntryList) => {
      for (const e of entries as LayoutShift[]) {
        if (e.hadRecentInput) continue;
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
    let sent = false;
    const send = () => {
      if (sent || document.visibilityState !== 'hidden') return;
      sent = true;
      add(po.takeRecords());
      const v = Math.round(max * 1000);
      trackEvent(`exp49_cls_${group}`, { value: v, transport_type: 'beacon' });
      if (max > 0.1) trackEvent(`exp49_cls_poor_${group}`, { value: v, transport_type: 'beacon' });
    };
    document.addEventListener('visibilitychange', send);
    return () => {
      document.removeEventListener('visibilitychange', send);
      po.disconnect();
    };
  }, [group]);
  return null;
}
