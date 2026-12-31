import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { V2Frame } from '@/components/v2/V2Frame';
import {
  getStationBySlug,
  TOKYO_STATIONS,
  WARD_NAMES,
} from '@/lib/tokyo-stations';
import {
  getStationWithChains,
  CHAIN_CATEGORY_LABEL,
  type Chain,
  type ChainCategory,
} from '@/lib/station-restaurants';
import { hotpepperShopHref } from '@/lib/reservation-cta';
import { affiliateClickAttrs } from '@/lib/affiliate-placement';
import {
  getIndieRestaurantsByStation,
  hotpepperNetCheckedAt,
  isHotpepperNetReservable,
  netReservableFirst,
  isHotpepperStation,
  HOTPEPPER_GENERATED_AT,
  INDIE_GENRE_LABEL,
  type IndieRestaurant,
  type IndieGenre,
} from '@/lib/indie-restaurants';
import {
  STATION_CONDITIONS,
  getConditionBySlug,
  filterChainsByCondition,
  filterIndiesByCondition,
  getConditionKind,
  type StationConditionSlug,
} from '@/lib/station-conditions';
import {
  getSpotsForStation,
  filterSpotsByCondition,
  getSpotConditionCanonicalSlug,
} from '@/lib/station-spots';
import { findStationBySlug } from '@/lib/all-stations';
import { isStationConditionIndexable } from '@/lib/station-cond-index';
import { AffiliateLinkGroup } from '@/components/affiliate/AffiliateLinkGroup';
import { AffiliateLink } from '@/components/affiliate/AffiliateLink';
import { getCatalogItems } from '@/lib/items-catalog';
import { getRestaurantBridgeOffer } from '@/lib/article-product-hints';
import { buildStationIntro, buildRestaurantInsight, insightToSentence } from '@/lib/station-insight';
import { buildRestaurantFaq, buildConditionStoresFaq, faqToJsonLd } from '@/lib/station-faq';
import { getConditionStores, getOtherVerifiedStores } from '@/lib/station-cond-stores';
import { ConditionStoreList } from '@/components/station/ConditionStoreList';
import { conditionEvidenceCount } from '@/lib/station-evidence';
import { buildStoreItemListLd, buildConditionStoresLd } from '@/lib/station-ld';
import { EvidenceChips, EVIDENCE_CHIPS_NOTE } from '@/components/station/EvidenceChips';
import { INDEXABLE_ROBOTS } from '@/lib/robots-meta';
import {
  getStationAsobiba,
  isStationAsobibaLive,
  listStationAsobibaLive,
  buildAsobibaFaq,
  buildAsobibaLd,
} from '@/lib/station-asobiba';
import { StationAsobibaView } from '@/components/station/StationAsobibaView';
import { withSpotLinks } from '@/lib/station-asobiba-spot-link';

export const dynamic = 'force-static';
export const revalidate = 86400; // 24h
// 薄ページ剪定 step3（2026-07 AdSense対策）: 事前生成する combo = index 対象のみ。
// それ以外（spot系全部・需要なしminor駅の外食系）はルーティング層で真の 404 を返す。
// noindex で隠すだけでは AdSense 審査クローラーには見えてしまうため、配信自体を止める。
export const dynamicParams = false;

type Props = {
  params: Promise<{ slug: string; condition: string }>;
};

/**
 * ビルドCPU削減（2026-06-30）: 事前生成は「index 対象の組み合わせ」だけに限定する。
 *
 * 旧実装は全駅 × N条件のうちアイテムが1件以上ある combo を全て SSG していたが、
 * その大半は二段ゲート（lib/station-cond-index.ts）で noindex になる死蔵 long-tail で、
 * それを毎ビルド焼くことがビルドCPU（請求の主因）を押し上げていた。
 *
 * 判定は generateMetadata / sitemap.ts と同じ isStationConditionIndexable に委譲して
 * ドリフトを防ぐ。spot 系は同関数が常に noindex を返すため事前生成対象は restaurant 系のみ。
 * 事前生成から外れた combo は dynamicParams=true により初回アクセス時にオンデマンド生成され、
 * ISR + CDN にキャッシュされる（noindex なのでクロール頻度も低く実行時コストはほぼゼロ）。
 */
