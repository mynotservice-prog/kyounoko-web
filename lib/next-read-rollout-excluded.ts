/**
 * 実験48 の型を広げるときに除く記事（2027-01-18 の公開を想定して 2026-12-23 に作成）。
 * 公開日に測定の窓が閉じていない、ほかの実験の処置・対照と定期便の新規記事。出所は docs/experiments-active.md
 * （開いている変更案の差分を含む）と横断の実験台帳。凍結の記事と noindex はここに入れず、描画のときに別に除く。
 * **出す日がずれる・新しい実験が登録された場合は、この一覧を作り直してから出す。** 判定が終わった実験の行は外してよい。
 */
export const NEXT_READ_ROLLOUT_EXCLUDED: ReadonlySet<string> = new Set([
  // 実験31
  'hakata-kodzure-lunch', 'nagoya-kodzure-lunch', 'sendai-kodzure-lunch',
  // 実験34
  'sapporo-kosodate', 'shitsunai-asobi-hiroshima', 'shitsunai-asobi-niigata', 'shitsunai-asobi-sapporo',
  'shitsunai-asobi-sendai',
  // 実験36
  'christmas-cake-kodzure-erabikata', 'icho-kodzure-koryaku', 'kahaku-ueno-kodzure-lunch',
  'karayama-kodzure-koryaku', 'kfc-christmas', 'kfc-fukubukuro', 'kfc-kids-menu', 'kfc-kodzure-koryaku',
  'kfc-tsukimi', 'mcdonalds-gracoro', 'mcdonalds-kodzure-koryaku', 'mcdonalds-tsukimi', 'misdo-fukubukuro',
  'misdo-kodzure-koryaku', 'natsuyasumi-hirugohan-mainichi-idea-20', 'nenmatsu-nenshi-chain-eigyou',
  'saika-ramen-kodzure-koryaku', 'sakai-coffee-kodzure-koryaku', 'sanmarc-cafe-kodzure-koryaku',
  'shumatsu-gohan-tsukurioki-nashi', 'tei-allergen-menu-chain-hikaku', 'tsukimi-2026-chain-matome',
  'yamanakaya-kodzure-koryaku', 'yojishoku-reitou-tsukurioki',
  // 実験37
  'atre-nakano-kodzure', 'jiyugaoka-muse-square-kodzure', 'shin-tsunashima-micca-kodzure',
  'tofrom-yaesu-kodzure-guide',
  // 実験38
  'shitsunai-asobi-akita', 'shitsunai-asobi-fukui', 'shitsunai-asobi-fukushima', 'shitsunai-asobi-hachinohe',
  'shitsunai-asobi-hamamatsu', 'shitsunai-asobi-itami', 'shitsunai-asobi-kakogawa', 'shitsunai-asobi-kitakyushu',
  'shitsunai-asobi-koriyama', 'shitsunai-asobi-kumamoto', 'shitsunai-asobi-maebashi', 'shitsunai-asobi-okayama',
  'shitsunai-asobi-saga', 'shitsunai-asobi-sakai', 'shitsunai-asobi-shizuoka', 'shitsunai-asobi-takatsuki',
  'shitsunai-asobi-tokushima', 'shitsunai-asobi-tsukuba', 'shitsunai-asobi-wakayama', 'shitsunai-asobi-yamagata',
  // 実験40
  '100ka-iwai-yarikata', 'half-birthday-jun', 'kodomo-shokumeisai-yarikata', 'okuizome-itsu-yarikata',
  'omiyamairi-ato-lunch-0saidzure', 'shichigosan-fukusou-shashin-kanzen', 'shichigosan-nenrei-junbi',
  'shichigosan-shokujikai-dokode', 'tanjoubi-iwai-1sai',
  // 実験42
  'shitsunai-asobi-chuo-tokyo', 'shitsunai-asobi-edogawa-tokyo', 'shitsunai-asobi-itabashi-tokyo',
  'shitsunai-asobi-kita-tokyo', 'shitsunai-asobi-koto-tokyo', 'shitsunai-asobi-meguro-tokyo',
  'shitsunai-asobi-minato-tokyo', 'shitsunai-asobi-nakano-tokyo', 'shitsunai-asobi-nerima-tokyo',
  'shitsunai-asobi-ota-tokyo', 'shitsunai-asobi-saitama', 'shitsunai-asobi-setagaya-tokyo',
  'shitsunai-asobi-shibuya-tokyo', 'shitsunai-asobi-shinjuku-tokyo', 'shitsunai-asobi-suginami-tokyo',
  // 実験43
  'akakara-kodzure-koryaku', 'bamiyan-kodzure-koryaku', 'bikkuri-donkey-kodzure-koryaku', 'cocos-kids-menu',
  'cocos-kodzure-koryaku', 'doutor-kodzure-koryaku', 'gusto-kids-menu', 'hamasushi-kids-menu',
  'isomaru-suisan-kodzure-koryaku', 'katsuya-kodzure-koryaku', 'kurasushi-kids-menu', 'matsuya-kodzure-koryaku',
  'ohsho-kids-menu', 'rairaitei-kodzure-koryaku', 'tadokoro-shoten-kodzure-koryaku', 'tenkaippin-kodzure-koryaku',
  // 実験44
  'uotami-kodzure-koryaku',
  // 実験45
  'boshi-techou-toha', 'byouji-hoiku-toha', 'famisapo-toha', 'hoiku-mama-toha', 'ichiji-hoiku-toha',
  'ikuji-kyugyou-toha', 'jidou-teate-toha', 'kosodate-shien-center-toha',
  // 実験47
  'shitsunai-asobi-sumida-tokyo',
  // 実験52
  'disney-baby-care-center', 'disney-baby-chair', 'disney-jyunyu-shitsu', 'disney-kids-menu',
  'disney-kosodate-attractions', 'disney-omutsu-gae', 'disney-rinyushoku', 'disney-stroller-rental',
  'shabuyo-kodomo-ryokin', 'shabuyou-kodzure-koryaku',
  // 実験53
  'takanawa-gateway-kodzure-lunch',
  // 実験54
  'camp-akarupa-nasu-kodzure', 'camp-arinomien-sammu-kodzure', 'camp-bub-resort-chosei-kodzure',
  'camp-campandcabins-nasu-kodzure', 'camp-deainomori-kanuma-kodzure', 'camp-doshinomori-kodzure',
  'camp-greenvila-daigo-kodzure', 'camp-hikawa-okutama-kodzure', 'camp-kennys-hanno-kodzure',
  'camp-muji-tsumagoi-kodzure', 'camp-naritayumebokujo-kodzure', 'camp-pica-chichibu-kodzure',
  'camp-pica-fujiyoshida-kodzure', 'camp-rising-field-karuizawa-kodzure', 'camp-riverside-nagatoro-kodzure',
  'camp-shimizukoen-noda-kodzure', 'camp-showanomori-forestvillage-kodzure', 'camp-soleil-no-oka-kodzure',
  'camp-sweetgrass-kodzure', 'camp-thefarm-katori-kodzure', 'camp-togakushi-kodzure',
  'camp-well-nishitanzawa-kodzure', 'camp-wildbeach-kisarazu-kodzure', 'hamasushi-rinyushoku-mochikomi',
  'haneda-rinyushoku-milk', 'haneda-t1-babyroom', 'koishikawa-korakuen-kodzure', 'komazawa-koen-jabujabuike',
  'kushikatsu-tanaka-kodzure-koryaku', 'mizumoto-koen-jabujabuike', 'rikugien-kodzure', 'showa-kinen-koen-kodzure',
  'stay-fuji-safari-kodzure', 'stay-izu-animal-kingdom-kodzure', 'stay-karuizawa-omocha-oukoku-kodzure',
  'stay-mother-farm-kodzure', 'stay-reoma-kodzure', 'stay-yomiuriland-kodzure',
  // 実験55
  'kodzure-yakiniku-stroller-tokyo-20', 'komeda-kodzure-koryaku', 'kushiya-monogatari-kodzure-koryaku',
  'sushiro-kodzure-koryaku', 'tabehoudai-kodomo-ryokin-hikaku', 'uobei-kodzure-koryaku',
  'yamaokaya-kodzure-koryaku',
  // 実験56
  'one-karubi-kodzure-koryaku', 'picnic-takeout-chain-20', 'sukiya-kodzure-koryaku', 'takaosan-kodzure-route',
  'tokyo-fuwafuwa-park-20',
  // 実験57
  'shinjuku-gyoen-kodzure', 'tennoji-zoo-kosodate', 'washoku-sato-kodzure-koryaku',
  // 実験58
  'ichigogari-kodzure-mochimono-fukusou',
  // 実験59
  'bandotaro-kodzure-koryaku', 'broncobilly-kodomo-ryokin', 'burger-king-kids-menu', 'burger-king-kodzure-koryaku',
  'choushimaru-kodzure-koryaku', 'flying-garden-kodzure-koryaku', 'gatten-sushi-kodzure-koryaku',
  'heijoen-kodzure-koryaku', 'hidakaya-kodzure-koryaku', 'jojoen-kodzure-koryaku',
  'jukusei-yakiniku-ichiban-kodzure-koryaku', 'kappa-sushi-kodzure-koryaku', 'nikusho-sakai-kodzure-koryaku',
  'starbucks-kodzure-koryaku', 'steak-miya-kodzure-koryaku', 'sukesan-udon-kodzure-koryaku', 'tenya-kids-menu',
  'tonkatsu-wako-kodzure-koryaku', 'yakiniku-nabeshima-kodzure-koryaku', 'yappari-steak-kodzure-koryaku',
  'yomenya-goemon-kodzure-koryaku',
  // 実験60
  'kodomo-onsen-tamago-itsukara', 'kodomo-ramen-itsukara', 'kodomo-yakiniku-itsukara',
  // 実験62
  'kodomo-grape-itsukara', 'kodomo-nuts-itsukara', 'kodomo-petit-tomato-itsukara',
  // 実験63
  'kawagoe-kodzure-lunch', 'kawasaki-kodzure-lunch', 'odawara-kodzure-lunch', 'ofuna-kodzure-lunch',
  // 定期便コホート（2026年12月以降の新規記事）
  '1sai-han-odekake-tokyo', '3sai-odekake-tokyo', 'aiya-kodzure-koryaku', 'aiya-okuizome-shichigosan',
  'ajino-mingei-okuizome-shichigosan', 'amenohi-stroller-spots-tokyo', 'asagohan-5pun-reshipi-20',
  'baby-chair-ranking', 'babycar-ranking-2026', 'chiba-station-kodzure-lunch', 'hatsuzekku-sugoshikata',
  'hoikuen-sougei-jitan', 'hon-atsugi-kodzure-lunch', 'hotel-chain-soine-hikaku', 'iidabashi-kodzure-lunch',
  'kagakugijutsukan-kodzure-lunch', 'kagonoya-kodzure-koryaku', 'kagonoya-koshitsu',
  'kagonoya-okuizome-shichigosan', 'kisoji-koshitsu', 'kisoji-okuizome-shichigosan',
  'kora-honten-okuizome-shichigosan', 'koshitsu-kodzure-lunch', 'minokichi-okuizome-shichigosan',
  'mizonokuchi-kodzure-lunch', 'mos-burger-kodzure-koryaku', 'mugi-aleergi-meal-kodomo',
  'nadaman-okuizome-shichigosan', 'nagoya-kagakukan-kodzure-lunch', 'nagoya-station-babyroom',
  'nihonbashi-kodzure-lunch', 'ningyocho-imahan-okuizome', 'obentou-jitan-8patterns', 'oji-kodzure-lunch',
  'omiya-station-kodzure-lunch', 'ootoya-morning-kosodate', 'otemachi-kodzure-lunch', 'shin-osaka-station-babyroom',
  'shinagawa-station-babyroom', 'shitanoko-junyu-uenoko-asobi', 'shitsunai-asobi-katsushika-tokyo',
  'shitsunai-asobi-nagoya', 'super-sento-chain-kodomo-ryokin-hikaku', 'tamarokuto-kagakukan-kodzure-lunch',
  'tetsudo-hakubutsukan-kodzure-lunch', 'tokyo-hotel-okuizome-plan-hikaku', 'tokyo-nerima-free-park-muryou',
  'tokyo-station-babyroom', 'ukai-okuizome-shichigosan', 'youchien-nyuuen-junbi-list', 'yumean-koshitsu',
  // 横断台帳の計画中・進行中の実験
  'fujiya-restaurant-kodzure-koryaku', 'jolly-pasta-kodzure-koryaku', 'jujukarubi-kodzure-koryaku',
  'kairikiya-kodzure-koryaku', 'popolamama-kodzure-koryaku', 'sawayaka-kodzure-koryaku',
  'steak-no-don-kodzure-koryaku', 'subway-kodzure-koryaku', 'tullys-coffee-kodzure-koryaku',
  'volks-kodzure-koryaku',
]);
