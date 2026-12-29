import type { PagesContent } from './pages'

export const pagesJa: PagesContent = {
  privacy: {
    title: 'プライバシーポリシー',
    date: '施行日 2026年12月29日',
    lead: 'Line Boil Studioには会員登録もログインもなく、名前やメールアドレスなどの個人情報を収集しません。',
    sections: [
      {
        title: '絵と作ったファイル',
        body: [['追加した絵と作ったファイルは、お使いのブラウザの中だけで処理します。サーバーに送ったり保存したりすることはありません。']],
      },
      {
        title: 'ブラウザに保存する情報',
        body: [
          ['最後に使った設定とマイプリセットは、ブラウザのローカルストレージに保存します。インターネットにつながっていなくてもサイトが開けるように、サイトのファイルもブラウザに保存します。'],
          ['どちらもお使いの端末にだけ残り、ブラウザの設定でこのサイトのデータを消すと削除されます。Cookieは使いません。'],
        ],
      },
    ],
    statsTitle: 'アクセス統計',
    statsOn: [
      ['アクセス統計はGoatCounterで集計します。集計する項目は、訪問したページ、どこから来たか、ブラウザとOSの種類、言語、画面の幅、IPアドレスから推定した国、使った機能の名前です。'],
      ['GoatCounterはCookieを使わず、IPアドレスを保存しません。絵とファイル名は送りません。詳しくは', ['GoatCounterのプライバシーポリシー', 'goatcounterPrivacy'], 'をご覧ください。'],
    ],
    statsOff: [['アクセス統計は収集していません。']],
    more: [
      {
        title: 'ホスティング',
        body: [['このサイトはGitHub Pagesで公開しています。GitHubはセキュリティのために訪問者のIPアドレスを記録し、その記録は', ['GitHubのプライバシーに関する声明', 'githubPrivacy'], 'に従って管理されます。']],
      },
      {
        title: 'お問い合わせ',
        body: [['個人情報に関するお問い合わせは、', ['GitHubリポジトリのIssue', 'issues'], 'に書き込んでください。']],
      },
      {
        title: 'ポリシーの変更',
        body: [['このポリシーを変更するときは、施行日とともにこのページに掲載します。']],
      },
    ],
  },
  licenses: {
    title: 'ライセンス',
    sections: [
      {
        title: 'サイトのコード',
        body: [['Line Boil StudioのソースコードはMITライセンスで、', ['GitHub', 'github'], 'で公開しています。']],
      },
      {
        title: '追加した絵と作ったファイル',
        body: [['このサイトは絵を受け取らないため、追加した絵や作ったファイルについて権利を持ちません。権利は元の絵の権利者にそのまま残ります。']],
      },
    ],
    softwareTitle: '同梱しているオープンソース',
    softwareHead: ['名前', 'バージョン', 'ライセンス'],
    softwareNote: ['ライセンスの全文は', ['licenses.txt', 'licensesTxt'], 'にあります。'],
    fontsTitle: 'フォント',
    fonts: ['画面のフォントLine Boil SansとLine Boil Sans JPは、IBM Plex Sans KRとIBM Plex Sans JPから画面で使う文字だけを取り出したもので、SIL Open Font License 1.1に従います。'],
  },
  sitemap: {
    title: 'サイトマップ',
    groups: [
      {
        title: '作る',
        links: [
          ['Line Boil Studioのホーム', 'home'],
          ['詳しい使い方とショートカット', 'guide'],
          ['よくある質問', 'faq'],
        ],
      },
      {
        title: 'サイト情報',
        links: [
          ['プライバシーポリシー', 'privacy'],
          ['ライセンス', 'licenses'],
          ['ライセンス全文 (licenses.txt)', 'licensesTxt'],
        ],
      },
      {
        title: '関連リンク',
        links: [['GitHubリポジトリ', 'github']],
      },
    ],
  },
  notFound: {
    title: 'ページが見つかりません',
    body: 'アドレスが変わったか、存在しないページです。',
    home: 'Line Boil Studioのホームへ',
  },
}
