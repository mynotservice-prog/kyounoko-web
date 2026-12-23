import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { V2Frame } from '@/components/v2/V2Frame';
import {
  TOKYO_LINES,
  getLineBySlug,
  getStationsOnLine,
} from '@/lib/tokyo-lines';
import { WARD_NAMES } from '@/lib/tokyo-stations';
import { getStationWithChains } from '@/lib/station-restaurants';
import { getIndieRestaurantsByStation } from '@/lib/indie-restaurants';
import {
  STATION_CONDITIONS,
  filterChainsByCondition,
  filterIndiesByCondition,
  type StationConditionSlug,
} from '@/lib/station-conditions';
import { isStationConditionIndexable } from '@/lib/station-cond-index';
import { getConditionStores } from '@/lib/station-cond-stores';
import { conditionEvidenceCount } from '@/lib/station-evidence';
import { AdSlot } from '@/components/ads/AdSlot';

// 路線ページの「条件で探す」セクションで露出する主要条件（4種）。
// 8種すべて出すと過剰なので、子連れニーズが強くロングテール検索ボリュームのある4つに絞る。
const FEATURED_CONDITIONS: readonly StationConditionSlug[] = [
  'baby',
  'private-room',
  'kids-menu',
  'rainy',
] as const;

export const dynamic = 'force-static';
export const revalidate = 86400;

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  // 掲載駅が0の路線（例 日暮里・舎人ライナー）は「全0駅」の空ページになるので作らない（2026-12-04）
  return TOKYO_LINES.filter((l) => getStationsOnLine(l).length > 0).map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const line = getLineBySlug(slug);
  if (!line) return { title: '路線が見つかりません', robots: { index: false } };
  const stations = getStationsOnLine(line);
  const title = `${line.name} 全${stations.length}駅 子連れランチ・ベビーカー・キッズメニュー店ガイド`;
  const description = `${line.name}沿線の${stations.length}駅で子連れOKのファミレス・カフェを駅別に掲載。キッズメニュー・子ども用の椅子・個室などは、公式で確認できたものを店ごとに表示。`;
  return {
    title,
    description,
    alternates: { canonical: `/station/line/${slug}` },
  };
}