export async function generateStaticParams() {
  const params: Array<{ slug: string; condition: string }> = [];
  // restaurant 系のデータ（チェーン店・個人店）は Tokyo 駅のみ存在する。
  // spot 系は isStationConditionIndexable が常に false のため、ここでは生成しない。
  for (const station of TOKYO_STATIONS) {
    const data = getStationWithChains(station.slug);
    const chains = data?.chains ?? [];
    const indies = getIndieRestaurantsByStation(station.slug);
    for (const cond of STATION_CONDITIONS) {
      const kind = getConditionKind(cond.slug);
      if (kind !== 'restaurant') continue;
      // generateMetadata の noindex 判定と同一の matched 件数（条件フィルタ後）。
      const matchedCount =
        filterChainsByCondition(chains, cond.slug).length +
        filterIndiesByCondition(indies, cond.slug).length;
      if (isStationConditionIndexable(station.slug, cond.slug, matchedCount, kind, station.scale)) {
        params.push({ slug: station.slug, condition: cond.slug });
      }
    }
  }
  // 駅×子供の遊び場（施設台帳のある駅だけ・実験47）
  for (const s of listStationAsobibaLive()) params.push({ slug: s, condition: 'asobiba' });
  return params;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, condition } = await params;
  const kind = getConditionKind(condition as StationConditionSlug);
  // restaurant 系はTokyo駅のみ。spot 系は全駅対応のため findStationBySlug を使う
  const station = kind === 'restaurant' ? getStationBySlug(slug) : null;
  const anyStation = kind === 'spot' ? findStationBySlug(slug) : null;
  const cond = getConditionBySlug(condition);
  if ((!station && !anyStation) || !cond) {
    return {
      title: 'ページが見つかりません',
      robots: { index: false, follow: false },
    };
  }
  // 駅×子供の遊び場（施設台帳型・実験47）。題は検索の語「<駅> 子供 遊び場」に合わせ、件数と公式で確かめた設備を出す
  if (condition === 'asobiba' && isStationAsobibaLive(slug)) {
    const a = getStationAsobiba(slug)!;
    const nm = anyStation!.name;
    const c = a.counts;
    const parks = a.facilities.filter((f) => f.kind === 'park').length;
    // 公式に無料と書かれた施設が3か所以上ある駅だけ、題に無料の数を出す（少ない数は弱く見える）
    const mix = [c.free >= 3 ? `無料${c.free}` : null, c.indoor > 0 ? `屋内${c.indoor}` : null, parks > 0 ? `公園${parks}` : null].filter(Boolean).join('・');
    const title = `${nm}駅周辺の子供の遊び場${c.total}か所｜${mix}・子連れで何分`;
    const description = `${nm}駅から直線1.2km以内の子供の遊び場${c.total}か所を、区や施設の公式で1件ずつ確かめて駅に近い順に掲載。${c.free > 0 ? `公式に無料とある施設${c.free}か所、` : ''}屋内${c.indoor}か所、授乳室の記載${c.nursingRoom}か所。子連れで歩く目安の時間と料金・対象年齢つき。`;
    const ogImages = [{ url: `/api/og?title=${encodeURIComponent(`${nm}駅周辺の子供の遊び場${c.total}か所`)}`, width: 1200, height: 630 }];
    return {
      title,
      description,
      alternates: { canonical: `/station/${slug}/asobiba` },
      robots: INDEXABLE_ROBOTS,
      openGraph: { title, description, type: 'article', url: `https://kyounoko.jp/station/${slug}/asobiba`, images: ogImages },
      twitter: { card: 'summary_large_image', title, description, images: ogImages.map((i) => i.url) },
    };
  }
  const wardName = station ? (WARD_NAMES[station.ward] ?? '') : (anyStation?.regionLabel ?? '');
  const stationName = (station ?? anyStation)!.name;
  // index/noindex は二段ゲート（lib/station-cond-index.ts）で判定。sitemap.ts と共通。
  // 需要実績(GSC90日) or matched件数>=閾値 のみ index。薄い死蔵 long-tail は noindex。
  let matchedCount = 0;
  // 題名に出す件数。設備の条件（キッズメニュー・0-1歳・個室・雨の日）は根拠のある店の数だけ
  // （lib/station-evidence.ts・2026-10-28）。配信の判定は matchedCount のまま（Phase 2 で切り替える）。
  let titleCount = 0;
  if (kind === 'restaurant' && station) {
    const stationData = getStationWithChains(station.slug);
    const chains = stationData
      ? filterChainsByCondition(stationData.chains, condition as StationConditionSlug)
      : [];
    const indies = filterIndiesByCondition(
      getIndieRestaurantsByStation(station.slug),
      condition as StationConditionSlug,
    );
    matchedCount = chains.length + indies.length;
    // 店単位で作り直した面は、根拠のある店の数（1km以内）
    titleCount = getConditionStores(station.slug, condition)?.within1000 ?? conditionEvidenceCount(station.slug, condition, chains, indies) ?? matchedCount;
  } else if (kind === 'spot' && anyStation) {
    const { all: spotsAll } = getSpotsForStation(slug);
    const spotsMatched = filterSpotsByCondition(spotsAll, condition as StationConditionSlug);
    matchedCount = spotsMatched.length;
  }
  // タイトル/ディスクリプションは matchedCount 確定後に組む。
  //
  // 2026-07-31 改善: 旧タイトルは条件によらず末尾が
  // 「子連れOKランチ・カフェ｜ベビーカーOK店ガイド」で固定だったため、
  //   - 焼肉/回転寿司のページにも「ランチ・カフェ」が付いて意図とズレる
  //   - 「OK」が1タイトルに3回出る
  //   - 全条件ページでタイトル末尾30文字が同一（条件間 near-duplicate）
  //   - GSCで実際に受けている「離乳食」がタイトルに無い
  // という問題があった。条件名＋該当件数（ページごとに必ず異なる）＋
  // 実際に検索される語（離乳食・ベビーチェア）で組み直す。
  const countPart = titleCount > 0 ? `${titleCount}軒` : '';
  const title =
    kind === 'spot'
      ? `${stationName}駅 ${cond.titlePart}｜${wardName}の子連れスポットガイド`
      : `${stationName}駅の${cond.titleNoun}${countPart}｜離乳食持込・ベビーチェア`;
  const description =
    kind === 'spot'
      ? `${stationName}駅周辺で${cond.metaPart}を厳選。${cond.description}${wardName}の${cond.label}を探すならまずここから。`
      : `${stationName}駅周辺の${cond.label}を${countPart ? `${countPart}` : ''}掲載。${cond.description}${wardName}で${cond.label}を探すならここから。`;

  // 剪定(2026-06): スポット系は常にnoindex / 外食系は需要実績 or (主要駅×matched>=閾値)のみindex。
  const shouldNoindex = !isStationConditionIndexable(
    slug,
    condition,
    matchedCount,
    kind,
    station?.scale,
  );

  // スポット系条件は区市町村単位のデータで同区の駅が重複しがちなため、
  // 同区×同条件の重複グループは代表駅へ canonical を集約する（重複コンテンツ対策）。
  const canonicalSlug =
    kind === 'spot'
      ? getSpotConditionCanonicalSlug(slug, condition as StationConditionSlug)
      : slug;

  // 2026-08-31: 全ページ監査で og:image 欠落 2,061本のうち 1,462本がこの条件ページだった。
  // /station/ は3週で唯一プラス成長している面なのに、SNS・LINE共有とDiscoverで画像が出ていない。
  // spot/[slug] と同じ /api/og を配線する（noindex ページにも付ける — 共有はされるため）。
  const ogImage = `/api/og?title=${encodeURIComponent(`${stationName}駅 ${cond.label}｜${wardName}`)}`;
  const ogImages = [{ url: ogImage, width: 1200, height: 630 }];

  return {
    title,
    description,
    alternates: { canonical: `/station/${canonicalSlug}/${condition}` },
    robots: shouldNoindex ? { index: false, follow: true } : INDEXABLE_ROBOTS,
    openGraph: {
      title,
      description,
      type: 'article',
      url: `https://kyounoko.jp/station/${slug}/${condition}`,
      images: ogImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
  };
}


