#!/usr/bin/env node
/**
 * 本文の文脈リンクの「候補の文」を作る（2026-11-30・実験49 の道具）。
 *
 * 記事の本文に出てくる固有名詞（チェーン名・地名・駅名）と話題の語（ベビーチェア・離乳食・個室…）から、
 * その専用記事への「次に知りたいことに答える1文」の候補を出す。**本文は書き換えない。**
 * 出力（JSON とプレビューの md）を人が1本ずつ読み、使うものに "ok": true を付けたファイルを
 * --apply に渡したときだけ、その文を本文に差し込む。
 *
 * 対応表（固有名詞 → 専用記事）は既存の正本から作る。ここで新しい対応は持たない。
 *   - チェーン名と姉妹記事: lib/article-cluster-links.ts の CHAIN_NAMES・STEM_ALIASES・SUFFIX_LABELS・IRREGULAR
 *   - 地名: 室内遊び場（shitsunai-asobi-*）・区のランチ（tokyo-*-kodzure-lunch）の題の先頭の地名
 *   - 駅名: 駅ランチ（*-kodzure-lunch）の題の「〇〇駅」
 *
 * 優先の順（社長指示 2026-11-30）: ①同じチェーンの姉妹記事 ②同じ地域・駅の記事 ③まとめ記事・比較で触れた別のお店の個別記事。
 *
 * 除外: noindex・301 統合元・自分自身・本文に既にリンクがある記事・--exclude-targets に渡した slug（凍結・判定窓の面など）、
 *       季節の合わない記事（冬に夏・秋の面へ送らない）。差し込む場所は、本文の最初の段落・表・引用・見出し・
 *       次の節の中（結論・TL;DR・関連記事・よくある質問・出典・体験の節・著者・チェックリスト・外した施設）を避け、
 *       語が最初に出た段落（またはリストの塊）の直後に1段落として置く。1つの塊の後ろに置くのは1文まで。
 *
 * 使い方:
 *   node scripts/context-link-candidates.mjs --slugs a,b,c [--exclude-targets file.txt] [--max 4] --out cand.json
 *   node scripts/context-link-candidates.mjs --apply reviewed.json      # "ok": true の行だけ差し込む（差し込む前に塊の末尾の文が一致するか確かめる）
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const ART = join(ROOT, 'content/articles');
const args = process.argv.slice(2);
const val = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

/* ---------------- 正本から対応表を読む ---------------- */
const clusterSrc = readFileSync(join(ROOT, 'lib/article-cluster-links.ts'), 'utf8');
const objBlock = (name) => {
  const i = clusterSrc.indexOf(`const ${name}`);
  const s = clusterSrc.indexOf('{', clusterSrc.indexOf('=', i));
  let depth = 0, j = s;
  for (; j < clusterSrc.length; j++) { if (clusterSrc[j] === '{') depth++; else if (clusterSrc[j] === '}' && --depth === 0) break; }
  return clusterSrc.slice(s, j + 1);
};
const CHAIN_NAMES = Object.fromEntries([...objBlock('CHAIN_NAMES').matchAll(/['"]?([a-z0-9-]+)['"]?\s*:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
const STEM_ALIASES = Object.fromEntries([...objBlock('STEM_ALIASES').matchAll(/['"]?([a-z0-9-]+)['"]?\s*:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
const IRREGULAR = Object.fromEntries([...objBlock('IRREGULAR').matchAll(/'([a-z0-9-]+)'\s*:\s*\{\s*stem:\s*'([^']+)',\s*suffix:\s*'([^']+)'/g)].map((m) => [m[1], { stem: m[2], suffix: m[3] }]));
const sufStart = clusterSrc.indexOf('const SUFFIX_LABELS');
const SUFFIXES = [...clusterSrc.slice(sufStart, clusterSrc.indexOf('];', sufStart)).matchAll(/\['([a-z-]+)',\s*'([^']+)'\]/g)].map((m) => [m[1], m[2]]);

/** 本文での呼び方の揺れ（表示名に加えて探す語）。表示名が長いものだけ。 */
const NAME_ALIASES = { ohsho: ['王将'], cocoichi: ['ココイチ', 'CoCo壱'], kfc: ['ケンタ'], marukame: ['丸亀'], 'washoku-sato': ['さと'], sagami: ['サガミ'] };
/** 短すぎて誤爆する別名は文脈の語が要る */
const AMBIGUOUS = new Set(['さと', 'ケンタ']);

function parseChainSlug(slug) {
  if (IRREGULAR[slug]) return IRREGULAR[slug];
  for (const [suffix] of SUFFIXES) {
    if (slug.endsWith(`-${suffix}`)) {
      const raw = slug.slice(0, -(suffix.length + 1));
      const stem = STEM_ALIASES[raw] ?? raw;
      return CHAIN_NAMES[stem] || DYN_NAMES[stem] ? { stem, suffix } : null;
    }
  }
  return null;
}

/* ---------------- 記事を読む ---------------- */
const redirectFrom = new Set([...readFileSync(join(ROOT, 'lib/article-redirects.ts'), 'utf8').matchAll(/from:\s*'([^']+)'/g)].map((m) => m[1]));
const articles = new Map();
for (const f of readdirSync(ART)) {
  if (!f.endsWith('.md')) continue;
  const slug = f.slice(0, -3);
  const text = readFileSync(join(ART, f), 'utf8');
  const end = text.indexOf('\n---', 4);
  const fm = text.slice(4, end);
  let title = (fm.match(/^title:\s*(.+)$/m)?.[1] ?? '').replace(/^['"]|['"]$/g, '').trim();
  if (/^[>|]-?$/.test(title)) title = (fm.match(/^title:\s*[>|]-?\n((?:\s{2,}.+\n?)+)/m)?.[1] ?? '').split('\n').map((x) => x.trim()).join('');
  articles.set(slug, {
    slug, text, title,
    noindex: /^noindex:\s*true/m.test(fm),
    area: fm.match(/^area:\s*(\S+)/m)?.[1] ?? '',
    bodyStart: text.slice(0, end + 4).split('\n').length, // 本文が始まる行（0 始まりの index）
  });
}
/** CHAIN_NAMES に無いチェーン（2026-09 以降の新設など）は、姉妹記事が2本以上あるときだけ、題の先頭の店名で束ねる */
const DYN_NAMES = {};
{
  const byStem = {};
  for (const [s, a] of articles) {
    for (const [suffix] of SUFFIXES) {
      if (!s.endsWith(`-${suffix}`)) continue;
      const raw = s.slice(0, -(suffix.length + 1));
      const stem = STEM_ALIASES[raw] ?? raw;
      if (CHAIN_NAMES[stem]) break;
      const m = a.title.match(/^([^｜|【（(\s]{2,14}?)(?:は子連れ|の子連れ|で子連れ|へ子連れ|のキッズ|にキッズ|の子ども料金|の子供料金|のお子様|の個室|のベビー|に離乳食|の離乳食)/);
      (byStem[stem] ??= { n: 0, name: null }).n++;
      if (m && !byStem[stem].name) byStem[stem].name = m[1];
      break;
    }
  }
  for (const [stem, v] of Object.entries(byStem)) if (v.n >= 2 && v.name) DYN_NAMES[stem] = v.name;
}
for (const [k, v] of Object.entries(DYN_NAMES)) CHAIN_NAMES[k] = v;
const linkable = (s) => { const a = articles.get(s); return a && !a.noindex && !redirectFrom.has(s); };

/** 題を短くする（「｜」「【」の前まで） */
const shortTitle = (t) => t.split(/[｜|]/)[0].replace(/【[^】]*】/g, '').replace(/\s+$/, '').trim();

/* チェーン: stem → { suffix → slug } */
const chainSisters = {};
for (const s of articles.keys()) {
  const p = parseChainSlug(s);
  if (!p || !linkable(s)) continue;
  (chainSisters[p.stem] ??= {})[p.suffix] = s;
}

/* 地名・駅名 → 記事 */
const placeTargets = []; // { name, slug, kind: 'indoor'|'lunch'|'station-lunch' }
for (const [s, a] of articles) {
  if (!linkable(s)) continue;
  if (s.startsWith('shitsunai-asobi-')) {
    const m = a.title.match(/^([^\s｜【（(]+?[都道府県市区町])/);
    if (m) placeTargets.push({ name: m[1], slug: s, kind: 'indoor' });
  } else if (/^tokyo-[a-z]+-kodzure-lunch$/.test(s)) {
    const m = a.title.match(/^([^\s｜【（(]+?区)/);
    if (m) placeTargets.push({ name: m[1], slug: s, kind: 'lunch' });
  } else if (s.endsWith('-kodzure-lunch')) {
    const m = a.title.match(/([^\s｜【（(「」・]+?駅)/);
    if (m && m[1].length >= 3) placeTargets.push({ name: m[1], slug: s, kind: 'station-lunch' });
  }
}

/* 施設名・店名（CHAIN_NAMES に無いもの）→ その専用記事。題の先頭の固有名詞から作る（「〇〇の子連れ…」「〇〇で子連れ…」） */
const GENERIC_NAME = /東京|関東|首都圏|近郊|週末|夏|冬|春|秋|お盆|年末|チェーン|ランキング|選|？|！|\?|!|^[0-9０-９]|人気|おすすめ|赤ちゃん|子ども|子供|こども|家族|雨の日|室内|屋内|公園$|^の|の$|[都道府県市区町村]$/;
const namedTargets = new Map(); // name → slug
for (const [s, a] of articles) {
  if (!linkable(s) || parseChainSlug(s)) continue;
  const m = a.title.replace(/^【[^】]*】/, '').match(/^([^｜|【（(\s「」、。・]{3,16}?)(?:の|で|へ|は)?(?:子連れ|赤ちゃん連れ|子ども連れ|こども連れ|キッズメニュー|お子様メニュー)/);
  if (!m) continue;
  const name = m[1].length > 3 ? m[1].replace(/[にでのへはを]$/, '') : m[1];
  if (GENERIC_NAME.test(name) || /^(個室|座敷|ハンバーガー|うどん|ラーメン|焼肉|寿司|カフェ)$/.test(name)) continue;
  const prev = namedTargets.get(name);
  // 同じ名前が複数なら攻略・子育て向けの総合記事を選ぶ
  if (!prev || (/kodzure-koryaku|kosodate$/.test(s) && !/kodzure-koryaku|kosodate$/.test(prev))) namedTargets.set(name, s);
}
/* 同じ市・区の別の記事（室内遊び場の記事 ↔ その市の公園・水族館・ランチなど）。slug の地名の語で束ねる */
const placeToken = (s) => s.startsWith('shitsunai-asobi-') ? s.slice('shitsunai-asobi-'.length).replace(/-tokyo$/, '') : null;
const placeNameOf = (s) => articles.get(s)?.title.match(/^([^\s｜【（(]+?[都道府県市区町])/)?.[1] ?? null;

/* 話題の語（姉妹記事の suffix ごと）。本文の塊にこの語があれば、その姉妹記事への文を置く */
const TOPIC_WORDS = {
  'kids-menu': /キッズメニュー|お子様メニュー|お子さまメニュー|子どもメニュー|子供メニュー|お子様セット|キッズセット/,
  'baby-chair': /ベビーチェア|子ども用の?椅子|子供用の?椅子|子ども椅子|ハイチェア/,
  'rinyushoku-mochikomi': /離乳食/,
  stroller: /ベビーカー/,
  omutsu: /おむつ|オムツ|授乳/,
  koshitsu: /個室|座敷/,
  'kodomo-ryokin': /子ども料金|子供料金|こども料金|小学生料金|未就学児|幼児料金/,
  'kodomo-ryokin-guide': /子ども料金|子供料金|こども料金|小学生料金|未就学児|幼児料金/,
  'kodomo-muryou': /無料/,
  'okuizome-shichigosan': /お食い初め|七五三/,
  'kodzure-koryaku': null, // チェーン名そのもので足りる
};
/** 文の型（事実を足さない。リンク先の題が約束している内容だけを指す） */
const PHRASE = {
  'kids-menu': (c) => `${c}のキッズメニューの内容は、`,
  'kodzure-koryaku': (c) => `${c}を子連れで使うときの全体のポイントは、`,
  'baby-chair': (c) => `${c}のベビーチェアについては、`,
  'rinyushoku-mochikomi': (c) => `${c}への離乳食の持ち込みについては、`,
  stroller: (c) => `${c}へのベビーカーでの来店については、`,
  omutsu: (c) => `${c}のおむつ替え・授乳については、`,
  koshitsu: (c) => `${c}の個室・座敷については、`,
  'kodomo-ryokin': (c) => `${c}の子どもの料金は、`,
  'kodomo-ryokin-guide': (c) => `${c}の子どもの料金は、`,
  'kodomo-muryou': (c) => `${c}で子どもが無料になる条件は、`,
  'okuizome-shichigosan': (c) => `${c}でのお食い初め・七五三については、`,
};
const PLACE_PHRASE = {
  indoor: (p) => `${p}で子どもと遊べる屋内の場所は、`,
  lunch: (p) => `${p}で子連れで入りやすいランチは、`,
  'station-lunch': (p) => `${p}の近くで子連れで入りやすいランチは、`,
};
/** 送らない話題（停止した型・季節もの） */
const SKIP_SUFFIX = new Set(['morning-kosodate', 'tsukimi']);
const SEASON = [
  ['summer', /水遊び|プール|熱中症|梅雨|かき氷|お盆|夏|mizuasobi|pool/],
  ['autumn', /紅葉|きのこ|いも掘り|芋掘り|ハロウィン|運動会|秋|imohori|halloween/],
  ['spring', /梅|桜|花見|春|ume|sakura|hanami/],
];
const seasonOf = (a) => SEASON.filter(([, re]) => re.test(a.slug) || re.test(a.title)).map(([k]) => k);
const NOW_OFF_SEASON = new Set(['summer', 'autumn']); // 12〜1月に新しく送らない季節

/* ---------------- 本文を塊に分ける ---------------- */
const SKIP_SECTION = /次に迷う|関連|よくある質問|FAQ|結論|TL;DR|我が家|体験|リアル|出典|著者|あわせて読みたい|チェックリスト|外した|このページの見方|目次|公式に記載がない|編集部/;
function blocks(a, all = false) {
  const lines = a.text.split('\n');
  const out = [];
  let section = '', h3 = '', inFence = false, cur = null, first = true;
  const flush = () => { if (cur) { out.push(cur); cur = null; } };
  for (let i = a.bodyStart; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) { inFence = !inFence; flush(); continue; }
    if (inFence) continue;
    if (/^#{1,6}\s/.test(l)) { flush(); if (/^##\s/.test(l)) { section = l.replace(/^##\s+/, ''); h3 = ''; } else if (/^###\s/.test(l)) h3 = l.replace(/^#+\s+/, ''); continue; }
    if (!l.trim()) { flush(); continue; }
    if (!cur) { cur = { start: i, end: i, lines: [], section, first, h3 }; h3 = ''; }
    cur.lines.push(l); cur.end = i;
    if (first) first = false;
  }
  flush();
  return out.map((b) => {
    const raw = b.lines.join('\n');
    const kind = /^\|/.test(b.lines[0]) ? 'table' : /^>/.test(b.lines[0]) ? 'quote' : /^</.test(b.lines[0]) ? 'html' : /^!\[/.test(b.lines[0]) ? 'image' : /^\s*([-*+]|\d+\.)\s/.test(b.lines[0]) ? 'list' : 'para';
    // 塊の中の文字（リンクの URL は除く・リンクの文字は残す）
    const plain = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '');
    // 小見出し（###）の直後の塊は、その小見出しの語でも当てる（施設名が小見出しにだけ出る記事が多い）
    return { ...b, raw, plain: (b.h3 ? `${b.h3.replace(/\*\*/g, '')}\n` : '') + plain, kind };
  });
}
/** 本文（下の関連記事・出典の節を除く）に既にリンクがある記事。関連記事の節だけにあるものは本文の文脈で張り直してよい
 *  （GA4 2026-11: 記事間クリックの約70%は本文の手書きのリンク、最下部の関連記事は1.4%）。 */
const TAIL_SECTION = /関連|あわせて読みたい|出典/;
const linkedTargets = (a) => new Set(blocks(a, true).filter((b) => !TAIL_SECTION.test(b.section)).flatMap((b) => [...b.raw.matchAll(/\]\(\/article\/([a-z0-9-]+)/g)].map((m) => m[1])));

/* ---------------- 候補を作る ---------------- */
function candidatesFor(slug, exclude, max) {
  const a = articles.get(slug);
  const already = linkedTargets(a);
  const srcChain = parseChainSlug(slug);
  const srcSeasons = new Set(seasonOf(a));
  const bl = blocks(a).filter((b) => !b.first && (b.kind === 'para' || b.kind === 'list' || b.kind === 'table') && !SKIP_SECTION.test(b.section));
  const ok = (t) => t && t !== slug && linkable(t) && !already.has(t) && !exclude.has(t)
    && !seasonOf(articles.get(t)).some((s) => NOW_OFF_SEASON.has(s) && !srcSeasons.has(s));
  const found = [];
  const firstBlock = (re, extra) => bl.find((b) => re.test(b.plain) && (!extra || extra(b)));

  // ① 同じチェーンの姉妹記事
  if (srcChain) {
    const name = CHAIN_NAMES[srcChain.stem];
    for (const [suffix, t] of Object.entries(chainSisters[srcChain.stem] ?? {})) {
      if (suffix === srcChain.suffix || SKIP_SUFFIX.has(suffix) || !ok(t)) continue;
      const re = TOPIC_WORDS[suffix] ?? new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const b = firstBlock(re);
      if (b) found.push({ rank: 1, kind: 'same-chain', target: t, block: b, lead: (PHRASE[suffix] ?? ((c) => `${c}については、`))(name), hit: b.plain.match(re)?.[0] });
    }
  }
  // ② 同じ地域・駅の記事
  for (const p of placeTargets) {
    if (!ok(p.slug)) continue;
    const re = new RegExp(`(?<![一-龥])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    const b = firstBlock(re);
    if (b) found.push({ rank: 2, kind: `place-${p.kind}`, target: p.slug, block: b, lead: PLACE_PHRASE[p.kind](p.name), hit: p.name });
  }
  // ③ 本文で触れた別のお店（まとめ記事から個別の記事・比較で触れたお店）
  const topic = srcChain?.suffix ?? Object.keys(TOPIC_WORDS).find((s) => slug.includes(s.replace('-guide', '')))
    ?? (/rinyu/.test(slug) ? 'rinyushoku-mochikomi' : /okuizome|shichigosan/.test(slug) ? 'okuizome-shichigosan' : /ryokin/.test(slug) ? 'kodomo-ryokin' : /koshitsu/.test(slug) ? 'koshitsu' : 'kodzure-koryaku');
  for (const [stem, name] of Object.entries(CHAIN_NAMES)) {
    if (srcChain && stem === srcChain.stem) continue;
    const sis = chainSisters[stem] ?? {};
    const t = ok(sis[topic]) ? sis[topic] : ok(sis['kodzure-koryaku']) ? sis['kodzure-koryaku'] : null;
    if (!t) continue;
    const suffix = t === sis[topic] ? topic : 'kodzure-koryaku';
    const names = [name, ...(NAME_ALIASES[stem] ?? [])].filter((n) => !AMBIGUOUS.has(n));
    const re = new RegExp(`(?<![一-龥ァ-ヶー])(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![ァ-ヶー])`);
    const b = firstBlock(re);
    if (b) found.push({ rank: 3, kind: srcChain ? 'other-chain' : 'roundup-to-chain', target: t, block: b, lead: (PHRASE[suffix] ?? ((c) => `${c}については、`))(name), hit: b.plain.match(re)?.[1] });
  }

  // ②' 本文で名前を出している施設・お店（CHAIN_NAMES の外）の専用記事
  for (const [name, t] of namedTargets) {
    if (!ok(t)) continue;
    const re = new RegExp(`(?<![一-龥ァ-ヶーA-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![ァ-ヶーA-Za-z])`);
    const b = firstBlock(re);
    if (b) found.push({ rank: 2, kind: 'named-place', target: t, block: b, lead: `${name}については、子連れの目線で`, hit: name });
  }
  // ②'' 室内遊び場の記事 → 同じ市・区の別の記事（公園・水族館・ランチなど）
  const tok = placeToken(slug), pname = placeNameOf(slug);
  if (tok && pname) {
    for (const t of articles.keys()) {
      if (!ok(t) || t.startsWith('shitsunai-asobi-') || !new RegExp(`(^|-)${tok}(-|$)`).test(t)) continue;
      const b = firstBlock(new RegExp(pname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      if (b) found.push({ rank: 2, kind: 'same-city', target: t, block: b, lead: `${pname}で屋内のほかに子どもと出かける先を探すなら、`, hit: pname });
    }
  }
  // ④ チェーンの記事 → 同じ型（お食い初め・ベビーチェア…）の別のお店の記事（比べたい人向け）
  if (srcChain && srcChain.suffix !== 'kodzure-koryaku' && srcChain.suffix !== 'kids-menu') {
    const label = SUFFIXES.find(([s]) => s === srcChain.suffix)?.[1];
    const re = TOPIC_WORDS[srcChain.suffix];
    const others = Object.entries(chainSisters).filter(([stem, sis]) => stem !== srcChain.stem && ok(sis[srcChain.suffix])).map(([stem, sis]) => ({ stem, t: sis[srcChain.suffix] }));
    const b = re && firstBlock(re);
    // 1文に2店まで（同じ塊の後ろに文を重ねない）。題の短い形をそのまま並べる
    if (b && others.length) {
      const two = others.slice(0, 2);
      found.push({ rank: 4, kind: 'same-topic-other-chain', target: two[0].t, extraTargets: two.slice(1).map((o) => o.t), block: b, hit: b.plain.match(re)?.[0],
        text: `ほかのお店の${label}と比べるなら、${two.map((o) => `[${shortTitle(articles.get(o.t).title)}](/article/${o.t})`).join('・')}も参考になります。` });
    }
  }
  // ⑤ 個別のお店の記事 → 同じ話題を店ごとに並べたまとめ記事
  const ROUNDUP = { 'baby-chair': ['gaishoku-baby-chair-matome', 'ベビーチェア'], 'rinyushoku-mochikomi': ['rinyuushoku-mochikomi-chain-15', '離乳食の持ち込み'], koshitsu: ['koshitsu-kodzure-lunch', '個室'], 'okuizome-shichigosan': ['shichigosan-shokujikai-dokode', '七五三の食事会'] };
  if (srcChain && ROUNDUP[srcChain.suffix] && ok(ROUNDUP[srcChain.suffix][0])) {
    const [hub, label] = ROUNDUP[srcChain.suffix];
    const re = srcChain.suffix === 'okuizome-shichigosan' ? /七五三/ : TOPIC_WORDS[srcChain.suffix];
    const b = firstBlock(re);
    if (b) found.push({ rank: 5, kind: 'to-roundup', target: hub, block: b, hit: b.plain.match(re)?.[0], text: `${label}をほかのお店とまとめて比べたいときは、[${shortTitle(articles.get(hub).title)}](/article/${hub})にまとめています。` });
  }

  // ③' 比較の表に並んだほかのお店（表の直後に1文・最大3店）。チェーン名の表と、名前の表（CHAIN_NAMES の外）の両方
  for (const b of bl.filter((x) => x.kind === 'table')) {
    const peers = [];
    for (const [stem, name] of Object.entries(CHAIN_NAMES)) {
      if (srcChain && stem === srcChain.stem) continue;
      const sis = chainSisters[stem] ?? {};
      const tt = ok(sis['kodzure-koryaku']) ? sis['kodzure-koryaku'] : null;
      if (tt && new RegExp(`(?<![一-龥ァ-ヶーA-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![ァ-ヶーA-Za-z])`).test(b.plain)) peers.push([name, tt]);
    }
    for (const [name, tt] of namedTargets) {
      if (!ok(tt) || peers.some((x) => x[1] === tt)) continue;
      if (new RegExp(`(?<![一-龥ァ-ヶーA-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![ァ-ヶーA-Za-z])`).test(b.plain)) peers.push([name, tt]);
    }
    if (peers.length >= 2) {
      const three = peers.slice(0, 3);
      found.push({ rank: 2.5, kind: 'table-peers', target: three[0][1], extraTargets: three.slice(1).map((x) => x[1]), block: b, hit: three.map((x) => x[0]).join('・'),
        text: `表に出てくるほかのお店は、${three.map(([n, tt]) => `${n}を[${shortTitle(articles.get(tt).title)}](/article/${tt})`).join('、')}で、それぞれ子連れの目線でまとめています。` });
    }
  }

  // 優先の順に、記事ごと・塊ごとに1本まで、最大 max 本
  found.sort((x, y) => x.rank - y.rank || x.block.start - y.block.start);
  const usedT = new Set(), usedB = new Set(), pick = [];
  for (const f of found) {
    if (pick.reduce((n, p) => n + 1 + p.extraTargets.length, 0) + 1 + (f.extraTargets?.length ?? 0) > max || usedT.has(f.target) || (f.extraTargets ?? []).some((x) => usedT.has(x)) || usedB.has(f.block.end)) continue;
    usedT.add(f.target); usedB.add(f.block.end);
    const t = articles.get(f.target);
    for (const x of f.extraTargets ?? []) usedT.add(x);
    pick.push({
      source: slug, target: f.target, extraTargets: f.extraTargets ?? [], kind: f.kind, rank: f.rank, section: f.block.section, hit: f.hit,
      insertAfterLine: f.block.end + 1, // 1 始まりの行番号（この行の後ろに空行＋文を置く）
      anchorLineText: a.text.split('\n')[f.block.end],
      context: f.block.plain.slice(0, 160),
      sentence: f.text ?? `${f.lead}[${shortTitle(t.title)}](/article/${f.target})にまとめています。`,
      ok: false,
    });
  }
  return pick;
}

/* ---------------- 差し込み（人が ok を付けたものだけ） ---------------- */
if (val('--apply')) {
  const rows = JSON.parse(readFileSync(val('--apply'), 'utf8')).filter((r) => r.ok === true);
  const bySrc = {};
  for (const r of rows) (bySrc[r.source] ??= []).push(r);
  let n = 0;
  for (const [src, rs] of Object.entries(bySrc)) {
    const p = join(ART, `${src}.md`);
    const lines = readFileSync(p, 'utf8').split('\n');
    for (const r of rs.sort((x, y) => y.insertAfterLine - x.insertAfterLine)) {
      if (lines[r.insertAfterLine - 1] !== r.anchorLineText) { console.error(`✗ ${src}:${r.insertAfterLine} 塊の末尾が変わっている（作り直す）`); process.exit(1); }
      lines.splice(r.insertAfterLine, 0, '', r.sentence);
      n++;
    }
    writeFileSync(p, lines.join('\n'));
  }
  console.log(`差し込んだ文 ${n}本（記事 ${Object.keys(bySrc).length}本）`);
  process.exit(0);
}

const slugs = (val('--slugs', '') || '').split(',').filter(Boolean);
const exclude = new Set(existsSync(val('--exclude-targets', '')) ? readFileSync(val('--exclude-targets'), 'utf8').split(/\s+/).filter(Boolean) : []);
const max = Number(val('--max', '4'));
const out = {};
for (const s of slugs) { if (articles.has(s)) out[s] = candidatesFor(s, exclude, max); }
const outPath = val('--out', 'context-link-candidates.json');
writeFileSync(outPath, JSON.stringify(out, null, 1));
const md = Object.entries(out).map(([s, rs]) => `## ${s}（${rs.length}本）\n` + rs.map((r) => `- [${r.kind}] §${r.section} 「${r.hit}」の後 → ${r.target}\n  - 文脈: ${r.context.replace(/\n/g, ' ')}\n  - 文: ${r.sentence}`).join('\n')).join('\n\n');
writeFileSync(outPath.replace(/\.json$/, '.md'), md);
console.log(`記事 ${Object.keys(out).length}本・候補 ${Object.values(out).reduce((n, r) => n + r.length, 0)}本 → ${outPath}`);
