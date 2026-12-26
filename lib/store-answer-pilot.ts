/**
 * 実験59「読者の1タップ回答」の入口の記事（2026-12-18 作成・変更案の段階では本番に出ていない）。
 * 設計・合格の線は docs/experiments-active.md の「実験59」。この表は判定日まで足し引きしない。
 *
 * 選び方（選ぶ前に固定）: 公開中のチェーン別記事（slug が -kodzure-koryaku・-kids-menu・-kodomo-ryokin・-baby-chair）を
 * ページビューの多い順に140本並べ、次に当たる記事を外した残り。
 *   - 凍結中・判定の終わっていない実験の処置と対照（lib の割り付けの一覧を含む）
 *   - 承認済みで未公開の変更案、または開いている変更案が md か描画の層で触る記事
 *   - 店内で食べる席のないチェーン
 * 1つのチェーンに記事が2本あるときは、同じ chainKey にまとめて数える。
 */
export type StoreAnswerEntry = {
  /** 記事の slug */
  slug: string;
  /** 回答をまとめるチェーンの識別子（KV のキーに使う） */
  chainKey: string;
  /** 問いの文に出すチェーン名 */
  chainName: string;
};

export const STORE_ANSWER_ENTRIES: readonly StoreAnswerEntry[] = [
  { slug: 'sukesan-udon-kodzure-koryaku', chainKey: 'sukesanudon', chainName: '資さんうどん' },
  { slug: 'yomenya-goemon-kodzure-koryaku', chainKey: 'goemon', chainName: '洋麺屋五右衛門' },
  { slug: 'burger-king-kids-menu', chainKey: 'burger-king', chainName: 'バーガーキング' },
  { slug: 'burger-king-kodzure-koryaku', chainKey: 'burger-king', chainName: 'バーガーキング' },
  { slug: 'tenya-kids-menu', chainKey: 'tenya', chainName: '天丼てんや' },
  { slug: 'hidakaya-kodzure-koryaku', chainKey: 'hidakaya', chainName: '日高屋' },
  { slug: 'jojoen-kodzure-koryaku', chainKey: 'jojoen', chainName: '叙々苑' },
  { slug: 'karayama-kodzure-koryaku', chainKey: 'karayama', chainName: 'からやま' },
  { slug: 'kappa-sushi-kodzure-koryaku', chainKey: 'kappa-sushi', chainName: 'かっぱ寿司' },
  { slug: 'choushimaru-kodzure-koryaku', chainKey: 'choushimaru', chainName: 'すし銚子丸' },
  { slug: 'broncobilly-kodomo-ryokin', chainKey: 'bronco-billy', chainName: 'ブロンコビリー' },
  { slug: 'matsuya-kodzure-koryaku', chainKey: 'matsuya', chainName: '松屋' },
  { slug: 'heijoen-kodzure-koryaku', chainKey: 'heijoen', chainName: '平城苑' },
  { slug: 'yakiniku-nabeshima-kodzure-koryaku', chainKey: 'yakiniku-nabeshima', chainName: '焼肉なべしま' },
  { slug: 'starbucks-kodzure-koryaku', chainKey: 'starbucks', chainName: 'スターバックス' },
  { slug: 'gatten-sushi-kodzure-koryaku', chainKey: 'gatten-sushi', chainName: 'がってん寿司' },
  { slug: 'flying-garden-kodzure-koryaku', chainKey: 'flyinggarden', chainName: 'フライングガーデン' },
  { slug: 'yappari-steak-kodzure-koryaku', chainKey: 'yappari-steak', chainName: 'やっぱりステーキ' },
  { slug: 'nikusho-sakai-kodzure-koryaku', chainKey: 'nikusho-sakai', chainName: '肉匠坂井' },
  { slug: 'tonkatsu-wako-kodzure-koryaku', chainKey: 'tonkatsu-wako', chainName: 'とんかつ和幸' },
  { slug: 'jukusei-yakiniku-ichiban-kodzure-koryaku', chainKey: 'jukusei-yakiniku-ichiban', chainName: '熟成焼肉いちばん' },
  { slug: 'steak-miya-kodzure-koryaku', chainKey: 'steakmiya', chainName: 'ステーキ宮' },
  { slug: 'bandotaro-kodzure-koryaku', chainKey: 'bandotaro', chainName: 'ばんどう太郎' },
];

const BY_SLUG = new Map(STORE_ANSWER_ENTRIES.map((e) => [e.slug, e]));

/** 記事の slug から入口の設定を引く。入口でない記事は null（部品を出さない）。 */
export function getStoreAnswerEntry(slug: string): StoreAnswerEntry | null {
  return BY_SLUG.get(slug) ?? null;
}

// ── 問いと選択肢（画面の部品とサーバの検証で同じものを使う。このファイルはサーバ専用の依存を持たない）──

export const STORE_ANSWER_QUESTIONS = ['kidsChair', 'stroller', 'zashiki', 'babyFood'] as const;
export type StoreAnswerQuestion = (typeof STORE_ANSWER_QUESTIONS)[number];

export const STORE_ANSWER_CHOICES = ['yes', 'no', 'unknown'] as const;
export type StoreAnswerChoice = (typeof STORE_ANSWER_CHOICES)[number];

export const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県',
  '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県',
  '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県',
  '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
] as const;

/** 店舗名の最大の長さ（保存するだけで画面には出さない） */
export const STORE_NAME_MAX = 30;

/** 問いの文（{chain} の店舗について、はい／いいえ／分からない で答える） */
export const STORE_ANSWER_LABELS: Record<StoreAnswerQuestion, string> = {
  kidsChair: '子ども椅子はありましたか？',
  stroller: 'ベビーカーのまま席まで行けましたか？',
  zashiki: '座敷・小上がり・個室はありましたか？',
  babyFood: '離乳食は持ち込めましたか？',
};

export const STORE_ANSWER_CHOICE_LABELS: Record<StoreAnswerChoice, string> = {
  yes: 'はい',
  no: 'いいえ',
  unknown: '分からない',
};
