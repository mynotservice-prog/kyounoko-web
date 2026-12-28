'use client';

import { useTriedCounter, type TriedKind } from '@/hooks/useTriedCounter';
import { trackEvent } from '@/lib/analytics';

/**
 * 「やってみた」ボタン。押した本人の記録をこの端末に残す。
 */
export function TriedButton({
  kind,
  id,
  variant = 'inline',
}: {
  kind: TriedKind;
  id: string;
  variant?: 'inline' | 'card';
}) {
  const { myCount, increment } = useTriedCounter(kind, id);

  return (
    <div className={`tried-block tried-${variant}`}>
      <button
        type="button"
        className={`tried-btn ${myCount > 0 ? 'is-tried' : ''}`}
        aria-pressed={myCount > 0}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          trackEvent('tried_click', { slug: id });
          increment();
        }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        <span className="tried-label">{myCount > 0 ? 'やった' : 'やってみた'}</span>
      </button>
      {myCount > 0 && <span className="tried-note">この端末に記録しました</span>}
    </div>
  );
}
