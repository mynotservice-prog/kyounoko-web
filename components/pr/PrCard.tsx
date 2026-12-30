import Link from 'next/link';
import { V2Img } from '@/components/v2/V2Base';
import { PrAside, type PrEventParams } from '@/components/pr/PrAside';
import { isExternalHref, type PrPlacement } from '@/lib/pr-placements';

/**
 * 記事・駅ページに置く有償PR枠（lib/pr-placements.ts）。
 * 「PR」と提供元を必ず表示し、AdSense の広告と見た目を分ける（枠線のカード・広告ラベルは使わない）。
 *
 * href が https:// で始まる掲載は、掲載主の外部サイトへ別タブで直接リンクする（rel="sponsored noopener"）。
 *
 * 計測: 表示は `pr_impression`（PrAside）、クリックは `pr_click`
 * （data-ev を components/common/AnalyticsRouteTracker.tsx が拾う）。
 * 自社ページへのリンクの掲載は、従来どおり `internal_link_click` にも別のイベントとして載る
 * （クリック数を数えるときは2つを足さない）。外部リンクは `internal_link_click` の対象外。
 */
export function PrCard({
  pr,
  pageSlug,
  placement,
}: {
  pr: PrPlacement;
  pageSlug: string;
  placement: PrEventParams['placement'];
}) {
  const linkProps = {
    style: { display: 'flex', gap: 12, alignItems: 'center', color: 'inherit', textDecoration: 'none' },
    'data-ev': 'pr_click',
    'data-ev-pr_id': pr.id,
    'data-ev-page_slug': pageSlug,
    'data-ev-placement': placement,
  };
  const body = (
    <>
      <span
        style={{
          flex: '0 0 96px',
          width: 96,
          height: 72,
          borderRadius: 'var(--kk-r-img, 8px)',
          overflow: 'hidden',
          display: 'block',
        }}
      >
        <V2Img src={pr.img} seed={pr.id} alt="" sizes="96px" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </span>
      <span style={{ display: 'block', minWidth: 0 }}>
        <strong style={{ display: 'block', fontSize: 15, lineHeight: 1.4, color: 'var(--kk-ink)' }}>
          {pr.title}
        </strong>
        <span style={{ display: 'block', fontSize: 13, lineHeight: 1.5, color: 'var(--kk-ink-soft)', marginTop: 2 }}>
          {pr.sub}
        </span>
      </span>
    </>
  );
  return (
    <PrAside
      params={{ pr_id: pr.id, page_slug: pageSlug, placement }}
      label={`PR（提供：${pr.sponsor}）`}
      style={{
        margin: '28px 0',
        border: '1px solid var(--kk-rule)',
        borderRadius: 'var(--kk-r-ui, 10px)',
        padding: 14,
        background: 'var(--kk-paper-soft, #fff)',
      }}
    >
      <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--kk-ink-mute)' }}>
        <span className="pr-label">PR</span>
        {pr.sponsor}から対価を受けて掲載している枠です
      </p>
      {isExternalHref(pr.href) ? (
        <a href={pr.href} target="_blank" rel="sponsored noopener" {...linkProps}>
          {body}
        </a>
      ) : (
        <Link href={pr.href} {...linkProps}>
          {body}
        </Link>
      )}
    </PrAside>
  );
}
