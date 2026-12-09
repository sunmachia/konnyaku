# こんにゃくで、群馬をおいしく。 | 樹徳高等学校 2SS1班

群馬の名産こんにゃくを使って農家の方を間接的に支援し、群馬を盛り上げる探究プロジェクトのサイトです。

- 公開サイト: Render Static Site
- 技術: HTML + CSS + バニラJavaScript
- ビルド不要の静的サイト
- 商品: もちもちいちごクレープ。販売店はヤツドキクレープ。2026年12月13日(日)〜2027年1月31日(日)、700円（通常750円）で販売予定

## 開発

```bash
python3 -m http.server 8000 --directory .
# http://localhost:8000
```

## デプロイ（Render）

- Build Command: （空欄）
- Publish Directory: `.`

## 構成

- `index.html` — プロジェクト紹介サイト
- `product/index.html` — 商品ページ（将来の移設を想定した独立ページ）
- `product-jutoku/index.html` — 樹徳高校サイトのヘッダー・フッターを組み込んだ商品ページの複製
- `survey/index.html` — クレープの感想アンケート（回答・確認・送信完了）
- `survey/config.js` — アンケートの送信先（GASのURL）と自動更新間隔
- `survey/questions.js` — 回答画面と管理画面で共有する設問定義
- `survey/survey.js` — 回答画面の描画・入力チェック・確認・GASへの送信
- `survey/admin/index.html` — 管理者向けの回答レポート（ログイン・グラフ・自由記述・CSV）
- `survey/admin/admin.js` — 管理画面の認証、集計データ取得、グラフ描画、期間フィルター、自動更新
- `gas/Code.gs` — 回答保存＋管理集計API（Google Apps Script）
- `gas/README.md` — GASのデプロイ・パスワード設定・運用の手順
- `assets/brand.css` — 共通デザイン（シンプルで見やすいポップなブランド表現）
- `assets/brand.js` — 控えめなスクロール表示アニメーション
- `assets/product.css` — 商品ページ専用のレイアウト・装飾
- `assets/product.js` — 商品ページのヘッダー演出とナビゲーション
- `assets/survey.css` — アンケート回答画面専用の水色・水彩デザイン
- `assets/survey-admin.css` — 管理画面専用のデザイン
- `assets/jutoku-chrome.css` — 樹徳高校サイトのヘッダー・フッター専用スタイル（`jutoku-` 接頭辞でスコープ化）
- `assets/jutoku-chrome.js` — 学校ヘッダーのモバイルメニュー
- `assets/jutoku/` — 学校ロゴ、ナビゲーション画像、フッター背景（2026年9月時点の公開サイトから取得）
- `assets/product-crepe.webp` — 旧商品イメージ（アンケートページで使用。WebP、PNGフォールバックあり）
- `assets/strawberry-illustration.webp` — 苺のイラスト（WebP、PNGフォールバックあり）
- `assets/crepe-illustration.svg` — プロジェクト紹介ページのクレープイラスト
- `assets/photos/` — 商品・仕込み・店舗の写真（WebP＋JPEGフォールバック、撮影時の向きを補正済み）
- `assets/videos/route-1.mp4` — 樹徳高校から店舗方面への道案内動画（前半、960×540に圧縮・音声なし）
- `assets/videos/route-1-poster.jpg` — 道案内動画のポスター画像
- `share/konnyaku-site/` — 先生に共有するための静的サイト一式（`share/build.sh` で生成。商品ページ単体版とアンケートは含めない。容量が大きいためGit管理外）
- `404.html` — ページが見つからないときの案内
- `robots.txt` — 検索エンジン向け設定（管理画面は除外）

## アンケートの仕組み

```text
QRコード → /survey/ で回答
        → 確認画面
        → GASへ送信（隠しiframe）
        → Googleスプレッドシートに保存
        → /survey/admin/ で集計を確認
```

