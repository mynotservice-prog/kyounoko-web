/**
 * 「親のラクさ」早見表のデータ（施設ごと・公式で確かめたことだけ）。
 *
 * 7項目を同じ並びで出す:
 *   1 休める場所 / 2 ベビーカー / 3 着いてから入口まで / 4 食べる / 5 混む時間と避け方 / 6 何歳から楽しめるか
 *   7 行ってみた記録 … ここには持たない。lib/kid-reports.ts（運営者の実訪問の記録）に同じ施設があるときだけ
 *     その記録へのリンクを出し、無いときは「運営者はまだ行っていない」と出す（体験を新しく書かない）。
 *
 * 規則:
 *  - 書くのは運営元・自治体・国や都の公式に書いてあることだけ。推測で埋めない（「公園だから持ち込み可」等は不可）。
 *  - 公式で確かめられない項目は `{ status: 'unconfirmed' }` にする。画面には「未確認」と出る。
 *  - 混む時間（crowd）は、公式が出している混雑の情報だけを書く。口コミ・体感は書かない。
 *  - 出典の文と照合した記録（原文の抜き書き）は公開リポジトリの外に置き、確認日（confirmedAt）を必ず入れる。
 *  - 季節で変わるもの・期限のあるもの（冬季の止水、開園時間の変更など）は text か notices に日付つきで書く。
 *
 * 載せる場所: 記事は articleSlugs に入れた記事の、目次・チェックリストの直後（本文の前）。
 */

export type ParentEaseSource = { url: string; label: string };

export type ParentEaseItem =
  | { status: 'confirmed'; text: string; sources: ParentEaseSource[] }
  | { status: 'unconfirmed'; note?: string };

export type ParentEaseEntry = {
  /** 施設の名前（画面の見出しに出す） */
  facility: string;
  /** この欄を出す記事の slug */
  articleSlugs: string[];
  /** lib/kid-reports.ts のキー（運営者の訪問記録があるときだけ）と、その記録が載っているスポットページの slug */
  visit?: {
    kidReportKey: string;
    spotSlug: string;
    /** 駅まわりの欄のように、記録が欄の中の1施設だけのときの施設名（画面に出す） */
    label?: string;
    /** 記録に書いてある中身（省略時は「ベビーカーでの動き方・混み具合・授乳とおむつ替えの実際」） */
    covers?: string;
  };
  /** 公式で確かめた日（YYYY-MM-DD） */
  confirmedAt: string;
  rest: ParentEaseItem;
  stroller: ParentEaseItem;
  arrival: ParentEaseItem;
  food: ParentEaseItem;
  crowd: ParentEaseItem;
  age: ParentEaseItem;
  /** 期限のある告知（開園時間の変更など） */
  notices?: { text: string; sources: ParentEaseSource[] }[];
};

export const PARENT_EASE_ITEM_LABELS: Array<{ key: 'rest' | 'stroller' | 'arrival' | 'food' | 'crowd' | 'age'; label: string }> = [
  { key: 'rest', label: '休める場所' },
  { key: 'stroller', label: 'ベビーカー' },
  { key: 'arrival', label: '着いてから入口まで' },
  { key: 'food', label: '食べる' },
  { key: 'crowd', label: '混む時間と避け方' },
  { key: 'age', label: '年齢と料金' },
];

const SHOWA = 'https://www.showakinen-koen.jp';
const TAMA = 'https://www.tokyo-zoo.net/tama';
const SUMIDA = 'https://www.sumida-aquarium.com';
const KOBE = 'https://www.kobe-oukoku.com';
const INO = 'https://www.tokyo-zoo.net/inokashira';

