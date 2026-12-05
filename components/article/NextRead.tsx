import Link from 'next/link';
import type { NextReadLink } from '@/lib/next-read';

/**
 * 本文の途中の「次に読む」（実験48）。文字のリンクだけ・先読みしない（Vercel のリクエストを増やさない）。
 * クリックは lib/internal-link-click.ts で placement=next-read として数える。
 */
export function NextRead({ items }: { items: NextReadLink[] }) {
  return (
    <nav className="next-read" aria-label="次に読む">
      <span className="next-read-heading">次に読む</span>
      <ul className="next-read-list">
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} prefetch={false} className="next-read-link">
              {it.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