- 回答は全8問（うち性別は任意）＋任意の自由記述。所要時間は約2分で、氏名や連絡先は入力しません。
- 店舗・商品ごとのリンク分岐はせず、回答用URLは `/survey/` の1つだけです。
- 回答はGAS（Google Apps Script）経由でGoogleスプレッドシートに保存します。
- 管理画面 `/survey/admin/` はパスワードで保護されています。集計結果は一般公開しません。
- 管理画面では、期間フィルター（すべて・今日・7日・30日）、味の平均、また食べたい割合、設問別グラフ、日別推移、自由記述の検索、CSVダウンロードを利用できます。30秒ごとの自動更新にも対応しています。
- GASのURLは `survey/config.js` の `gasEndpoint` で管理します。未設定の場合は回答画面にプレビュー表示の案内が出て、管理画面はサンプルデータで表示を確認できます。

### 初回設定

1. `gas/README.md` の手順に沿って、スプレッドシートとGASを準備する
2. GASのエディタで `setup` と `setAdminPassword('パスワード')` を実行する
3. ウェブアプリをデプロイし、URLを `survey/config.js` の `gasEndpoint` に貼り付ける
4. `/survey/` からテスト回答を送信し、スプレッドシートと `/survey/admin/` で確認する

### 設問を変更するとき

`survey/questions.js` と `gas/Code.gs` の `QUESTIONS` は同じID・選択肢にしてください。片方だけ変更すると、保存や集計が正しく行えません。スプレッドシートの見出しも変わるため、既存の回答がある場合は新しいシートで運用するか、データを退避してから切り替えてください。

## 更新するとき

- **活動記録**: `index.html` の「活動記録」セクションを更新する
- **フェーズ**: 商品ページとプロジェクト紹介ページの表記を揃えて更新する
- **商品情報**: `product/index.html` と `product-jutoku/index.html` の両方に、商品名・販売期間・価格・トッピングを反映する。商品名は「もちもちいちごクレープ」で確定
- **共有用ファイル**: 更新後は `SURVEY_URL=https://konnyaku-ss.onrender.com/survey/ ./share/build.sh` で `share/konnyaku-site/` とzipを作り直す
- **アンケート**: 設問は `survey/questions.js` と `gas/Code.gs` の両方を更新する。GASは変更後に新しいバージョンで再デプロイする
- **SNS**: アカウントが決まったら「今後の予定」にリンクを追加する
- **OGP**: 公開URLが決まったら `og:url` と `og:image` を追加する（現在は画像なし）

## メモ

- 商品ページの商品写真・仕込み写真・店舗写真は、提供された写真をトリミングし、WebP＋JPEGで書き出しています。元データは容量が大きいため `source-media/`（Git管理外）に置いています。
- 道案内動画は `IMG_0256.MOV` の前半部分を960×540に圧縮し、音声を外したものです。`IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再撮影・再共有されたら `assets/videos/route-2.mp4` として追加し、`product/index.html` と `product-jutoku/index.html` のダイアログに2本目を追加してください。
- 商品ページを学校サーバーへ移すときは、`share/konnyaku-site/` をそのまま使えます。個別に移す場合は `assets/brand.css`、`assets/product.css`、`assets/product.js`、`assets/photos/`、`assets/videos/`、`assets/jutoku-chrome.css`、`assets/jutoku-chrome.js`、`assets/jutoku/` を一緒に配置してください。
- `product-jutoku/` は学校サイト掲載用の複製です。商品ページ本体（`product/index.html`）と同じ内容を保つように更新してください。
- 学校ヘッダー・フッターは、2026年9月時点の樹徳高校サイト（Wayback Machine のアーカイブ）を参照して再現しています。公開時は学校の公式ロゴ・画像・最新のメニュー構成に差し替えてください。学校内の各リンクは実際の学校サイトURLを指しています。
- スクロール演出はOSの「視差効果を減らす」設定が有効な場合、自動的に停止します。
- 商品ページは、デスクトップの十分な高さがある画面で1セクションずつ止まるスクロールになります。学校ヘッダーを追加した `product-jutoku/` でも、商品・店舗・アンケートの各セクションで止まります。小さい画面や「視差効果を減らす」設定では通常のスクロールになります。
- アンケートの回答には、個人が特定される情報を書かないよう画面上で注意を促しています。自由記述を外部へ共有するときは、内容を確認してください。