export const PARENT_EASE: ParentEaseEntry[] = [
  {
    facility: '国営昭和記念公園',
    articleSlugs: ['showa-kinen-koen-kodzure'],
    confirmedAt: '2026-12-06',
    rest: {
      status: 'confirmed',
      text: '授乳・おむつ替えの「赤ちゃん休憩室」は、公式の子連れ案内では園内7か所（立川口・西立川口・森の家・原っぱ中央管理棟・こもれびの里・総合案内所・花みどり文化センター）。よくある質問では昭島口管理棟を含めて挙げています。ミルク用のお湯はあり、離乳食を温める電子レンジはありません。主要なトイレにベビーベッドがあります。雨の日は東屋などを使えます（人数に限りあり）。',
      sources: [
        { url: `${SHOWA}/child/`, label: '公式「お子様をお連れの方へ」' },
        { url: `${SHOWA}/faq/`, label: '公式「よくある質問」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '立川ゲート12台・西立川ゲート15台・砂川ゲート8台を無料で貸し出し（当日先着順・借りた場所へ返す）。貸し出しの対象年齢は、公式の「お子様をお連れの方へ」「よくある質問」に記載がありません。パークトレインにはベビーカーを折りたたんで乗ります。',
      sources: [
        { url: `${SHOWA}/child/`, label: '公式「お子様をお連れの方へ」' },
        { url: `${SHOWA}/park-information/price/`, label: '公式「各種料金」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '駐車場は立川口（普通車1,755台）・西立川口（345台）・砂川口（431台）の3か所で、普通車は1日900円・予約はできません。各駐車場の入口は閉園の30分前に閉まります。電車なら青梅線 西立川駅の公園口から約2分です。',
      sources: [{ url: `${SHOWA}/access/`, label: '公式「アクセス」' }],
    },
    food: {
      status: 'confirmed',
      text: 'お弁当は自由に持ち込めます（レストラン・カフェへの持ち込みは不可）。たき火やガスコンロなどの火気は禁止。テントは2m以内のドーム型だけ使えます（日本庭園・こもれびの里では使えない・地面に穴をあけて立てない）。',
      sources: [
        { url: `${SHOWA}/faq/`, label: '公式「よくある質問」' },
        { url: `${SHOWA}/park-rules/`, label: '公式「公園ルールや持込禁止品」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は、春・秋の行楽シーズンなどは駐車場が満車で使えない場合があると案内し、当日の空き状況を公式トップページの「ご利用状況」で見るよう案内しています。',
      sources: [{ url: `${SHOWA}/access/`, label: '公式「アクセス」' }],
    },
    age: {
      status: 'confirmed',
      text: '入園料は中学生以下が無料（大人450円）。遊具は「こどもの森」が幼児〜小学生向け、「わんぱくゆうぐ」が幼児向けです。冬（12月〜2月）は凍結防止のため、水の出る遊具の一部が止水・利用中止になります。',
      sources: [
        { url: `${SHOWA}/park-information/price/`, label: '公式「各種料金」' },
        { url: `${SHOWA}/faq/`, label: '公式「よくある質問」' },
        { url: `${SHOWA}/news/45474/`, label: '公式「遊具・水のみ台／凍結防止対策に伴う止水について」' },
      ],
    },
    notices: [
      {
        text: '2027年2月1日から開園時間と休園日が変わると公式が告知しています。2月以降に行く日は公式の「開園時間・休園日」を見てください。',
        sources: [{ url: `${SHOWA}/news/77191/`, label: '公式のお知らせ（開園時間および休園日の変更）' }],
      },
    ],
  },
  {
    facility: '多摩動物公園',
    articleSlugs: ['tama-zoo-kosodate'],
    confirmedAt: '2026-12-06',
    rest: {
      status: 'confirmed',
      text: '授乳室は4か所（ウォッチングセンター・昆虫園本館・コアラ館下売店休憩所内・アフリカ園無料休憩所内）で、入れるのは女性だけ。調乳用温水器はウォッチングセンターとアフリカ園無料休憩所の授乳室にあります。お湯・電子レンジはサバンナキッチンの係員へ。屋根付きの広い広場は、はやし広場・さくら広場・シフゾウ広場です。',
      sources: [
        { url: `${TAMA}/visitor-info/infant-care/index.html`, label: '公式「乳幼児をお連れの方」' },
        { url: `${TAMA}/visitor-info/faq/index.html`, label: '公式「よくある質問」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '貸し出しあり（1台1日500円・生後7か月〜4歳〈体重18kg〉くらいまで）。園内には急な坂があります。昆虫生態園・コアラ館・もぐらのいえなどはベビーカーを持ち込めません。シャトルバスには折りたたんで乗ります。',
      sources: [{ url: `${TAMA}/visitor-info/infant-care/index.html`, label: '公式「乳幼児をお連れの方」' }],
    },
    arrival: {
      status: 'confirmed',
      text: '一般用の駐車場はありません（正門周辺の有料駐車場を使う）。京王線・多摩モノレールの「多摩動物公園」駅から徒歩1分。入園は16時までです。',
      sources: [
        { url: `${TAMA}/visitor-info/access/index.html`, label: '公式「交通アクセス」' },
        { url: `${TAMA}/visitor-info/tickets/index.html`, label: '公式「開園時間・休園日・入園料」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: 'お弁当は広場や無料休憩所で食べられます（サバンナキッチン・ズーカフェ・コアラ館下売店も無料休憩所を兼ねる）。サバンナキッチンにはお子様向けメニューがあります。',
      sources: [
        { url: `${TAMA}/visitor-info/faq/index.html`, label: '公式「よくある質問」' },
        { url: `${TAMA}/shops/foodshop/index.html`, label: '公式「フードショップ」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は、休日は道路が大変混み、特にゴールデンウィークや秋の行楽シーズンは周辺の駐車場が混むので電車・モノレールで来るよう案内しています。',
      sources: [{ url: `${TAMA}/visitor-info/access/index.html`, label: '公式「交通アクセス」' }],
    },
    age: {
      status: 'confirmed',
      text: '入園料は小学生以下と、都内在住・在学の中学生が無料（一般600円）。ライオンバスは3歳〜中学生が「こども」料金で、0〜2歳は無料です。',
      sources: [
        { url: `${TAMA}/visitor-info/tickets/index.html`, label: '公式「開園時間・休園日・入園料」' },
        { url: `${TAMA}/exhibits/lion-bus-highlight/index.html`, label: '公式「ライオンバス」' },
      ],
    },
  },
  {
    facility: 'すみだ水族館',
    articleSlugs: ['sumida-aquarium-kosodate'],
    visit: { kidReportKey: 'すみだ水族館', spotSlug: '-w6hr' },
    confirmedAt: '2026-12-06',
    rest: {
      status: 'confirmed',
      text: '給湯シンクと授乳室のあるベビー休憩室が5階と6階に1か所ずつ（計2か所）。授乳室に男性は入れません。',
      sources: [
        { url: `${SUMIDA}/about/support/`, label: '公式「ご利用サポート」' },
        { url: `${SUMIDA}/faq/`, label: '公式「よくあるご質問」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '貸し出しはありません（東京スカイツリータウン内のサービスを使う）。館内はスロープとエレベーターがあり、公式はベビーカーを押したままでも問題なく進めると案内しています。ベビーカー置き場は5階の水族館エントランス（館外）にもあります。',
      sources: [
        { url: `${SUMIDA}/faq/`, label: '公式「よくあるご質問」' },
        { url: `${SUMIDA}/about/support/`, label: '公式「ご利用サポート」' },
        { url: `${SUMIDA}/about/floor/`, label: '公式「フロア案内」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '「押上（スカイツリー前）」駅から直通で徒歩5分。入口は5階です。水族館専用の駐車場はなく、東京スカイツリータウンの駐車場（30分450円）を使います。水族館の利用は買い物による駐車割引の対象外です。',
      sources: [
        { url: `${SUMIDA}/faq/`, label: '公式「よくあるご質問」' },
        { url: `${SUMIDA}/guide/kids/`, label: '公式「子どもと一緒に楽しむ」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: '飲食物は持ち込めます（館内では椅子に座って食べる・ゴミは持ち帰る）。館内5階のペンギンプール前に「ペンギンカフェ」があります。',
      sources: [
        { url: `${SUMIDA}/faq/`, label: '公式「よくあるご質問」' },
        { url: `${SUMIDA}/cafe-shop/`, label: '公式「カフェ・ショップガイド」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は、休日はチケット購入に行列ができることがあるとして、Webチケットの事前購入をすすめています。混雑時は待つことや、当日券が買えないことがあります。',
      sources: [
        { url: `${SUMIDA}/guide/kids/`, label: '公式「子どもと一緒に楽しむ」' },
        { url: `${SUMIDA}/about/ticket/`, label: '公式「チケット購入」' },
      ],
    },
    age: {
      status: 'confirmed',
      text: '入場チケットは3歳から必要です（幼児〈3歳以上〉900円・中学生/小学生1,400円・大人2,700円）。',
      sources: [
        { url: `${SUMIDA}/faq/`, label: '公式「よくあるご質問」' },
        { url: `${SUMIDA}/about/price/`, label: '公式「ご利用料金・年間パスポート」' },
      ],
    },
  },
  {
    facility: '神戸どうぶつ王国',
    articleSlugs: ['kobe-animal-kingdom-kosodate'],
    confirmedAt: '2026-12-06',
    rest: {
      status: 'confirmed',
      text: '授乳用のカーテンスペースあり（男性は入室を遠慮）。おむつ替えのシートあり。ミルク用のお湯は全部の飲食店舗で出しています。',
      sources: [{ url: `${KOBE}/information/facilities`, label: '公式「園内サービス」' }],
    },
    stroller: {
      status: 'confirmed',
      text: '貸し出しは有料（500円・返却時に100円返金）で、予約はできません。三輪車・キックボード・台車などは持ち込めません。',
      sources: [{ url: `${KOBE}/information/faq`, label: '公式「よくある質問」' }],
    },
    arrival: {
      status: 'confirmed',
      text: '三宮からポートライナーで「計算科学センター駅」まで約14分。駐車場は普通車880台、普通車は平日700円・土日祝1,000円（いずれも24時間の料金）で、予約はできません。',
      sources: [
        { url: `${KOBE}/information/faq`, label: '公式「よくある質問」' },
        { url: `${KOBE}/access`, label: '公式「交通アクセス」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: 'お弁当などは持ち込めます（席に限りあり）。園内のレストランにキッズメニューがあります。再入場はキングダムパス（年間パスポート）以外は遠慮するよう求めています。',
      sources: [
        { url: `${KOBE}/information/faq`, label: '公式「よくある質問」' },
        { url: `${KOBE}/shops`, label: '公式「レストラン＆ギフトショップ」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は、週末や大型連休は駐車場が満車になるなどして入庫まで待つことがあると案内しています。',
      sources: [{ url: `${KOBE}/access`, label: '公式「交通アクセス」' }],
    },
    age: {
      status: 'confirmed',
      text: '入園料は幼児（4歳・5歳）500円・小学生1,200円・大人2,400円。ポニーライドは3〜6歳、ホースライドは6〜12歳（各500円・各回先着20名の整理券制）、ラクダライドは身長100cm以上が対象。小学生以下の子どもだけで入園しないよう求めています。',
      sources: [
        { url: `${KOBE}/information/fees`, label: '公式「入園料金」' },
        { url: `${KOBE}/interaction/15`, label: '公式「ホース＆ポニーライド」' },
        { url: `${KOBE}/interaction/14`, label: '公式「ラクダライド」' },
        { url: `${KOBE}/information/rules`, label: '公式「王国からのお願い」' },
      ],
    },
  },
  {
    facility: '井の頭自然文化園',
    articleSlugs: ['inokashira-shizen-bunkaen-kosodate'],
    confirmedAt: '2026-12-06',
    rest: {
      status: 'confirmed',
      text: '管理事務所の授乳室は女性だけが入れます（お湯・電子レンジは係員に声をかける）。ほかにベビーケアルーム「mamaro」が1台。おむつ替えシートは本園の資料館トイレを除く全部のトイレにあります。屋根付きで飲食できる場所は、本園の東屋と資料館2階のテラス、分園の東屋（ベンチの数に限りあり）。',
      sources: [
        { url: `${INO}/visitor-info/infant-care/index.html`, label: '公式「乳幼児をお連れの方へ」' },
        { url: `${INO}/visitor-info/faq/index.html`, label: '公式「よくある質問」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '貸し出しはありません。管理事務所の授乳室の建物にはベビーカーを持ち込めず、入口手前の置き場を使います。自転車・三輪車・キックボードは乗り入れできません。',
      sources: [
        { url: `${INO}/visitor-info/infant-care/index.html`, label: '公式「乳幼児をお連れの方へ」' },
        { url: `${INO}/visitor-info/rules/index.html`, label: '公式「注意事項」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '吉祥寺駅の公園口（南口）から徒歩約10分。園の駐車場はありません（周辺の民間駐車場）。動物園（本園）と水生物園（分園）の間は徒歩約5分で、16時を過ぎると行き来して入園できなくなります。',
      sources: [{ url: `${INO}/visitor-info/access/index.html`, label: '公式「交通アクセス」' }],
    },
    food: {
      status: 'confirmed',
      text: '食堂施設はなく、持参したお弁当は園内の野外卓やベンチで食べます。動物園の正門を入った広場のショップで軽食と飲み物を売っています。',
      sources: [
        { url: `${INO}/visitor-info/faq/index.html`, label: '公式「よくある質問」' },
        { url: `${INO}/shops/foodshop/index.html`, label: '公式「フードショップ」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は、土日祝日は周辺の駐車場が大変混むこと、管理事務所の授乳室は土日祝日などに待つことがあると案内しています。',
      sources: [
        { url: `${INO}/visitor-info/access/index.html`, label: '公式「交通アクセス」' },
        { url: `${INO}/visitor-info/infant-care/index.html`, label: '公式「乳幼児をお連れの方へ」' },
      ],
    },
    age: {
      status: 'confirmed',
      text: '入園料は小学生以下と、都内在住・在学の中学生が無料（一般400円）。',
      sources: [{ url: `${INO}/visitor-info/tickets/index.html`, label: '公式「開園時間・休園日・入園料」' }],
    },
  },
  {
    facility: '東京駅（改札内・駅まわりの授乳室）',
    articleSlugs: ['tokyo-station-babyroom'],
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: 'グランスタ東京のベビー休憩室は【改札内】B1のスクエア ゼロ横と八重洲地下中央口改札内の2か所で、オムツ替えベッド・手洗器・授乳用イスがあります（2025年5月23日時点の案内）。グランスタの別の特集（2025年5月1日時点）は、改札内1Fの新幹線北のりかえ口（新幹線改札内）を加えた3か所と案内しています。大丸東京店は9階に、カーテン付きの授乳コーナー3ヶ所・おむつ替えベッド4台と、浄水された調乳に適温75°Cのお湯があります。KITTE丸の内の授乳室は5Fで、室内におむつ替え台があります。',
      sources: [
        { url: 'https://www.gransta.jp/news/info/nursing_room202011/', label: '公式「「ベビー休憩室（授乳室）」ご案内」（グランスタ）' },
        { url: 'https://www.gransta.jp/news/info/okosama_gransta/', label: '公式「お子さまと一緒に楽しめる、グランスタのおすすめショップ＆施設」（グランスタ）' },
        { url: 'https://www.daimaru.co.jp/tokyo/service/okosama.html', label: '公式「お子様連れのお客様に」（大丸東京店）' },
        { url: 'https://marunouchi.jp-kitte.jp/shop/floor/floor.jsp', label: '公式「フロアガイド」（KITTE丸の内）' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '大丸東京店の9階ベビー休憩室は、おむつ替えベッド4台が「ベビーカー収納可」と案内されています。店内には車イス・ベビーカー優先エレベーター（JR側エレベーター〈右側〉・八重洲側エレベーター〈右側〉）があります。グランスタは、改札内のベビー休憩室をベビーカーでも入りやすい広さと案内しています。KITTE丸の内のベビーカーでの動き方は、公式に記載が見つかりませんでした。',
      sources: [
        { url: 'https://www.daimaru.co.jp/tokyo/service/okosama.html', label: '公式「お子様連れのお客様に」（大丸東京店）' },
        { url: 'https://www.daimaru.co.jp/tokyo/service/okarada.html', label: '公式「お身体の不自由な方やご高齢のお客様に」（大丸東京店）' },
        { url: 'https://www.gransta.jp/news/info/okosama_gransta/', label: '公式「お子さまと一緒に楽しめる、グランスタのおすすめショップ＆施設」（グランスタ）' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: 'グランスタのベビー休憩室は改札内B1（スクエア ゼロ横・八重洲地下中央口改札内）にあり、改札を出ずに行けます。大丸東京店は「JR東京駅八重洲北口改札を出てすぐ」で、ベビー休憩室は9階です。KITTE丸の内はJR東京駅の丸の内南口から徒歩約1分、丸ノ内線の東京駅からは地下道で直結です。駅構内のエレベーターの位置は、JR東日本のページを取得できず、東京ステーションシティの構内図は画像のため、文字で確かめられませんでした。',
      sources: [
        { url: 'https://www.gransta.jp/news/info/nursing_room202011/', label: '公式「「ベビー休憩室（授乳室）」ご案内」（グランスタ）' },
        { url: 'https://www.daimaru.co.jp/tokyo/access.html', label: '公式「交通・アクセス」（大丸東京店）' },
        { url: 'https://marunouchi.jp-kitte.jp/guide/', label: '公式「ＫＩＴＴＥについて」（KITTE丸の内）' },
      ],
    },
    food: {
      status: 'confirmed',
      text: 'グランスタの特集（2025年5月1日時点）は、ベビー休憩室と同じ改札内B1にあるSTATION RESTAURANT THE CENTRAL（お子さまプレートあり・チャイルドチェアあり）と回転寿司 羽田市場（チャイルドチェアあり）を挙げています。お子さま用のイスや食器、離乳食の温めに対応しているショップがエキナカ・エキソトのどちらにもあるとも案内しています（2022年2月17日時点・詳しくは各ショップへ）。',
      sources: [
        { url: 'https://www.gransta.jp/news/info/okosama_gransta/', label: '公式「お子さまと一緒に楽しめる、グランスタのおすすめショップ＆施設」（グランスタ）' },
        { url: 'https://www.gransta.jp/news/info/200228diversity/', label: '公式「ベビーカー・車いすでも安心！東京駅“バリアフリー”のお店特集」（グランスタ）' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: 'グランスタ・大丸東京店・KITTE丸の内の公式サイトで、授乳室の混雑情報や混雑予想の掲載は見つかりませんでした。大丸東京店はサービスガイドで「トイレの空き状況を調べる」「喫茶の空き状況を調べる」を案内しています。',
      sources: [
        { url: 'https://www.daimaru.co.jp/tokyo/service/', label: '公式「サービスガイド」（大丸東京店）' },
      ],
    },
    age: {
      status: 'confirmed',
      text: '授乳室を男性も使えるかと対象年齢は、グランスタ・大丸東京店・KITTE丸の内の公式ページに記載が見つかりませんでした。大丸東京店は1階の店内ご案内所でAB型ベビーカー（対象年齢1ヶ月～48ヶ月）を貸し出しています（料金の記載は見つかりませんでした）。グランスタの特集（2025年5月1日時点）では、改札内B1のBAGGAGE STORAGE+などでベビーカーを貸し出し、最初の1時間250円・以降30分毎100円で、事前の会員登録と予約が必要です。',
      sources: [
        { url: 'https://www.daimaru.co.jp/tokyo/service/okosama.html', label: '公式「お子様連れのお客様に」（大丸東京店）' },
        { url: 'https://www.gransta.jp/news/info/okosama_gransta/', label: '公式「お子さまと一緒に楽しめる、グランスタのおすすめショップ＆施設」（グランスタ）' },
      ],
    },
    notices: [
      {
        text: 'グランスタ東京のベビー休憩室では哺乳瓶の洗浄はできますが、哺乳瓶の消毒器は撤去されたと公式が案内しています（2025年5月23日時点の案内）。',
        sources: [
          { url: 'https://www.gransta.jp/news/info/nursing_room202011/', label: '公式「「ベビー休憩室（授乳室）」ご案内」（グランスタ）' },
        ],
      },
      {
        text: '大丸東京店は「1月1日と1月2日を除き、休まず営業」と案内しています。年始に行く日は公式の営業時間を見てください。',
        sources: [
          { url: 'https://www.daimaru.co.jp/tokyo/hours.html', label: '公式「営業時間」（大丸東京店）' },
        ],
      },
    ],
  },
  {
    facility: '葛西臨海水族園',
    articleSlugs: ['kasai-aquarium-kosodate'],
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: '授乳室は本館2階で、ベビーケアルーム「mamaro」が3台あり、男性も使えます。ミルク用のお湯は案内カウンター・レストラン・チケット売り場事務所のスタッフに、離乳食を温める電子レンジはレストランのスタッフに頼みます。おむつ交換台は園内のすべてのトイレ、子ども用補助便座は本館のすべての洋式トイレにあります。正門横のレストハウス（休憩スペース・授乳室を含む）は2026年12月1日で利用が終わりました。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/infant-care/index.html', label: '公式「乳幼児をお連れの方」' },
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/faq/index.html', label: '公式「よくある質問」' },
        { url: 'https://www.tokyo-zoo.net/kasai/news/13716/index.html', label: '公式のお知らせ「12月3日から正門の位置が変わります。また、11月下旬から一部の施設が利用できなくなります」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: 'ベビーカーの貸し出しはありません。ベビーカーで入館できますが館内に置き場はなく、置き場はチケット売り場だけです。館内には階段を使う展示が3か所あります（「ペンギンの生態」エリア階段下の水槽展示部分・「東京の海」エリアの階段上の通路・「発光生物」）。車いすやベビーカーで通れるルートは公式の「車いす・ベビーカーマップ」（PDF）に載っています。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/infant-care/index.html', label: '公式「乳幼児をお連れの方」' },
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/faq/index.html', label: '公式「よくある質問」' },
        { url: 'https://www.tokyo-zoo.net/kasai/map/index.html', label: '公式「園内マップ」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: 'JR京葉線「葛西臨海公園」駅から徒歩5分。水族園に駐車場はなく、葛西臨海公園駐車場（24時間営業・182台・普通車は1時間まで400円、以後30分ごとに200円。月〜金は入庫後12時間の最大1,600円、土日祝は最大料金なし）を使います。公式は土日祝など混雑時は公共交通機関を使うよう案内しています。2026年12月3日から正門の位置が変わりました（新しい位置は公式のお知らせの図で確かめてください）。入園は16時までです。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/access/index.html', label: '公式「交通アクセス」' },
        { url: 'https://www.tokyo-park.or.jp/park/kasairinkai/', label: '東京都公園協会「葛西臨海公園」' },
        { url: 'https://www.tokyo-zoo.net/kasai/news/13716/index.html', label: '公式のお知らせ「12月3日から正門の位置が変わります。また、11月下旬から一部の施設が利用できなくなります」' },
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/tickets/index.html', label: '公式「開園時間・休園日・入園料」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: '園内の飲食店はセルフサービスのレストラン「シーウィンド」1軒だけで、10:15〜16:30（ラストオーダー）、ホールは17時まで使えます。お弁当はレストランに持ち込めます（係員に申し出る・団体は控える）。雨の日にお弁当を食べられる屋根付きの場所はレストランの一区画の持ち込みスペースで、繁忙日は用意できない場合があります。アレルゲンの一覧表はレストランのスタッフに頼めます。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/shops/foodshop/index.html', label: '公式「レストラン」' },
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/faq/index.html', label: '公式「よくある質問」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式は過去の入園状況にもとづく「混雑予想カレンダー」を出しています（日ごとの予想は公式のカレンダーで見てください）。同じページで、団体入園は午前中に集中する傾向があると案内しています。土日祝など混雑時は公共交通機関を使うよう公式は案内し、東京都公園協会は行楽シーズンの休日は駐車場が大変混み、長時間待つ場合があるとしています。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/crowd-forecast-calendar/index.html', label: '公式「混雑予想カレンダー」' },
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/access/index.html', label: '公式「交通アクセス」' },
        { url: 'https://www.tokyo-park.or.jp/park/kasairinkai/', label: '東京都公園協会「葛西臨海公園」' },
      ],
    },
    age: {
      status: 'confirmed',
      text: '入園料は一般700円、中学生250円（都内在住・在学の中学生は無料・学生証など証明できるものが要る）、65歳以上350円、小学6年生までは無料です。年間パスポートは一般2,800円・65歳以上1,400円。みどりの日（5月4日）・都民の日（10月1日）・開園記念日（10月10日）は無料開園日です。何歳から楽しめるかの案内は、公式に記載が見つかりませんでした。',
      sources: [
        { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/tickets/index.html', label: '公式「開園時間・休園日・入園料」' },
      ],
    },
    notices: [
      {
        text: 'リニューアル工事にともない、2026年12月3日から正門の位置が変わりました。正門横のレストハウス（休憩スペース・授乳室を含む）は2026年12月1日まで、正門横のギフトショップ「アクアスケープ」は11月30日までで利用が終わっています。',
        sources: [
          { url: 'https://www.tokyo-zoo.net/kasai/news/13716/index.html', label: '公式のお知らせ「12月3日から正門の位置が変わります。また、11月下旬から一部の施設が利用できなくなります」' },
        ],
      },
      {
        text: '年末年始は2026年12月29日〜2027年1月1日が休園で、2027年1月2日9時30分から開園します。',
        sources: [
          { url: 'https://www.tokyo-zoo.net/kasai/news/14387/index.html', label: '公式のお知らせ「年末年始の動物園・水族園の開園状況」' },
          { url: 'https://www.tokyo-zoo.net/kasai/visitor-info/tickets/index.html', label: '公式「開園時間・休園日・入園料」' },
        ],
      },
      {
        text: '2028年のリニューアルに向けて展示生物の種類・数を順次変えています。クロマグロは新たな導入を控えているため群れの数が徐々に減っており、「世界の海」エリアでも一部の展示を中止・変更しています（2026年11月3日更新の公式のお知らせ）。',
        sources: [
          { url: 'https://www.tokyo-zoo.net/kasai/news/4184/index.html', label: '公式のお知らせ「展示休止やイベント中止などのお知らせ」' },
          { url: 'https://www.tokyo-zoo.net/kasai/news/13576/index.html', label: '公式のお知らせ「水族園リニューアル準備にともなうクロマグロの状況のお知らせ」' },
        ],
      },
    ],
  },
  {
    facility: '軽井沢・プリンスショッピングプラザ',
    articleSlugs: ['karuizawa-shopping-mall'],
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: '授乳室は6か所（ニューウエスト多目的スペース内・軽井沢プリンスボウル1F〈mamaro〉・ニューイースト地下化粧室横・ガーデンモール中央化粧室脇・フードコート内・スーベニアコート内）。公式のよくある質問は、ニューウエスト・ニューイースト・ガーデンモール・フードコート・スーベニアコートの授乳室に給湯器と電子レンジがあると案内しています。プリンスボウル1F（mamaro）には電子レンジ・給湯器はありません。おむつ替えシートはウエスト・イースト・ツリーモールなどの化粧室や授乳室にあります。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/kidsnavi', label: '公式「キッズナビ」' },
        { url: 'https://www.karuizawa-psp.jp/faq/', label: '公式「よくある質問」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '100円硬貨を入れるコインロック式のベビーカーがあり、100円は返却時に戻ります。対象は生後2ヵ月〜48ヵ月まで（身長103cmまで、体重18kg以下）。貸し出し場所はセンターモール（フードコート入口）・ニューウエスト（多目的スペース）・イースト（休憩スペース）・ニューイースト（地下化粧室横）・ガーデンモール（中央化粧室脇）・ツリーモール（タリーズコーヒー横）の6か所です。数に限りがあり、当日貸出しのみ・事前予約はできません。使った後は元の場所に返します。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/kidsnavi', label: '公式「キッズナビ」' },
        { url: 'https://www.karuizawa-psp.jp/faq/', label: '公式「よくある質問」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '電車なら北陸新幹線 軽井沢駅南口から徒歩3分です（駅からの段差やエレベーターは、公式のアクセスページに記載が見つかりませんでした）。車はP1〜P7の7エリア・約3500台（一部は車高2.1mまで）で、入庫後2時間まで無料・以後1時間ごと100円、精算は現金のみ。30,000円以上の買い物で終日無料になりますが、キッズパークの利用は駐車料金割引サービスの対象外です。施設内（プリンスホテル含む）はピックアップバスが毎日運行しています。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/access/another', label: '公式「交通アクセス（電車でお越しの場合）」' },
        { url: 'https://www.karuizawa-psp.jp/access/', label: '公式「交通アクセス・駐車場」' },
        { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
        { url: 'https://www.karuizawa-psp.jp/service/detail/', label: '公式「施設・サービス案内」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: 'フードコートの8店（アトリエ カフェ&デリ・軽井沢フラットブレッズなど）は、2026年12月の通常時は10:00〜19:00、12月31日は18:00まで（L.O.は閉店の15分前）。「軽井沢 味の街」の店は12月の通常時11:00〜21:00、31日は19:00までです。飲食店の営業時間は店により異なります。キッズパークの場内には水分補給の飲み物は持ち込めますが、食べ物は場内で売っているもの以外は持ち込めません。芝生ひろばでのお弁当の持ち込みについては公式に記載が見つかりませんでした。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/time/index/202612', label: '公式「営業時間」（2026年12月）' },
        { url: 'https://www.karuizawa-psp.jp/faq/', label: '公式「よくある質問」' },
        { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '公式サイトで混雑予想の掲載は見つかりませんでした。公式は駐車場（P1〜P7）の今の混雑状況をサイトで出し、混雑時は入庫制限をかける場合があると案内しています。碓氷軽井沢I.C.経由のプリンス通りは連休中に大変渋滞するとして、混雑時のおすすめルート（松井田妙義I.C.・碓氷峠・P7駐車場）を示しています。館内の飲食店の今の混雑状況も公式から見られます（一部除外店あり）。キッズパークは混雑時に入場規制をする場合があります。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/access/parking', label: '公式「駐車場混雑状況」' },
        { url: 'https://www.karuizawa-psp.jp/access/', label: '公式「交通アクセス・駐車場」' },
        { url: 'https://www.karuizawa-psp.jp/service/detail/', label: '公式「施設・サービス案内」' },
        { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
      ],
    },
    age: {
      status: 'confirmed',
      text: 'キッズパーク（ツリーモール芝生ひろば）は0〜12才が対象で、2026年11月1日〜2027年3月19日は30分500円・延長30分300円・1日券1,000円（当日に限り再入場可）。保護者は無料、支払いはキャッシュレス決済のみ、営業は10:00〜16:30（天候・日照時間で変更・クローズあり）です。遊具の推奨年齢は0〜3才・3才〜・6才〜です。屋内の「あそびパーク」は15分こども400円・おとな250円で、こども料金は1歳～小学6年生まで（保護者の同伴が必要）。',
      sources: [
        { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
        { url: 'https://www.karuizawa-psp.jp/kidsnavi', label: '公式「キッズナビ」' },
      ],
    },
    notices: [
      {
        text: 'キッズパークの料金は、キッズパークのページでは2026年11月1日〜2027年3月19日が30分500円・延長30分300円ですが、キッズナビには30分700円・延長30分500円の表示が残っています（2026年12月7日確認）。行く前にキッズパークのページで確かめてください。',
        sources: [
          { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
          { url: 'https://www.karuizawa-psp.jp/kidsnavi', label: '公式「キッズナビ」' },
        ],
      },
      {
        text: '2026年12月の営業時間は10:00〜19:00で、12月31日は18:00まで。2027年1月1日・2日は9:00〜20:00、1月9日・10日は10:00〜20:00です（2026年12月7日時点の公式の営業時間ページ。2027年3月までの表示に休業日はありません）。営業時間は予告なく変わる場合があると公式は案内しています。キッズパークは施設メンテナンスによる閉鎖を除き原則無休（不定休）です。',
        sources: [
          { url: 'https://www.karuizawa-psp.jp/time/index/202612', label: '公式「営業時間」（2026年12月）' },
          { url: 'https://www.karuizawa-psp.jp/time/index/202701', label: '公式「営業時間」（2027年1月）' },
          { url: 'https://www.karuizawa-psp.jp/time/index/202703', label: '公式「営業時間」（2027年3月）' },
          { url: 'https://www.karuizawa-psp.jp/kidspark/', label: '公式「キッズパーク」' },
        ],
      },
    ],
  },
  {
    facility: '有楽町駅まわり（子連れランチの段取り）',
    articleSlugs: ['yurakucho-kodzure-lunch'],
    visit: { kidReportKey: '東京ミッドタウン日比谷', spotSlug: '-o76e', label: '東京ミッドタウン日比谷', covers: '混み具合・授乳とおむつ替え' },
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: '日比谷シャンテはB2Fにベビーケアルーム「mamaro（ママロ）」があり、利用時間は11:00〜22:00です。おむつ交換台は女性トイレがB2F・B1F・2F・3F、男性トイレがB2Fにあります。東京ミッドタウン日比谷は2Fにベビー休憩室（11:00〜21:00）があり、室内にシンク・授乳室・オムツ替えベッドがあります。ミルク用のお湯と男性の利用可否は、両館の公式に記載が見つかりませんでした。有楽町マルイ・ルミネ有楽町・KITTE丸の内の授乳室は、12月7日時点で公式ページから確かめられませんでした。',
      sources: [
        { url: 'https://www.hibiya-chanter.com/guide/', label: '日比谷シャンテ公式「施設案内」' },
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/service/baby/', label: '東京ミッドタウン日比谷公式「小さなお子様をお連れのお客様へ」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '日比谷シャンテは1Fサービスカウンター（晴海通り側入口）で貸し出し、受付は19:30まで、店内での使用に限り、予約はできません（台数の記載はありません）。東京ミッドタウン日比谷は1Fインフォメーションで10台、貸出は11:00〜19:30（19:30までに返却）、館内に限り予約不可で、携帯電話の番号か身分証の提示が要ります。有楽町マルイは車いす・ベビーカー等の専用エレベーターがあり、全ての入口に段差がないと案内しています。マルイ・ルミネ有楽町の貸し出しは公式ページで確かめられませんでした。',
      sources: [
        { url: 'https://www.hibiya-chanter.com/guide/', label: '日比谷シャンテ公式「施設案内」' },
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/service/baby/', label: '東京ミッドタウン日比谷公式「小さなお子様をお連れのお客様へ」' },
        { url: 'https://www.0101.co.jp/086/facility/', label: '有楽町マルイ公式「サービス・施設情報」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '日比谷シャンテはJR有楽町駅 日比谷口から徒歩5分で、東京メトロ千代田線 日比谷駅のA11出口、日比谷線 日比谷駅の東京ミッドタウン日比谷連絡口に直結しています。東京ミッドタウン日比谷は千代田線・日比谷線・都営三田線の日比谷駅に直結、JR有楽町駅から徒歩5分です。有楽町マルイはJR有楽町駅の中央口改札を出て左へ進み、50mほどで1F正面入口（JR有楽町側の正面入口は自動ドア）。KITTE丸の内はJR有楽町駅から徒歩約6分です。',
      sources: [
        { url: 'https://www.hibiya-chanter.com/access/', label: '日比谷シャンテ公式「アクセス」' },
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/access/', label: '東京ミッドタウン日比谷公式「アクセス」' },
        { url: 'https://www.0101.co.jp/086/access/', label: '有楽町マルイ公式「アクセス情報」' },
        { url: 'https://www.0101.co.jp/086/facility/', label: '有楽町マルイ公式「サービス・施設情報」' },
        { url: 'https://marunouchi.jp-kitte.jp/guide/access.jsp', label: 'KITTE丸の内公式「アクセス＆駐車場」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: '日比谷シャンテはB2Fがレストランフロアで、リンガーハット トウキョウ プレミアム・東京洋食屋 神田グリル・パスタ&ピッツァ 壁の穴・築地 寿司清・日比谷別亭 花旬庵など12店が並び、ベビーケアルームも同じB2Fです（レストランは11:00〜22:00）。東京ミッドタウン日比谷はベビー休憩室のある2FにVärmen・LUBINA・DIYAなどのレストランがあり、B1にはHIBIYA FOOD HALLの店が集まります。子ども椅子・キッズメニューは、各館の公式フロアガイドでは確かめられませんでした。',
      sources: [
        { url: 'https://www.hibiya-chanter.com/floorguide/index_floor-b2f.html', label: '日比谷シャンテ公式「フロアガイド B2F」' },
        { url: 'https://www.hibiya-chanter.com/guide/', label: '日比谷シャンテ公式「施設案内」' },
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/restaurants/', label: '東京ミッドタウン日比谷公式「レストラン＆フード」' },
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/service/baby/', label: '東京ミッドタウン日比谷公式「小さなお子様をお連れのお客様へ」' },
      ],
    },
    crowd: { status: 'unconfirmed', note: '日比谷シャンテ・東京ミッドタウン日比谷・有楽町マルイ・KITTE丸の内の公式ページに、混雑予想や混雑状況の掲載は見つかりませんでした（2026年12月7日確認）。ルミネ有楽町は公式サイトが緊急メンテナンス中で確かめられませんでした。' },
    age: {
      status: 'confirmed',
      text: '東京ミッドタウン日比谷のベビーカー貸し出しは生後1カ月〜4歳（48ヶ月）までのお子様が対象です。日比谷シャンテの貸し出しは、対象年齢の記載が公式に見つかりませんでした。ベビーカー貸し出しとベビー休憩室の料金は、両館とも公式ページに記載が見つかりませんでした。シャンテのベビーケアルーム「mamaro」は、30分以上の利用では安全確認のため開ける場合があると案内しています。',
      sources: [
        { url: 'https://www.hibiya.tokyo-midtown.com/jp/service/baby/', label: '東京ミッドタウン日比谷公式「小さなお子様をお連れのお客様へ」' },
        { url: 'https://www.hibiya-chanter.com/guide/', label: '日比谷シャンテ公式「施設案内」' },
      ],
    },
    notices: [
      {
        text: '日比谷シャンテは2026年12月31日と2027年1月1日が休館日です。12月30日と1月2日・3日はB2Fレストランフロアが11:00〜20:00の短縮営業で、1Fサービスカウンターはショッピングフロアの営業時間と同じになります。',
        sources: [
          { url: 'https://www.hibiya-chanter.com/information/detail/index_cd-000060.html', label: '日比谷シャンテ公式「年末年始の営業時間に関して」' },
        ],
      },
      {
        text: 'ガスト 銀座インズ店は、12月31日は16時に閉店、1月1日は終日閉店すると公式の店舗ページに掲載しています（2026年12月7日確認）。',
        sources: [
          { url: 'https://store-info.skylark.co.jp/gusto/map/018966/', label: 'すかいらーく公式「ガスト 銀座インズ店」' },
        ],
      },
    ],
  },
  {
    facility: '北千住駅まわり（子連れランチの段取り）',
    articleSlugs: ['kita-senju-kodzure-lunch'],
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: '北千住マルイ5Fのベビー休憩室の中に授乳室があり、ベビーベッド6台・調乳専用浄水・給湯器があります（電子レンジはなしと公式に明記）。足立区の「赤ちゃん休憩室」登録施設一覧（令和8年11月現在）では、北千住マルイ5Fは全日10：00～20：00・男性の利用〇です。東武の北千住駅は、男性用・女性用・バリアフリートイレにベビーチェアとベビーシートがあると案内しています。ルミネ北千住の授乳室は、公式サイトが緊急メンテナンス中のため確かめられませんでした（2026年12月7日）。',
      sources: [
        { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        { url: 'https://www.city.adachi.tokyo.jp/documents/2949/akachan20261101.csv', label: '足立区公式「赤ちゃん休憩室登録施設一覧」（令和8年11月現在・CSV）' },
        { url: 'https://www.tobu.co.jp/railway/guide/station/info/1204.html', label: '東武鉄道公式「北千住駅」' },
        { url: 'https://www.lumine.ne.jp/kitasenju/', label: 'ルミネ公式（北千住の営業時間）' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: '北千住マルイはB1F・1F・2F・5F・9Fの駅側エレベーターホールでベビーカーを無料で貸し出しています（台数に限りあり）。館内にはベビーカー・車椅子優先のエレベーター（駅側1・2号機、川側5号機）があり、すべての入店口に段差はないと案内しています。駅では、つくばエクスプレスと東武の公式がエレベーターの設置を載せています。ルミネ北千住の貸し出しは、公式サイトのメンテナンス中で確かめられませんでした。',
      sources: [
        { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        { url: 'https://www.mir.co.jp/route_map/kita-senju/', label: 'つくばエクスプレス公式「北千住駅」' },
        { url: 'https://www.tobu.co.jp/railway/guide/station/info/1204.html', label: '東武鉄道公式「北千住駅」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: '北千住マルイの公式は、東京メトロ千代田線なら「千住ミルディス方面改札口」を出て目の前がマルイB1Fの入り口で、地下通路にはスロープもあると案内しています（車いすで5分）。JR常磐線・つくばエクスプレス・東武伊勢崎線・日比谷線からは西口改札を出て、西口エレベーターで2階のペデストリアンデッキへ出ると、マルイ2Fの向かって1番左側の入口が自動ドアです（車いすで10分）。つくばエクスプレスの出口案内では、西口（北改札側）が千住ミルディス（北千住マルイ）の方面です。',
      sources: [
        { url: 'https://www.0101.co.jp/084/access/', label: '北千住マルイ公式「アクセス情報」' },
        { url: 'https://www.mir.co.jp/route_map/kita-senju/', label: 'つくばエクスプレス公式「北千住駅」' },
      ],
    },
    food: {
      status: 'confirmed',
      text: '北千住マルイはB1F～8Fが10:00～20:00、9Fレストランが11:00～22:00です。授乳室のある5Fのベビー休憩室と9Fのレストランは同じ建物の中にあります。公式の施設情報には、1Fに「フードコート出入口」の記載があります。ルミネ北千住は8Fレストラン・書籍が11:00～22:00、B1/1F食品が10:00～20:30です。',
      sources: [
        { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        { url: 'https://www.lumine.ne.jp/kitasenju/', label: 'ルミネ公式（北千住の営業時間）' },
      ],
    },
    crowd: { status: 'unconfirmed', note: '北千住マルイ・ルミネ北千住（営業時間の掲載のみ）・EQUiA北千住・東武・つくばエクスプレス・足立区の公式ページに、混雑予想や空いている時間の掲載は見つかりませんでした。東京メトロとJR東日本の北千住駅のページは取得できず、確かめられませんでした（2026年12月7日）。' },
    age: {
      status: 'confirmed',
      text: '北千住マルイのベビーカー貸出は、生後10ヶ月以上～2歳までのお子さま用で無料です。足立区の「赤ちゃん休憩室」は、授乳やおむつ替えの必要がある乳幼児（0歳児から概ね3歳児まで）とその保護者が対象です。区は男性が利用できない施設もあると案内しており、北千住マルイ5Fは区の一覧で男性の利用〇です。ルミネ北千住のベビーカー貸出の対象月齢は確かめられませんでした。',
      sources: [
        { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        { url: 'https://www.city.adachi.tokyo.jp/kodomokate/k-kyoiku/kosodate/shien-akachan.html', label: '足立区公式「赤ちゃん休憩室」' },
        { url: 'https://www.city.adachi.tokyo.jp/documents/2949/akachan20261101.csv', label: '足立区公式「赤ちゃん休憩室登録施設一覧」（令和8年11月現在・CSV）' },
      ],
    },
    notices: [
      {
        text: '北千住マルイは、2026年12月31日（木）はB1F・1F（食遊館）のみ9:30～18:30の営業で2F～9Fは休業、2027年1月1日（金）～1月3日（日）は休業、1月4日（月）から通常営業と公式が案内しています。',
        sources: [
          { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        ],
      },
      {
        text: '北千住マルイの屋上広場（12F・11:00～16:00）は、3月初～11月末のみの開放と公式が案内しています。',
        sources: [
          { url: 'https://www.0101.co.jp/084/facility/', label: '北千住マルイ公式「サービス・施設情報」' },
        ],
      },
    ],
  },
  {
    facility: '錦糸町駅まわり（子連れランチの段取り）',
    articleSlugs: ['kinshicho-kodzure-lunch'],
    confirmedAt: '2026-12-07',
    rest: {
      status: 'confirmed',
      text: '授乳室は、オリナス錦糸町がモール3F・コアB1F、錦糸町マルイが4Fのベビールーム（個室あり・おむつ替え台は個室の外にも設置）、テルミナが4F・5F（ベビールームは4F）、アルカキット錦糸町は5Fのアカチャンホンポの中です。アルカキットの授乳室には給湯設備があると公式に書かれています。ほかの3館のお湯の有無と、4館とも男性が入れるかどうかは、各館の公式案内に記載が見つかりませんでした。テルミナ2ラガールの授乳室は2026年3月に閉鎖しています。',
      sources: [
        { url: 'https://olinas.jp/service/', label: 'オリナス錦糸町 公式「サービスのご案内」' },
        { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        { url: 'https://www.termina.info/service/', label: '錦糸町テルミナ 公式「サービス案内」' },
        { url: 'https://www.mitsui-shopping-park.com/arcakit/service/service_05.html', label: 'アルカキット錦糸町 公式「授乳室」' },
        { url: 'https://stores.akachan.jp/35', label: 'アカチャンホンポ 公式「アルカキット錦糸町店」' },
      ],
    },
    stroller: {
      status: 'confirmed',
      text: 'ベビーカーの貸し出しは、オリナス錦糸町がモール1Fのインフォメーションカウンターで無料（貸出時間10:00〜18:30・本人確認書類の提示が必要・台数に限りあり）、錦糸町マルイが1Fのエレベーターホールで生後1ヵ月〜4才（48ヵ月）まで用です。台数は両館とも公式に書かれていません。テルミナとアルカキット錦糸町の公式サービス案内には、ベビーカー貸し出しの記載が見つかりませんでした。駅構内（JR・東京メトロ）のエレベーターの位置は、この表では確かめられていません。',
      sources: [
        { url: 'https://olinas.jp/service/', label: 'オリナス錦糸町 公式「サービスのご案内」' },
        { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        { url: 'https://www.termina.info/service/', label: '錦糸町テルミナ 公式「サービス案内」' },
        { url: 'https://www.mitsui-shopping-park.com/arcakit/service/', label: 'アルカキット錦糸町 公式「施設/サービス案内」' },
      ],
    },
    arrival: {
      status: 'confirmed',
      text: 'オリナス錦糸町は東京メトロ半蔵門線 錦糸町駅の4番出口から徒歩3分、JR総武線 錦糸町駅の北口から徒歩5分（錦糸公園の北側）。錦糸町マルイはJR錦糸町駅南口と半蔵門線1番出口から徒歩1分。アルカキット錦糸町はJR錦糸町駅北口からすぐ、半蔵門線3番出口から左へ徒歩1分。テルミナは錦糸町駅直結の駅ビルです。錦糸町マルイの南側入口（亀戸餃子側）は、工事で2027年1月中旬〜3月中旬に閉鎖の予定です。',
      sources: [
        { url: 'https://olinas.jp/access/', label: 'オリナス錦糸町 公式「交通アクセス」' },
        { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        { url: 'https://www.mitsui-shopping-park.com/arcakit/access/access_02.html', label: 'アルカキット錦糸町 公式「アクセス（電車）」' },
        { url: 'https://stores.akachan.jp/35', label: 'アカチャンホンポ 公式「アルカキット錦糸町店」' },
        { url: 'https://www.termina.info/', label: '錦糸町テルミナ 公式トップ' },
      ],
    },
    food: {
      status: 'confirmed',
      text: 'オリナス錦糸町はフードコート「Food palette」がモール3F（10:00〜21:00）で、授乳室も同じモール3Fにあります（レストランはモール4F・11:00〜23:00）。テルミナはレストランが5F（11:00〜22:00）で、授乳室は4F・5F。錦糸町マルイはレストランが7F（11:00〜22:00）で、授乳室は4F。アルカキット錦糸町はレストラン街が10F（11:00〜22:30）で、授乳室は5Fのアカチャンホンポの中です。',
      sources: [
        { url: 'https://olinas.jp/service/', label: 'オリナス錦糸町 公式「サービスのご案内」' },
        { url: 'https://www.termina.info/service/', label: '錦糸町テルミナ 公式「サービス案内」' },
        { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        { url: 'https://www.mitsui-shopping-park.com/arcakit/service/', label: 'アルカキット錦糸町 公式「施設/サービス案内」' },
        { url: 'https://stores.akachan.jp/35', label: 'アカチャンホンポ 公式「アルカキット錦糸町店」' },
      ],
    },
    crowd: {
      status: 'confirmed',
      text: '4館の公式サイトで混雑予想の掲載は見つかりませんでした。アルカキット錦糸町は駐車場の案内で、土日・祝日は大変混雑するとして、なるべく公共交通機関で来るよう求めています。テルミナも駐車場（56台）は台数に限りがあるとして、公共交通機関の利用への協力を求めています。オリナス錦糸町と錦糸町マルイの公式案内には、混雑についての記載が見つかりませんでした。',
      sources: [
        { url: 'https://www.mitsui-shopping-park.com/arcakit/access/access_01.html', label: 'アルカキット錦糸町 公式「アクセス・駐車場（車）」' },
        { url: 'https://www.termina.info/access/', label: '錦糸町テルミナ 公式「アクセス・駐車場」' },
      ],
    },
    age: {
      status: 'confirmed',
      text: 'ベビーカーの貸し出しは、錦糸町マルイが生後1ヵ月〜4才（48ヵ月）まで用で、オリナス錦糸町は料金無料です（対象年齢の記載なし）。錦糸町マルイ4Fの「NICOPA & nico ground」は、運営会社の公式ページに料金と対象年齢の記載が見つかりませんでした。錦糸公園は常時開園・休園日なしで、ちびっこ広場は児童ゾーンと幼児ゾーンに分かれています。公園の水遊び施設は7月から9月まで（午前9時から午後4時まで）で、紙オムツでは利用できません。',
      sources: [
        { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        { url: 'https://olinas.jp/service/', label: 'オリナス錦糸町 公式「サービスのご案内」' },
        { url: 'https://www.karzoc.co.jp/store/storeinfo/kinshicho/', label: '運営会社カーゾック 公式「NICOPA & nico ground 丸井錦糸町店」' },
        { url: 'https://www.city.sumida.lg.jp/sisetu_info/kouen/kunai_park_annai/sumida_park/park14.html', label: '墨田区 公式「錦糸公園」' },
        { url: 'https://www.city.sumida.lg.jp/sisetu_info/kouen/riyou/mizushisetsu.html', label: '墨田区 公式「水遊びができる公園」' },
      ],
    },
    notices: [
      {
        text: '錦糸町マルイは12月31日(木)休業、2027年1月1日(金)は全館休業、1月2日(土)・3日(日)も休業（B1Fのジャパンミートは営業）で、1月4日(月)から通常営業です。アルカキット錦糸町のアカチャンホンポは12/31が10:00〜18:00、1月1日（元日）が店休日です。',
        sources: [
          { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
          { url: 'https://stores.akachan.jp/35', label: 'アカチャンホンポ 公式「アルカキット錦糸町店」' },
        ],
      },
      {
        text: '錦糸町マルイの4Fみんなのトイレは故障中で、現在使えないと公式が案内しています（2026年12月7日に確認）。',
        sources: [
          { url: 'https://www.0101.co.jp/054/facility/', label: '錦糸町マルイ 公式「サービス・施設情報」' },
        ],
      },
    ],
  },
];

const BY_ARTICLE = new Map<string, ParentEaseEntry>();
for (const e of PARENT_EASE) for (const s of e.articleSlugs) BY_ARTICLE.set(s, e);

export function getParentEaseForArticle(slug: string): ParentEaseEntry | null {
  return BY_ARTICLE.get(slug) ?? null;
}
