# あみだくじ・お題の一覧（web-roulette）

完全ローカルで動く、あみだくじとお題の一覧の Web ページです。HTML / CSS / JavaScript の静的サイトで、API は使いません。

ルーレットの画面（`/web-roulette/`）とサイコロ・コイントス（`/web-roulette/dice/`）、ルーレットの使い方（`guide.html`）は 2026-12-22 に畳みました（yorozu-plans Q-2225・Q-2232、オーナー可）。転送は `youheioonuki.github.io` の `_redirects`。`/web-roulette/` は残る頁への入口です。抽選の `pick.js` は 5000兆円欲しい館の `/hade/roulette/` が同じ URL で読むので残しています。

## 頁

- **入口** `/web-roulette/`: あみだくじ・お題の一覧へのリンク
- **あみだくじ** `/web-roulette/amida/`（yorozu-plans の企画書 31、K97）: 名前（空なら人数）と結果（当たり 1〜3 本・順番・自分で書く）から作る。名前を押すと線をたどるアニメーション、全員の結果、A4 縦の印刷（名前と結果を入れる／結果を折って隠す／線だけ）、共有リンク（`#s=`、名前・結果・くじ番号）。2〜20 人
  - **偏らない作り方**: 先に「だれがどの列に着くか」の並びを n! 通りが同じ確率になるように決め（Fisher–Yates）、その並びを隣どうしの入れ替え（横線）に分けて描く。打ち消し合う 2 本の飾りの横線を足して混ぜる。結果を下のどの列に置くかもくじ。横線をでたらめに引く作り方は、縦 5 本・横 10 本で左はし→左はしが 33.6%（公平なら 20%）に偏る（`amida.js` の `naiveEndProbs` で計算。使い方ページ `amida/guide.html` に書いた数字）
  - 保存キー `web-roulette_amida`。ファイルへの書き出しは `data.amida` に入る
- **お題の一覧** `/web-roulette/odai/`（K98）: 山手線ゲーム（小学生／中学生〜）、子ども向けの王様ゲームの命令、やさしい罰ゲーム、川柳・俳句、お絵かき、トークテーマ、サイコロ・コイン・じゃんけん。中身は `odai.js` の 1 か所で、ページの一覧は `node tools/build-odai.cjs` で作り直す（テストが一致を確かめる）。恋愛・体にふれる・診断・占いは載せない（テストで禁止語を確かめる）
- 印刷のクレジットの着地ページ `print/`（noindex、sitemap に載せない）
- 見た目: 入口・お題・印刷の着地は `style.css`（yorozu-common v2 の皮）、あみだくじ（`amida/`）は `kit.css` と `screen.js`。暗い表示は端末の設定に自動で合わせる
- テスト: `node --test tests/*.test.js`（`.github/workflows/test.yml` で push のたびに実行）

## ファイル構成

```
web-roulette/
├── index.html            # 入口（残る頁へのリンク）
├── style.css             # 入口・お題・印刷の着地の CSS（yorozu-common v2 の皮 + このサイトの規則）
├── pick.js               # 抽選（候補の読み取り・種つき乱数・重みつき抽選）。5000兆円欲しい館の /hade/roulette/ が同じ URL で読む
├── backup.js             # 保存内容のファイルへの書き出し・読み込み（純粋関数。あみだくじが使う）
├── amida.js              # あみだくじのロジック（純粋関数）
├── amida/                # あみだくじのページ（index.html・amida-ui.js・guide.html）
├── odai.js               # お題の一覧（tools/build-odai.cjs が odai/ の一覧を作る元）
├── odai/index.html       # お題の一覧ページ（一覧は tools/build-odai.cjs が作る）
├── print/index.html      # 印刷物のクレジットの着地ページ（noindex）
├── kit.css / screen.js   # あみだくじ（amida/）だけが読む CSS・固定バーなどの部品
├── used.js / reset-storage.js  # 共通の写し（使われた回数・保存した内容を消す）
├── tools/build-odai.cjs  # odai.js から odai/index.html の一覧を作る
├── tests/*.test.js       # node --test tests/*.test.js
├── about.html            # yorozu-craft 共通の運営者情報（../about.html）へ移動する案内ページ
├── privacy-policy.html   # yorozu-craft 共通のプライバシーポリシー（../privacy-policy.html）へ移動する案内ページ
├── favicon.svg / og-image.png
├── sitemap.xml
└── README.md
```

## ローカルでの動作確認

```bash
python -m http.server 8000
```

## 公開 URL と構成

公開 URL: **https://yorozu-craft.com/web-roulette/**

独自ドメイン `yorozu-craft.com` は、ユーザーサイト用リポジトリ `youheioonuki.github.io` に設定しています。
GitHub Pages の仕組みにより、Pages を有効にしたリポジトリは自動で `yorozu-craft.com/<リポジトリ名>/` で配信されます。
このリポジトリ自体には独自ドメインの設定（CNAME）は不要です。

- `robots.txt` は検索エンジンがドメイン直下のものしか読まないため、`youheioonuki.github.io` リポジトリ側で管理し、このツールの `sitemap.xml` をそこに登録しています。
- フッターの「yorozu-craft トップ」は相対パス `../` なので、ドメインが変わっても動きます。

### このリポジトリの Pages 設定
1. **Settings** → **Pages** を開く
2. **Source** を `Deploy from a branch`、**Branch** を `main` / `/ (root)` にして **Save**

## 広告について

広告は、全ページの `<head>` に入れた AdSense タグ（`google-adsense-account` のメタタグと `adsbygoogle.js`）による**自動広告**で表示されます。Google が自動で位置を決めるので、空の広告枠は置いていません。

## AdSense 審査対策チェックリスト

- [x] プライバシーポリシー・運営者情報・免責事項（yorozu-craft 共通ページ `../privacy-policy.html` / `../about.html`）
- [ ] お問い合わせ窓口（現在は未設置。審査で求められたら追加）
- [x] 全ページ共通のナビゲーション
- [x] 十分なテキストコンテンツ（あみだくじの使い方 + FAQ）
- [x] sitemap.xml（robots.txt はドメイン直下で管理）
- [x] 独自ドメイン（yorozu-craft.com）

## SEO対策チェックリスト

- [x] title / meta description（キーワード最適化済み）
- [x] Open Graph / Twitter Card メタタグ（共有用画像 og-image.png）
- [x] JSON-LD構造化データ（WebApplication + FAQPage）
- [x] canonical URL
- [x] セマンティックHTML（nav, main, section, article, header, footer）
- [x] ARIA属性（aria-label, aria-live, role）
- [x] sitemap.xml（robots.txt はドメイン直下で管理）
- [x] レスポンシブデザイン

## ライセンス

MIT License