export default async function LinePage({ params }: Props) {
  const { slug } = await params;
  const line = getLineBySlug(slug);
  if (!line) notFound();

  const stations = getStationsOnLine(line);
  if (stations.length === 0) notFound();

  // ターミナル駅・主要駅・一般駅でグループ
  const terminal = stations.filter((s) => s.scale === 'terminal');
  const major = stations.filter((s) => s.scale === 'major');
  const minor = stations.filter((s) => s.scale === 'minor');

  // 各駅の店舗数を集計してTOP3 + 集計値
  const stationStats = stations.map((s) => {
    const data = getStationWithChains(s.slug);
    const chainCount = data?.chains.length ?? 0;
    const indieCount = getIndieRestaurantsByStation(s.slug).length;
    return { station: s, chainCount, indieCount, total: chainCount + indieCount };
  });
  const top3 = [...stationStats].sort((a, b) => b.total - a.total).slice(0, 3);
  const totalShops = stationStats.reduce((sum, x) => sum + x.total, 0);
  const totalIndies = stationStats.reduce((sum, x) => sum + x.indieCount, 0);

  // 「条件で探す」セクション用: 店舗数の多い駅TOP5に対して、条件別ジャンプリンクを生成。
  // 各駅で 該当0件の条件は除外（リンク先が空ページになることを防ぐ）。
  const topStationsForConditions = [...stationStats]
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);
  const conditionJumps = topStationsForConditions.map((x) => {
    const data = getStationWithChains(x.station.slug);
    const chainsBase = data?.chains ?? [];
    const indiesBase = getIndieRestaurantsByStation(x.station.slug);
    const conds = FEATURED_CONDITIONS.map((slug) => {
      const cond = STATION_CONDITIONS.find((c) => c.slug === slug);
      if (!cond) return null;
      const cn = filterChainsByCondition(chainsBase, slug).length;
      const inn = filterIndiesByCondition(indiesBase, slug).length;
      const lcs = getConditionStores(x.station.slug, slug);
      const count = lcs ? lcs.within1000 : cn + inn;
      if (count === 0) return null;
      // 404化した noindex combo（需要なしminor駅）へリンクしない
      if (!isStationConditionIndexable(x.station.slug, slug, count, 'restaurant', x.station.scale)) {
        return null;
      }
      // 表示する件数は、設備の条件なら根拠のある店の数（lib/station-evidence.ts・2026-10-28）
      const shown =
        getConditionStores(x.station.slug, slug)?.within1000 ??
        conditionEvidenceCount(
          x.station.slug,
          slug,
          filterChainsByCondition(chainsBase, slug).map((c) => ({ slug: c.slug, name: c.name })),
          filterIndiesByCondition(indiesBase, slug),
        ) ?? count;
      return { slug, label: cond.label, count: shown };
    }).filter((c): c is { slug: StationConditionSlug; label: string; count: number } => c !== null);
    return { station: x.station, total: x.total, conds };
  }).filter((x) => x.conds.length > 0);

  // 鉄道会社の設備・料金の個別の断定は出典が無いので書かない（2026-11-02）
  const tips = ['エレベーターの位置は、鉄道会社の公式の駅構内図で確かめられます。'];

  const operatorLabel =
    line.operator === 'JR' ? 'JR東日本' :
    line.operator === 'tokyo-metro' ? '東京メトロ' :
    line.operator === 'toei' ? '都営地下鉄' : '私鉄';

  // JSON-LD（2026-08-31 追加）
  // このテンプレだけ構造化データが1つも無かった。全テンプレ中ここだけ BreadcrumbList すら
  // 欠けており、layout 由来の WebSite / Organization しか出ていなかった（41ページ）。
  // ページの中身は「路線の全駅一覧」なので ItemList がそのまま載る。
  // 生成のしかたは兄弟の app/station/[slug]/page.tsx に合わせてある。
  const lineJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${line.name} 全${stations.length}駅 子連れランチの店`,
    description: `${line.name}の各駅で、子連れで入れる飲食店を駅ごとに整理した一覧`,
    numberOfItems: stations.length,
    itemListElement: stations.map((st, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: `${st.name}駅`,
      url: `https://kyounoko.jp/station/${st.slug}`,
    })),
  };
  const lineBreadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HOME', item: 'https://kyounoko.jp/' },
      { '@type': 'ListItem', position: 2, name: '駅別子連れランチ', item: 'https://kyounoko.jp/station' },
      { '@type': 'ListItem', position: 3, name: '路線から探す', item: 'https://kyounoko.jp/station/line' },
      { '@type': 'ListItem', position: 4, name: line.name, item: `https://kyounoko.jp/station/line/${slug}` },
    ],
  };

  return (
    <>
      <V2Frame header="sub" active="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(lineJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(lineBreadcrumbLd) }} />

      <div className="container">
        <nav className="breadcrumb" aria-label="パンくず">
          <Link href="/">HOME</Link>
          <span className="sep">/</span>
          <Link href="/station">駅別ランチ</Link>
          <span className="sep">/</span>
          <Link href="/station/line">路線別</Link>
          <span className="sep">/</span>
          <span>{line.name}</span>
        </nav>
      </div>

      <section className="section">
        <div className="container-narrow">
          <header className="page-head">
            <span className="eyebrow" style={{ color: line.color }}>
              {line.operator === 'JR' ? 'JR東日本' : line.operator === 'tokyo-metro' ? '東京メトロ' : line.operator === 'toei' ? '都営地下鉄' : '私鉄'}
            </span>
            <h1 style={{ borderBottom: `4px solid ${line.color}`, paddingBottom: 12, display: 'inline-block' }}>
              {line.name}
              <small style={{ display: 'block', fontSize: '0.5em', fontWeight: 400, color: 'var(--ink-sub)', marginTop: 8 }}>
                全{stations.length}駅 子連れランチ・ベビーカー・キッズメニュー店ガイド
              </small>
            </h1>
            <p className="lead">
              {line.name}沿線で子連れランチ・カフェに使えるチェーン店＋個人店を、駅ごとにまとめました。
              キッズメニュー・子ども用の椅子・個室などは、公式で確認できたものだけを示しています。
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 18, fontSize: 13 }}>
              <span className="meta-chip clay">{operatorLabel}</span>
              <span className="meta-chip clay">全{stations.length}駅</span>
              <span className="meta-chip clay">駅×店 延べ{totalShops.toLocaleString()}件</span>
              {totalIndies > 0 && <span className="meta-chip clay">個人店{totalIndies}店</span>}
              {terminal.length > 0 && <span className="meta-chip clay">ターミナル{terminal.length}駅</span>}
            </div>
          </header>

          {/* おすすめ駅TOP3 — 子連れランチに最も使いやすい駅をスコアリング */}
          {top3.length > 0 && top3[0].total > 0 && (
            <section style={{ margin: '36px 0' }}>
              <div className="kn-section-head">
                <span className="eyebrow" style={{ color: line.color }}>RECOMMENDED · 沿線おすすめ駅</span>
                <h2>掲載の多いTOP3</h2>
                <p className="section-lede">
                  {line.name}沿線の{stations.length}駅から、掲載しているチェーン数と個人店数の合計が多い3駅です。
                </p>
              </div>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginTop: 16 }}>
                {top3.map((x, i) => (
                  <Link
                    key={x.station.slug}
                    href={`/station/${x.station.slug}`}
                    style={{
                      display: 'block',
                      background: 'var(--paper-card)',
                      border: '1px solid rgba(201,96,62,0.16)',
                      borderTop: `3px solid ${line.color}`,
                      borderRadius: 12,
                      padding: '14px 16px',
                      textDecoration: 'none',
                      color: 'var(--ink)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, color: line.color,
                        letterSpacing: '0.05em',
                      }}>#{i + 1}</span>
                      <span style={{ fontSize: 17, fontWeight: 600 }}>{x.station.name}駅</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--ink-mute)', marginBottom: 6 }}>
                      {WARD_NAMES[x.station.ward]} · {x.station.lines.length}路線乗入
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
                      <span><strong>{x.total}</strong>件</span>
                      <span style={{ color: 'var(--ink-sub)' }}>うち個人店{x.indieCount}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* 条件で探す — 主要駅×条件のロングテールジャンプ */}
          {conditionJumps.length > 0 && (
            <section style={{ margin: '36px 0' }}>
              <div className="kn-section-head">
                <span className="eyebrow" style={{ color: 'var(--sage-deep)' }}>FILTER · 条件で探す</span>
                <h2>主要駅 × 条件で絞り込む</h2>
                <p className="section-lede">
                  {line.name}沿線の主要駅から、「個室」「キッズメニュー」「雨の日」など気になる条件で直接ジャンプ。条件にマッチする店舗だけのページに飛びます。
                </p>
              </div>
              <div style={{ display: 'grid', gap: 14, marginTop: 16 }}>
                {conditionJumps.map((x) => (
                  <div
                    key={x.station.slug}
                    style={{
                      background: 'var(--paper-card)',
                      border: '1px solid rgba(143,163,126,0.22)',
                      borderLeft: `4px solid ${line.color}`,
                      borderRadius: 12,
                      padding: '14px 16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                      <Link
                        href={`/station/${x.station.slug}`}
                        style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink)', textDecoration: 'none' }}
                      >
                        {x.station.name}駅
                      </Link>
                      <span style={{ fontSize: 11, color: 'var(--ink-mute)' }}>
                        {WARD_NAMES[x.station.ward]} · {x.total}件
                      </span>
                    </div>
                    <div className="outing-chips" style={{ marginTop: 0 }}>
                      {x.conds.map((c) => (
                        <Link
                          key={c.slug}
                          href={`/station/${x.station.slug}/${c.slug}`}
                          className="outing-chip"
                          style={{ textDecoration: 'none', color: 'var(--ink-sub)' }}
                        >
                          {c.label}
                          {c.count > 0 && <span style={{
                            fontSize: 11,
                            color: 'var(--sage-deep)',
                            background: 'var(--sage-soft)',
                            padding: '1px 7px',
                            borderRadius: 999,
                            marginLeft: 2,
                          }}>
                            {c.count}
                          </span>}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 沿線使い方Tips */}
          <section style={{
            margin: '36px 0',
            padding: '20px 24px',
            background: 'linear-gradient(135deg, rgba(20,147,209,0.05), rgba(201,96,62,0.04))',
            border: '1px solid rgba(20,147,209,0.18)',
            borderRadius: 12,
          }}>
            <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 12 }}>
              {line.name}を子連れで使うTips
            </h2>
            <ul style={{ paddingLeft: 20, margin: 0, lineHeight: 1.85, fontSize: 14, color: 'var(--ink-sub)' }}>
              {tips.map((tip, i) => <li key={i} style={{ marginBottom: 6 }}>{tip}</li>)}
              <li style={{ marginBottom: 6 }}>
                沿線で「個室」「キッズメニュー」等の条件で絞りたいときは、各駅ページの<strong>条件別フィルタ</strong>から絞り込めます。
              </li>
            </ul>
          </section>

          {terminal.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 20, marginBottom: 14 }}>
                ターミナル駅 <span style={{ fontSize: 13, color: 'var(--ink-mute)', fontWeight: 400 }}>{terminal.length}駅</span>
              </h2>
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
                {terminal.map((s) => (
                  <Link key={s.slug} href={`/station/${s.slug}`} className="station-card-mini" style={{
                    background: 'var(--paper-card)',
                    border: `2px solid ${line.color}`,
                    borderRadius: 8,
                    padding: '10px 14px',
                    textDecoration: 'none',
                    color: 'var(--ink)',
                  }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{s.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-mute)', marginTop: 2 }}>{WARD_NAMES[s.ward]}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {major.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 20, marginBottom: 14 }}>
                主要駅 <span style={{ fontSize: 13, color: 'var(--ink-mute)', fontWeight: 400 }}>{major.length}駅</span>
              </h2>
              <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
                {major.map((s) => (
                  <Link key={s.slug} href={`/station/${s.slug}`} className="station-card-mini" style={{
                    background: 'var(--paper-card)',
                    border: '1px solid rgba(201,96,62,0.16)',
                    borderRadius: 8,
                    padding: '8px 12px',
                    textDecoration: 'none',
                    color: 'var(--ink)',
                  }}>
                    <div style={{ fontWeight: 500, fontSize: 14 }}>{s.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-mute)' }}>{WARD_NAMES[s.ward]}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {minor.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 20, marginBottom: 14 }}>
                その他の駅 <span style={{ fontSize: 13, color: 'var(--ink-mute)', fontWeight: 400 }}>{minor.length}駅</span>
              </h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {minor.map((s) => (
                  <Link key={s.slug} href={`/station/${s.slug}`} className="chip">
                    {s.name}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* AdSense: 路線ページ末尾の関連コンテンツ風広告 */}
          <AdSlot placement="article-related" style={{ marginTop: 32 }} />

          {/* 他の路線 */}
          <section style={{ marginTop: 48, paddingTop: 32, borderTop: '1px solid rgba(201,96,62,0.14)' }}>
            <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 12 }}>
              他の路線も見る
            </h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {TOKYO_LINES.filter((l) => l.slug !== line.slug && getStationsOnLine(l).length > 0).slice(0, 12).map((l) => (
                <Link key={l.slug} href={`/station/line/${l.slug}`} className="chip" style={{
                  borderLeft: `3px solid ${l.color}`,
                  paddingLeft: 10,
                }}>
                  {l.name}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </section>

      </V2Frame>
    </>
  );
}
