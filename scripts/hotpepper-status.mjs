#!/usr/bin/env node
/**
 * 駅ページに出しているホットペッパーの店が、いまも掲載されているか・ネット予約できるかを確かめる。
 *
 * 出力: lib/indie-restaurants/hotpepper-status.json
 *   gone … Webサービスに店の番号で照会して返ってこなかった店（駅ページに出さない）
 *   net  … 店のページに「ネット予約可」と書かれ、受付停止の文が無い店（--stations の駅だけ確かめる）
 *
 * 使い方（HOTPEPPER_API_KEY が要る）:
 *   node scripts/hotpepper-status.mjs --gone                      # 掲載の有無を全店ぶん
 *   node scripts/hotpepper-status.mjs --stations=kiba,kanamachi   # ネット予約の可否（店のページを1軒ずつ・間を空けて読む）
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'lib', 'indie-restaurants');
const OUT = path.join(DIR, 'hotpepper-status.json');
const read = (f) => JSON.parse(readFileSync(path.join(DIR, f), 'utf8'));
const main = read('hotpepper.json').stations;
const cond = read('hotpepper-cond.json').stations;
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { goneCheckedAt: null, gone: [], net: {}, netCheckedAt: {} };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pool(items, n, fn) {
  const it = items.entries();
  await Promise.all(Array.from({ length: n }, async () => { for (const [, x] of it) await fn(x); }));
}

if (process.argv.includes('--gone')) {
  const key = process.env.HOTPEPPER_API_KEY;
  if (!key) throw new Error('HOTPEPPER_API_KEY がありません');
  const ids = [...new Set([...Object.values(main).flat(), ...Object.values(cond).flatMap((c) => Object.values(c).flat())].map((s) => s.hpId))];
  const alive = new Set();
  const ask = async (list) => {
    const u = new URL('https://webservice.recruit.co.jp/hotpepper/gourmet/v1/');
    Object.entries({ key, id: list.join(','), count: 100, format: 'json' }).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    for (let i = 0; i < 3; i++) {
      const res = await fetch(u);
      const j = res.ok ? await res.json() : null;
      if (j?.results?.shop) { j.results.shop.forEach((s) => alive.add(s.id)); await sleep(300); return; }
      await sleep(2000 * (i + 1));
    }
    throw new Error('照会に失敗しました');
  };
  const chunk = (a) => Array.from({ length: Math.ceil(a.length / 20) }, (_, i) => a.slice(i * 20, i * 20 + 20));
  await pool(chunk(ids), 3, ask);
  // 返ってこなかった店はもう一度照会し、2回とも無い店だけを掲載終了とする
  const missing = ids.filter((i) => !alive.has(i));
  await pool(chunk(missing), 3, ask);
  out.gone = ids.filter((i) => !alive.has(i)).sort();
  out.goneCheckedAt = today;
  console.log(`照会 ${ids.length}店・掲載終了 ${out.gone.length}店`);
}

const stations = process.argv.find((a) => a.startsWith('--stations='))?.split('=')[1]?.split(',') ?? [];
const gone = new Set(out.gone);
await pool(stations, 3, async (st) => {
  let failed = 0;
  for (const s of main[st] ?? []) {
    if (gone.has(s.hpId)) continue;
    const res = await fetch(s.url.split('?')[0]);
    if (!res.ok) { failed++; console.log('読めない', st, s.name, res.status); await sleep(1000); continue; }
    const h = await res.text();
    out.net[s.hpId] = h.includes('＜ネット予約可＞') && !h.includes('現在ネット予約を受け付けていません');
    await sleep(1000);
  }
  // 1軒でも読めなければ、駅に確認日を付けない
  if (failed === 0) out.netCheckedAt[st] = today;
});
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