export default async function StationConditionPage({ params }: Props) {
  const { slug, condition } = await params;
  const station = getStationBySlug(slug);
  if (!station) notFound();
  const cond = getConditionBySlug(condition);
  if (!cond) notFound();

  const conditionSlug: StationConditionSlug = cond.slug;
  const kind = getConditionKind(conditionSlug);

  // ---- 薄ページ剪定 step3（2026-07 AdSense対策）: noindex 対象は配信自体を止める ----
  // AdSense の審査クローラーは noindex を考慮せずページ実体を見るため、
  // 死蔵 long-tail は 404 で面から消す。spot 系は常に noindex（GSC90日でクリック約1）
  // なので全て 404。SEO への影響はゼロ。
  if (kind === 'spot') {
    // 例外: 施設台帳のある駅の子供の遊び場（実験47・2026-11-27）
    if (conditionSlug === 'asobiba' && isStationAsobibaLive(slug)) {
      return <StationAsobibaPage slug={slug} />;
    }
    notFound();
  }

  const data = getStationWithChains(slug);
  if (!data) notFound();

  const allIndies = getIndieRestaurantsByStation(slug);
  const chains = filterChainsByCondition(data.chains, conditionSlug);
  const indies = filterIndiesByCondition(allIndies, conditionSlug);

  // 店単位で作り直した面（照合済みの駅×6条件・2026-10-28 Phase 2）は、根拠のある店の数で数える。
  // 配信の判定は isStationConditionIndexable（下）が stationConditionServeMode に委ねる。0店の面も配信する場合がある（少数掲載型）。
  const cs = getConditionStores(slug, conditionSlug);

  // 0件の組み合わせは generateStaticParams で除外しているが、念のため
  if (!cs && chains.length + indies.length === 0) notFound();

  // 該当店舗数（noindex 判定と同じロジック）。3件未満なら薄いコンテンツの旨を案内バナーで表示。
  const matchedCount = cs ? cs.within1000 : chains.length + indies.length;
  const isThinResult = matchedCount < 3;
  // 条件に合う店が少ない面（0〜2店）は、駅の近くのほかの実在店も案内する（「何も無い」と読めないように・2026-10-29）
  const others = cs && isThinResult ? getOtherVerifiedStores(slug, conditionSlug) : null;

  // 外食系も二段ゲート（需要実績 or 主要駅×3件以上）を通らない noindex 対象は 404。
  // index 対象 1,482 ページ＋需要 allowlist は従来どおり配信され、SEO には影響しない。
  if (!isStationConditionIndexable(slug, conditionSlug, matchedCount, kind, station.scale)) {
    notFound();
  }

  const wardName = WARD_NAMES[station.ward] ?? '';

  // 駅・エリア導入文（駅の実データから生成）と、該当店セットの集計インサイト。
  // 後者は駅×条件ごとに必ず異なるデータ由来サマリーで、filtered view の重複感を解消する。
  const stationIntro = buildStationIntro({
    stationName: station.name,
    wardName,
    lines: station.lines,
    scale: station.scale,
    familyFriendly: station.familyFriendly,
  });
  const insight = cs
    ? {
        total: cs.within1000,
        stats: [
          { label: '駅前・徒歩圏（800m以内）', count: cs.within800 },
          { label: '少し歩く（800m〜1km）', count: cs.within1000 - cs.within800 },
          { label: 'チェーン（公式で実在を確認）', count: cs.stores.filter((x) => x.kind === 'chain').length },
          { label: '個人店（ホットペッパー掲載）', count: cs.stores.filter((x) => x.kind === 'indie').length },
        ].filter((x) => x.count > 0),
        priceText: null,
      }
    : buildRestaurantInsight(slug, chains, indies);
  const insightText = insightToSentence(insight, cond.label, '店');

  // 該当店の実データのみから組むページ固有FAQ（捏造ゼロ・該当0件の設問は出さない）。
  // 境界ページ（該当3件前後）に固有の実質コンテンツと AEO 用の明示的 Q&A を与える。
  const faqItems = cs
    ? buildConditionStoresFaq(station.name, cond.label, cs, others ?? undefined)
    : buildRestaurantFaq(slug, station.name, cond.label, chains, indies);
  const faqLd = faqToJsonLd(faqItems);

  // チェーンをカテゴリ別にグルーピング
  const byCategory = new Map<ChainCategory, Chain[]>();
  for (const c of chains) {
    if (!byCategory.has(c.category)) byCategory.set(c.category, []);
    byCategory.get(c.category)!.push(c);
  }

  // 個人店をジャンル別にグルーピング
  const indiesByGenre = new Map<IndieGenre, IndieRestaurant[]>();
  for (const r of netReservableFirst(slug, indies)) {
    if (!indiesByGenre.has(r.genre)) indiesByGenre.set(r.genre, []);
    indiesByGenre.get(r.genre)!.push(r);
  }

  // 同じ駅の他条件 — 配信対象（indexable）のみに絞り、回遊価値の高い順（件数降順）で上位3件。
  // 404化した noindex combo へリンクしないよう、二段ゲートと同じ判定でフィルタする。
  const otherConditions = STATION_CONDITIONS.filter((c) => c.slug !== conditionSlug)
    .map((c) => {
      const ocs = getConditionStores(slug, c.slug);
      if (ocs) return { cond: c, count: ocs.within1000 };
      const cn = filterChainsByCondition(data.chains, c.slug).length;
      const inn = filterIndiesByCondition(allIndies, c.slug).length;
      return { cond: c, count: cn + inn };
    })
    .filter(
      (x) =>
        x.count >= 3 &&
        isStationConditionIndexable(slug, x.cond.slug, x.count, getConditionKind(x.cond.slug), station.scale),
    )
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  // 同じ条件で探せる近隣駅: 同区内優先、不足分は同region(=東京23区)から補完。
  // matchedCount>=3 のみを対象とし、回遊しても薄ページに送らない（404体験防止）。
  type NeighborCandidate = { station: typeof TOKYO_STATIONS[number]; count: number };
  const neighborSameCondition: NeighborCandidate[] = [];
  const seenSlugs = new Set<string>([station.slug]);

  const collectNeighbors = (filter: (s: typeof TOKYO_STATIONS[number]) => boolean) => {
    for (const s of TOKYO_STATIONS) {
      if (seenSlugs.has(s.slug)) continue;
      if (!filter(s)) continue;
      const ncs = getConditionStores(s.slug, conditionSlug);
      let cnt: number;
      if (ncs) {
        cnt = ncs.within1000;
      } else {
        const sd = getStationWithChains(s.slug);
        const sc = sd?.chains ?? [];
        const si = getIndieRestaurantsByStation(s.slug);
        cnt = filterChainsByCondition(sc, conditionSlug).length + filterIndiesByCondition(si, conditionSlug).length;
      }
      // 404化した noindex combo へ送らない（近隣駅も indexable のみ）
      if (cnt >= 3 && isStationConditionIndexable(s.slug, conditionSlug, cnt, 'restaurant', s.scale)) {
        neighborSameCondition.push({ station: s, count: cnt });
        seenSlugs.add(s.slug);
      }
    }
  };
  // 1st: 同区
  collectNeighbors((s) => s.ward === station.ward);
  // 2nd fallback: 同region(東京23区) — 5件に満たない場合のみ
  if (neighborSameCondition.length < 5) {
    collectNeighbors((s) => s.ward !== station.ward);
  }
  // 件数の多い順で上位5
  neighborSameCondition.sort((a, b) => b.count - a.count);
  const topNeighbors = neighborSameCondition.slice(0, 5);

  // JSON-LD ItemList（店単位。lib/station-ld.ts）
  const jsonLd = cs
    ? buildConditionStoresLd(cs, `${station.name}駅 ${cond.titlePart}子連れランチ`, `${station.name}駅周辺の${cond.label}の店舗リスト`)
    : buildStoreItemListLd(
        slug,
        chains,
        indies,
        `${station.name}駅 ${cond.titlePart}子連れランチ`,
        `${station.name}駅周辺の${cond.label}の店舗リスト`,
      );
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HOME', item: 'https://kyounoko.jp/' },
      { '@type': 'ListItem', position: 2, name: '駅別子連れランチ', item: 'https://kyounoko.jp/station' },
      { '@type': 'ListItem', position: 3, name: `${station.name}駅`, item: `https://kyounoko.jp/station/${slug}` },
      { '@type': 'ListItem', position: 4, name: cond.label, item: `https://kyounoko.jp/station/${slug}/${condition}` },
    ],
  };

  return (
    <>
      <V2Frame header="sub" active="home">
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

      <div className="container">
        <nav className="breadcrumb" aria-label="パンくず">
          <Link href="/">HOME</Link>
          <span className="sep">/</span>
          <Link href="/station">駅別ランチ</Link>
          <span className="sep">/</span>
          <Link href={`/station/${slug}`}>{station.name}駅</Link>
          <span className="sep">/</span>
          <span>{cond.label}</span>
        </nav>
      </div>

      <section className="section">
        <div className="container-narrow">
          <header className="page-head">
            <span className="eyebrow">{wardName} · {station.name}駅 / 条件で絞る</span>
            <h1>
              {station.name}駅 {cond.titlePart}子連れOKランチ・カフェ
              <small style={{ display: 'block', fontSize: '0.5em', fontWeight: 400, color: 'var(--ink-sub)', marginTop: 8 }}>
                {cond.tagline}
              </small>
            </h1>
            <p className="lead">
              {cond.description}
              {wardName}で{cond.label}のお店選びに迷ったらまずここから。
            </p>

            {/* 駅・エリア導入文（駅の実データ由来） */}
            <p
              className="station-intro"
              style={{
                fontSize: 14,
                color: 'var(--ink-sub)',
                lineHeight: 1.85,
                marginTop: 14,
                paddingLeft: 12,
                borderLeft: '3px solid rgba(201,96,62,0.30)',
              }}
            >
              {stationIntro}
            </p>

            {/* 集計インサイト（駅×条件ごとに固有のデータ由来サマリー） */}
            {insightText && (
              <div
                className="station-insight"
                style={{
                  marginTop: 16,
                  padding: '14px 16px',
                  background: 'var(--paper-card)',
                  border: '1px solid rgba(201,96,62,0.16)',
                  borderRadius: 10,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--clay-deep)', marginBottom: 6 }}>
                  この条件のデータ
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--ink-sub)', lineHeight: 1.8, margin: 0 }}>
                  {insightText}
                </p>
                {insight.stats.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                    {insight.stats.map((s) => (
                      <span
                        key={s.label}
                        style={{
                          fontSize: 11.5,
                          background: 'rgba(201,96,62,0.08)',
                          color: 'var(--clay-deep)',
                          padding: '3px 9px',
                          borderRadius: 999,
                        }}
                      >
                        {s.label} {s.count}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {cs && isThinResult && (
              <div
                role="status"
                style={{
                  marginTop: 16,
                  padding: '14px 16px',
                  background: 'var(--peach-soft)',
                  color: 'var(--clay)',
                  border: '1px solid rgba(201,96,62,0.20)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  lineHeight: 1.7,
                }}
              >
                {cs.within1000 === 0 ? (
                  <>{station.name}駅から直線1km以内で、{cond.label}に当てはまると確かめられた店は<strong>ありませんでした</strong>。</>
                ) : (
                  <>{station.name}駅から直線1km以内で、{cond.label}に当てはまると確かめられた店は<strong>{cs.within1000}店</strong>です。</>
                )}
                {others && others.total > 0 && (
                  <>
                    {cond.label}以外なら、
                    {others.stores.slice(0, 3).map((o) => o.name).join('・')}
                    など<strong>{others.total}店</strong>を駅の近くで確認しています（下の一覧）。
                  </>
                )}
                近くの駅や、同じ駅のほかの条件のページもご覧ください。
                <Link href={`/station/${slug}`} style={{ color: 'var(--clay-deep)', fontWeight: 600, margin: '0 2px' }}>
                  {station.name}駅のページ
                </Link>
                には、駅の近くの子連れOKの店をまとめています。
              </div>
            )}
            {!cs && isThinResult && (
              <div
                role="status"
                style={{
                  marginTop: 16,
                  padding: '14px 16px',
                  background: 'var(--peach-soft)',
                  color: 'var(--clay)',
                  border: '1px solid rgba(201,96,62,0.20)',
                  borderRadius: 10,
                  fontSize: 13.5,
                  lineHeight: 1.7,
                }}
              >
                現在この条件で掲載している店は <strong>{matchedCount}件</strong>です。
                より多くの選択肢は
                <Link href={`/station/${slug}`} style={{ color: 'var(--clay-deep)', fontWeight: 600, margin: '0 2px' }}>
                  駅トップに戻る
                </Link>
                や
                <Link href={`/station/${slug}`} style={{ color: 'var(--clay-deep)', fontWeight: 600, margin: '0 2px' }}>
                  同じエリアの近隣駅一覧
                </Link>
                をご覧ください。
              </div>
            )}

            <div className="station-summary" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 20 }}>
              {cs ? (
                <>
                  <span className="meta-chip clay">1km以内 {cs.within1000}店</span>
                  {cs.within800 > 0 && <span className="meta-chip clay">800m以内 {cs.within800}店</span>}
                </>
              ) : (
                <>
                  {chains.length > 0 && <span className="meta-chip clay">チェーン{chains.length}ブランド</span>}
                  {indies.length > 0 && <span className="meta-chip clay">個人店{indies.length}店</span>}
                </>
              )}
              {station.scale === 'terminal' && <span className="meta-chip clay">ターミナル駅</span>}
              {station.scale === 'major' && <span className="meta-chip clay">主要駅</span>}
            </div>
          </header>

          {/* 店単位で作り直した面: 店の一覧（根拠つき・距離の段ごと） */}
          {cs && (
            <ConditionStoreList
              cs={cs}
              conditionLabel={cond.label}
              stationName={station.name}
              stationSlug={slug}
              others={others ?? undefined}
            />
          )}

          {/* チェーン店リスト（条件 'indie' 以外・作り直しの対象外の面） */}
          {!cs && chains.length > 0 && (
            <p style={{ fontSize: 12.5, color: 'var(--ink-mute)', lineHeight: 1.7, margin: '0 0 16px' }}>{EVIDENCE_CHIPS_NOTE}</p>
          )}
          {!cs && Array.from(byCategory.entries()).map(([cat, list]) => (
            <section key={cat} className="station-category" style={{ marginBottom: 36 }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 22, marginBottom: 16 }}>
                {CHAIN_CATEGORY_LABEL[cat]} <span style={{ fontSize: 14, color: 'var(--ink-mute)', fontWeight: 400 }}>{list.length}チェーン</span>
              </h2>
              <div className="station-chains" style={{ display: 'grid', gap: 14 }}>
                {list.map((c) => (
                  <article key={c.slug} className="station-chain-card" style={{
                    background: 'var(--paper-card)',
                    border: '1px solid rgba(201,96,62,0.16)',
                    borderRadius: 12,
                    padding: '16px 18px',
                  }}>
                    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <h3 style={{ fontSize: 17, fontWeight: 600, margin: 0 }}>{c.name}</h3>
                    </header>
                    <p style={{ fontSize: 14, color: 'var(--ink-sub)', lineHeight: 1.7, marginTop: 0, marginBottom: 12 }}>
                      {c.description}
                    </p>
                    <div className="station-chain-meta" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                      <EvidenceChips
                        stationSlug={slug}
                        chainSlug={c.slug}
                        className=""
                        style={{ background: '#E3F2FD', color: '#1565C0', padding: '4px 10px', borderRadius: 999 }}
                      />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}

          {/* 個人店リスト（作り直しの対象外の面） */}
          {!cs && indies.length > 0 && (
            <section className="station-indies" style={{
              marginTop: 8,
              marginBottom: 36,
              paddingTop: 32,
              borderTop: '2px dashed rgba(201,96,62,0.18)',
            }}>
              <header style={{ marginBottom: 24 }}>
                <span className="eyebrow" style={{ color: 'var(--clay-deep)' }}>{isHotpepperStation(slug) ? 'ホットペッパー掲載・お子様連れOK' : 'チェーンじゃない、ローカルの実力店'}</span>
                <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 24, marginTop: 6, marginBottom: 8 }}>
                  {isHotpepperStation(slug) ? `${station.name}駅近くの子連れOKのお店` : `${station.name}駅の個人店・話題店`} <span style={{ fontSize: 14, color: 'var(--ink-mute)', fontWeight: 400 }}>{indies.length}店</span>
                </h2>
                <p style={{ fontSize: 14, color: 'var(--ink-sub)', lineHeight: 1.7, margin: 0 }}>
                  {isHotpepperStation(slug)
                    ? `ホットペッパーグルメの店舗情報で「お子様連れOK・歓迎」かつランチ営業ありと掲載されている、${station.name}駅から近いお店のうち、${cond.label}条件に合う店舗です。`
                    : `雑誌・TV・SNSで取り上げられた${station.name}エリアの実力店から、${cond.label}条件に合う店舗を厳選。`}
                  <small style={{ display: 'block', marginTop: 6, fontSize: 12, color: 'var(--ink-mute)' }}>
                    {hotpepperNetCheckedAt(slug) && `ジャンルごとに、ネット予約できるお店を先に並べています（予約の可否は${hotpepperNetCheckedAt(slug)}確認）。`}
                    {isHotpepperStation(slug) && 'お店へのリンクには広告を含みます。'}
                    {isHotpepperStation(slug)
                      ? `※ ホットペッパーグルメの店舗掲載情報（${HOTPEPPER_GENERATED_AT}取得）。ベビーカーでの入店可否やキッズメニューは掲載がないため、店舗へ事前確認をおすすめします。`
                      : '※ 設備情報は公式・取材情報ベース。お子様連れ利用は店舗への事前確認をおすすめします。'}
                  </small>
                </p>
              </header>

              {Array.from(indiesByGenre.entries()).map(([genre, list]) => (
                <section key={genre} style={{ marginBottom: 28 }}>
                  <h3 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 12, color: 'var(--clay-deep)' }}>
                    {INDIE_GENRE_LABEL[genre]} <span style={{ fontSize: 12, color: 'var(--ink-mute)', fontWeight: 400 }}>{list.length}店</span>
                  </h3>
                  <div style={{ display: 'grid', gap: 14 }}>
                    {list.map((r, idx) => (
                      <article key={`${genre}-${idx}-${r.name}`} style={{
                        background: '#fffaf6',
                        border: '1px solid rgba(201,96,62,0.20)',
                        borderRadius: 12,
                        padding: '16px 18px',
                      }}>
                        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                          <h4 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                            {r.name}
                            {r.popular && <span style={{
                              marginLeft: 8, fontSize: 11, padding: '2px 8px', borderRadius: 999,
                              background: '#FFEBEE', color: '#C62828', fontWeight: 500,
                            }}>話題店</span>}
                          </h4>
                          {r.priceLunch && <span style={{ fontSize: 12, color: 'var(--ink-mute)' }}>ランチ {r.priceLunch}</span>}
                        </header>
                        <div style={{ fontSize: 12, color: 'var(--ink-mute)', marginBottom: 8 }}>{r.area}</div>
                        <p style={{ fontSize: 13.5, color: 'var(--ink-sub)', lineHeight: 1.75, margin: '0 0 10px' }}>
                          {r.description}
                        </p>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                          {r.strollerOk && <span style={{ background: '#E8F5E9', color: '#2E7D32', padding: '3px 9px', borderRadius: 999 }}>ベビーカー◎</span>}
                          {r.kidsMenu && <span style={{ background: '#E3F2FD', color: '#1565C0', padding: '3px 9px', borderRadius: 999 }}>キッズメニュー</span>}
                          {hotpepperNetCheckedAt(slug) && isHotpepperNetReservable(r) && <span style={{ background: '#E8F5E9', color: '#2E7D32', padding: '3px 9px', borderRadius: 999 }}>ネット予約可</span>}
                          {r.childNote && <span style={{ background: '#E8F5E9', color: '#2E7D32', padding: '3px 9px', borderRadius: 999 }}>{r.childNote}</span>}
                          {r.privateRoom && <span style={{ background: '#FFF3E0', color: '#E65100', padding: '3px 9px', borderRadius: 999 }}>{r.source === 'hotpepper' ? '個室あり' : '個室・座敷'}</span>}
                          {r.barrierFree && <span style={{ background: '#F3E5F5', color: '#6A1B9A', padding: '3px 9px', borderRadius: 999 }}>バリアフリー</span>}
                          {!r.childNote && !r.strollerOk && !r.kidsMenu && !r.privateRoom && (
                            <span style={{ color: 'var(--ink-mute)', fontSize: 11 }}>※ 子連れ利用は要事前確認</span>
                          )}
                        </div>
                        {r.childComment && <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--ink-mute)' }}>お店より（子連れについて）: {r.childComment}</p>}
                        {r.source === 'hotpepper' && r.url && (() => {
                          const { href, affiliate } = hotpepperShopHref(r.url);
                          return (
                            <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700 }}>
                              <a
                                href={href}
                                target="_blank"
                                rel={affiliate ? 'sponsored noopener' : 'nofollow noopener'}
                                style={{ color: 'var(--clay-deep)' }}
                                {...(affiliate ? affiliateClickAttrs('station-condition-shops', 'hotpepper-shop') : {})}
                              >
                                ホットペッパーで店舗情報・予約を見る →
                              </a>
                            </p>
                          );
                        })()}
                      </article>
                    ))}
                  </div>
                </section>
              ))}
              {isHotpepperStation(slug) && (
                <p style={{ margin: '16px 0 0', fontSize: 11, color: 'var(--ink-mute)', textAlign: 'right' }}>
                  <a href="http://webservice.recruit.co.jp/" target="_blank" rel="nofollow noopener" style={{ color: 'inherit' }}>
                    Powered by ホットペッパーグルメ Webサービス
                  </a>
                </p>
              )}
            </section>
          )}

          {/* 同じ条件で探せる近隣駅（カード形式・5件） */}
          {topNeighbors.length > 0 && (
            <section className="station-related" style={{
              marginTop: 36,
              paddingTop: 32,
              borderTop: '1px solid rgba(201,96,62,0.14)',
            }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 6 }}>
                同じ条件で探せる近隣駅
              </h2>
              <p style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 0, marginBottom: 14 }}>
                {wardName ? `${wardName}を中心に、` : ''}「{cond.label}」で店舗が3件以上ある駅をピックアップ。
              </p>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12,
              }}>
                {topNeighbors.map(({ station: s, count }) => {
                  const sameWard = s.ward === station.ward;
                  const sWardName = WARD_NAMES[s.ward] ?? '';
                  return (
                    <Link
                      key={s.slug}
                      href={`/station/${s.slug}/${conditionSlug}`}
                      className="condition-card"
                      style={{
                        display: 'block',
                        background: 'var(--paper-card)',
                        border: '1px solid rgba(201,96,62,0.20)',
                        borderRadius: 12,
                        padding: '14px 16px',
                        textDecoration: 'none',
                        color: 'inherit',
                      }}
                    >
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 8,
                        marginBottom: 6,
                      }}>
                        <strong style={{ fontSize: 15 }}>{s.name}駅</strong>
                        <span style={{
                          fontSize: 11,
                          background: 'rgba(201,96,62,0.10)',
                          color: 'var(--clay-deep)',
                          padding: '2px 8px',
                          borderRadius: 999,
                          whiteSpace: 'nowrap',
                        }}>{count}店</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-sub)', lineHeight: 1.5 }}>
                        {sWardName}{sameWard ? '（同区内）' : ''} · {cond.label}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* 子連れ外食お助けグッズ（restaurant 系条件は全て外食文脈なので常時表示） */}
          <section style={{
            marginTop: 36,
            paddingTop: 32,
            borderTop: '1px solid rgba(201,96,62,0.14)',
          }}>
            <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 6 }}>
              子連れ外食を乗り切るお助けグッズ
            </h2>
            <p style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 0, marginBottom: 14 }}>
              ベビーチェアが無い店でも安心。持っていくと外食がぐっとラクになる定番。
            </p>
            <AffiliateLinkGroup
              placement="station-condition-items"
              amazonAlt={false} /* 駅の面は実験42・47 の対象。Amazon は並べない */
              items={getCatalogItems('gaishoku').slice(0, 3).map((it) => ({
                href: it.href,
                title: it.name,
                subtitle: it.subtitle,
                price: it.price,
                provider: it.provider,
                pr: false,
              }))}
            />
            {(() => {
              const bridge = getRestaurantBridgeOffer(conditionSlug, 'gaishoku', cond.label);
              return bridge ? (
                <div style={{ marginTop: 16 }}>
                  <p style={{ fontSize: 13, color: 'var(--ink-mute)', margin: '0 0 10px' }}>
                    外食が増える時期は、家の食事を宅配でラクにするご家庭も。
                  </p>
                  <AffiliateLink {...bridge} placement="station-condition-bridge" />
                </div>
              ) : null;
            })()}
          </section>

          {/* ページ固有FAQ（該当店の実データ由来。AEO＋FAQPage構造化用の可視コンテンツ） */}
          {faqItems.length > 0 && (
            <section className="station-faq" style={{
              marginTop: 36,
              paddingTop: 32,
              borderTop: '1px solid rgba(201,96,62,0.14)',
            }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 6 }}>
                {station.name}駅 {cond.label}のよくある質問
              </h2>
              <p style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 0, marginBottom: 14 }}>
                このページに掲載中の店舗データから回答しています。設備・メニューは変更される場合があるため、来店前に各店の最新情報もご確認ください。
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {faqItems.map((q, i) => (
                  <details
                    key={i}
                    className="faq-item"
                    style={{
                      background: 'var(--paper-card)',
                      border: '1px solid rgba(201,96,62,0.16)',
                      borderRadius: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <summary style={{
                      padding: '14px 16px',
                      fontWeight: 600,
                      fontSize: 14,
                      cursor: 'pointer',
                    }}>
                      {q.question}
                    </summary>
                    <div style={{
                      padding: '0 16px 16px',
                      fontSize: 13.5,
                      color: 'var(--ink-sub)',
                      lineHeight: 1.85,
                    }}>
                      {q.answer}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* 同じ駅で別の条件を試す（チップ形式・3件） */}
          {otherConditions.length > 0 && (
            <section className="station-other-conditions" style={{
              marginTop: 36,
              paddingTop: 32,
              borderTop: '1px solid rgba(201,96,62,0.14)',
            }}>
              <h2 style={{ fontFamily: 'var(--font-mincho)', fontSize: 18, marginBottom: 6 }}>
                同じ駅で別の条件を試す
              </h2>
              <p style={{ fontSize: 13, color: 'var(--ink-mute)', marginTop: 0, marginBottom: 14 }}>
                {station.name}駅周辺で店舗が3件以上ある条件から、回遊価値の高いものを抜粋。
              </p>
              <div className="chip-group" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {otherConditions.map(({ cond: oc, count }) => (
                  <Link
                    key={oc.slug}
                    href={`/station/${slug}/${oc.slug}`}
                    className="chip"
                    aria-label={`${station.name}駅 ${oc.label} ${count}店`}
                  >
                    {oc.label}
                    <span style={{
                      marginLeft: 6,
                      fontSize: 11,
                      color: 'var(--clay-deep)',
                      fontWeight: 600,
                    }}>{count}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* 戻る（駅一覧/駅トップ/路線一覧へのリンク） */}
          <section style={{
            marginTop: 36,
            padding: '24px 0',
            textAlign: 'center',
            color: 'var(--ink-sub)',
            borderTop: '1px solid rgba(201,96,62,0.14)',
          }}>
            <p style={{ fontSize: 14, lineHeight: 2 }}>
              <Link href={`/station/${slug}`} style={{ color: 'var(--clay-deep)' }}>← {station.name}駅トップに戻る</Link>
              {' / '}
              <Link href="/station" style={{ color: 'var(--clay-deep)' }}>駅別ガイド一覧</Link>
              {' / '}
              <Link href="/station/line" style={{ color: 'var(--clay-deep)' }}>路線一覧</Link>
            </p>
          </section>
        </div>
      </section>

      </V2Frame>
    </>
  );
}


/** 駅×子供の遊び場（施設台帳型・実験47・2026-11-27）。台帳は lib/station-asobiba-ledger.ts。 */
function StationAsobibaPage({ slug }: { slug: string }) {
  const station = getStationBySlug(slug)!;
  const a = withSpotLinks(getStationAsobiba(slug)!);
  const wardName = WARD_NAMES[station.ward] ?? '';
  const faq = buildAsobibaFaq(station.name, a);
  const faqLd = faqToJsonLd(faq);
  const itemLd = buildAsobibaLd(station.name, a);
  // 遊んだあとの食事: お子様メニューを確かめた店（店単位の面）から駅に近い順に5店
  const kids = getConditionStores(slug, 'kids-menu');
  const lunch = kids ? [...kids.stores].sort((x, y) => (x.m ?? 9999) - (y.m ?? 9999)).slice(0, 5) : [];
  const lunchHref =
    kids && isStationConditionIndexable(slug, 'kids-menu', kids.within1000, 'restaurant', station.scale)
      ? `/station/${slug}/kids-menu`
      : null;
  const otherStations = listStationAsobibaLive()
    .filter((s) => s !== slug)
    .map((s) => ({ slug: s, name: findStationBySlug(s)?.name ?? s, total: getStationAsobiba(s)!.counts.total }));
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'HOME', item: 'https://kyounoko.jp/' },
      { '@type': 'ListItem', position: 2, name: '駅別子連れランチ', item: 'https://kyounoko.jp/station' },
      { '@type': 'ListItem', position: 3, name: `${station.name}駅`, item: `https://kyounoko.jp/station/${slug}` },
      { '@type': 'ListItem', position: 4, name: '子供の遊び場', item: `https://kyounoko.jp/station/${slug}/asobiba` },
    ],
  };
  return (
    <V2Frame header="sub" active="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}
      <div className="container">
        <nav className="breadcrumb" aria-label="パンくず">
          <Link href="/">HOME</Link>
          <span className="sep">/</span>
          <Link href="/station">駅別ランチ</Link>
          <span className="sep">/</span>
          <Link href={`/station/${slug}`}>{station.name}駅</Link>
          <span className="sep">/</span>
          <span>子供の遊び場</span>
        </nav>
      </div>
      <section className="section">
        <div className="container-narrow">
          <StationAsobibaView
            stationName={station.name}
            stationSlug={slug}
            wardName={wardName}
            a={a}
            faq={faq}
            lunch={lunch}
            lunchHref={lunchHref}
            otherStations={otherStations}
          />
        </div>
      </section>
    </V2Frame>
  );
}
