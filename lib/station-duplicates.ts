/**
 * 本文がほぼ同じ駅ページの組（2026-12-25）。
 *
 * 同じ位置の別名の駅で、一覧の店の集合が同じページだけを、片方へ canonical で寄せて
 * サイトマップから外す。残す側は検索の表示が多いほう。ページは配信を続ける。
 * 2026-12-25 の本番で本文の重なり（5文字の並び）が9割以上だった組だけを載せている。
 * 台帳の作り直しで店の集合が変わった組は、下の確認で自動的に外れる（寄せなくなる）。
 *
 * キーと値は /station/ より後ろのパス（駅トップは 'slug'、条件ページは 'slug/condition'）。
 */
import { getVerifiedStores, type VerifiedStore } from './station-verified-stores';
import { getConditionStores } from './station-cond-stores';
import { getIndieRestaurantsByStation } from './indie-restaurants';

const PAIRS: Record<string, string> = {
  'akasaka-mitsuke/baby': 'nagatacho/baby',
  'akasaka-mitsuke/indie': 'nagatacho/indie',
  'akasaka-mitsuke/kids-menu': 'nagatacho/kids-menu',
  'akasaka-mitsuke/private-room': 'nagatacho/private-room',
  'akasaka-mitsuke/yakiniku': 'nagatacho/yakiniku',
  'awajicho': 'ogawamachi',
  'bakuroyokoyama': 'bakurocho',
  'bakuroyokoyama/baby': 'higashi-nihombashi/baby',
  'chikatetsu-akatsuka': 'shimo-akatsuka',
  'chikatetsu-narimasu': 'narimasu',
  'chikatetsu-narimasu/kaitenzushi': 'narimasu/kaitenzushi',
  'chikatetsu-narimasu/kids-menu': 'narimasu/kids-menu',
  'chikatetsu-narimasu/yakiniku': 'narimasu/yakiniku',
  'harajuku/baby': 'meiji-jingumae/baby',
  'harajuku/indie': 'meiji-jingumae/indie',
  'harajuku/kaitenzushi': 'meiji-jingumae/kaitenzushi',
  'harajuku/yakiniku': 'meiji-jingumae/yakiniku',
  'higashi-ikebukuro-yonchome': 'higashi-ikebukuro',
  'higashi-nihombashi': 'bakurocho',
  'kanamachi': 'keisei-kanamachi',
  'keisei-sekiya': 'ushida',
  'kishibojinmae': 'zoshigaya',
  'kobe': 'kobe-harborland',
  'machiya-ekimae': 'machiya',
  'machiya-ekimae/kids-menu': 'machiya/kids-menu',
  'meiji-jingumae': 'harajuku',
  'meiji-jingumae/famiresu': 'harajuku/famiresu',
  'meiji-jingumae/kids-menu': 'harajuku/kids-menu',
  'meiji-jingumae/private-room': 'harajuku/private-room',
  'mitsukoshimae': 'shin-nihombashi',
  'mitsukoshimae/baby': 'shin-nihombashi/baby',
  'nagatacho': 'akasaka-mitsuke',
  'nagatacho/famiresu': 'akasaka-mitsuke/famiresu',
  'naka-okachimachi': 'okachimachi',
  'naka-okachimachi/kids-menu': 'ueno-okachimachi/kids-menu',
  'narimasu/baby': 'chikatetsu-narimasu/baby',
  'narimasu/famiresu': 'chikatetsu-narimasu/famiresu',
  'narimasu/indie': 'chikatetsu-narimasu/indie',
  'oji-ekimae/indie': 'oji/indie',
  'okachimachi/famiresu': 'ueno-okachimachi/famiresu',
  'okachimachi/indie': 'ueno-hirokoji/indie',
  'okachimachi/kaitenzushi': 'ueno-okachimachi/kaitenzushi',
  'okachimachi/kids-menu': 'ueno-okachimachi/kids-menu',
  'otsuka': 'otsuka-ekimae',
  'shin-nihombashi/indie': 'mitsukoshimae/indie',
  'shin-nihombashi/kids-menu': 'mitsukoshimae/kids-menu',
  'shin-ochanomizu': 'ochanomizu',
  'shinjuku/private-room': 'shinsen-shinjuku/private-room',
  'shinsen-shinjuku': 'shinjuku',
  'shinsen-shinjuku/baby': 'shinjuku/baby',
  'shinsen-shinjuku/famiresu': 'shinjuku/famiresu',
  'shinsen-shinjuku/indie': 'shinjuku/indie',
  'shinsen-shinjuku/kaitenzushi': 'shinjuku/kaitenzushi',
  'shinsen-shinjuku/kids-menu': 'shinjuku/kids-menu',
  'shinsen-shinjuku/yakiniku': 'shinjuku/yakiniku',
  'ueno-hirokoji': 'okachimachi',
  'ueno-hirokoji/baby': 'okachimachi/baby',
  'ueno-hirokoji/famiresu': 'ueno-okachimachi/famiresu',
  'ueno-hirokoji/kaitenzushi': 'ueno-okachimachi/kaitenzushi',
  'ueno-hirokoji/kids-menu': 'ueno-okachimachi/kids-menu',
  'ueno-hirokoji/private-room': 'okachimachi/private-room',
  'ueno-hirokoji/yakiniku': 'okachimachi/yakiniku',
  'ueno-okachimachi': 'okachimachi',
  'ueno-okachimachi/baby': 'okachimachi/baby',
  'ueno-okachimachi/indie': 'ueno-hirokoji/indie',
  'ueno-okachimachi/private-room': 'okachimachi/private-room',
  'ueno-okachimachi/yakiniku': 'okachimachi/yakiniku',
  'yamashita': 'gotokuji',
  'yoyogi-hachiman/indie': 'yoyogi-koen/indie',
  'yoyogi-koen': 'yoyogi-hachiman',
};

const storeKey = (s: VerifiedStore) => `${s.chain}|${s.name}|${s.address}`;

function signature(path: string): string {
  const [slug, condition] = path.split('/');
  const indies = () => getIndieRestaurantsByStation(slug).map((r) => `i|${r.name}|${r.area}`);
  if (condition) {
    const cs = getConditionStores(slug, condition);
    const list = cs ? cs.stores.map((s) => `${s.kind}|${s.name}|${s.address ?? ''}`) : indies();
    return JSON.stringify([list.sort(), cs?.within1000 ?? list.length]);
  }
  const v = getVerifiedStores(slug);
  return JSON.stringify([
    (v?.stores ?? []).map(storeKey).sort(),
    (v?.far ?? []).map(storeKey).sort(),
    v?.more ?? {},
    v?.farMore ?? {},
    indies().sort(),
  ]);
}

/** このパスを別の駅へ寄せるなら、寄せ先のパス。寄せないなら null */
export function stationDuplicateTarget(path: string): string | null {
  const target = PAIRS[path];
  return target && signature(path) === signature(target) ? target : null;
}
