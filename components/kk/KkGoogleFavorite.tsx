import styles from './KkGoogleFavorite.module.css';

/**
 * Google 検索の「お気に入り」に登録する入口。公式の deeplink への通常のリンク（JavaScript なし）。
 * https://developers.google.com/search/docs/appearance/favorites
 * サイト内の保存（ハートの「お気に入り」）とは別物なので、文言に必ず「Google 検索の」を入れる。
 * クリックは GA4 の拡張計測（離脱クリック）で数える。
 */
const HREF = 'https://www.google.com/preferences/favorites?q=kyounoko.jp';

export function KkGoogleFavorite({ className }: { className?: string }) {
  return (
    <p className={className ? `${styles.box} ${className}` : styles.box}>
      <a className={styles.link} href={HREF} target="_blank" rel="noopener">
        Google 検索のお気に入りに「きょうのこ」を追加
      </a>
      <span className={styles.note}>
        追加すると、Google のトップニュースや AI による概要・AI モードで、きょうのこ の記事へのリンクが表示されやすくなります。
      </span>
    </p>
  );
}
