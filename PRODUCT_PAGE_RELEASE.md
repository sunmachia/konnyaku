# 商品ページ共有メモ

## 公開ページ

Renderの公開サイトURLの末尾に `/product/` を付けたページです。

```text
https://<Renderの公開URL>/product/
```

Renderの再デプロイ完了後、このURLを班のメンバーに共有してください。

## 樹徳高校サイト掲載用の複製

学校サイトのヘッダー・フッターを組み込んだ確認用の複製を `/product-jutoku/` に用意しています。

```text
https://<Renderの公開URL>/product-jutoku/
```

- 商品ページ本体（`/product/`）は変更していません
- 左サイドバー（濃紺）、明照学園の共通ナビ、紫色の学校フッター、黒い下部ロゴ帯を再現
- 画面幅が狭いときは、学校ロゴとハンバーガーメニューを備えた上部ヘッダーに切り替わります
- 学校ヘッダー・フッターのスタイルは `jutoku-` 接頭辞でスコープ化し、商品ページの水色基調のデザインと分離しています
- 学校内の各リンクは、実際の樹徳高校サイトのURLを指しています
- 学校ロゴ・ナビ画像・フッター背景は、2026年9月時点の公開サイトをWayback Machineから参照して取得しています。公開時は学校の公式素材・最新メニューに差し替えてください

学校サイトへ移すときは、`product-jutoku/index.html`、`assets/brand.css`、`assets/brand.js`、`assets/product.css`、`assets/product.js`、`assets/jutoku-chrome.css`、`assets/jutoku-chrome.js`、`assets/jutoku/`、商品・苺の画像を一緒に配置してください。

## ページ内容

- こんにゃく粉入りいちごクレープの紹介
- 提供されたクレープと苺のイラスト
- ヤツドキクレープの紹介、住所・営業時間・電話番号
- 苺クレープなど、店頭メニューの案内
- Instagram、Googleマップ、埋め込み地図へのリンク
- アンケートへの導線
- デスクトップでのページ単位スクロール（画面が小さい場合と「視差効果を減らす」設定では通常スクロール）

店舗情報は桐生市公式ページを参照しています。営業時間・定休日は変更されることがあるため、来店前に最新情報をご確認ください。掲載イラストは商品イメージであり、実際の商品写真ではありません。

## 公開範囲について

このサイトとGitHubリポジトリは公開設定です。ページURLを班内で共有できますが、URLを知る人だけに限定したアクセス制御はありません。また、Renderの公開ディレクトリはリポジトリルートのため、公開サイトには商品ページ以外の既存ページも含まれます。

## 更新ファイル

- `product/index.html` — 商品ページ
- `product-jutoku/index.html` — 学校ヘッダー・フッター付きの商品ページ複製
- `assets/product.css` — 商品ページ専用のスタイル
- `assets/product.js` — ヘッダー演出とセクション連動ナビ
- `assets/brand.css`、`assets/brand.js` — 共通スタイルと表示演出
- `assets/jutoku-chrome.css`、`assets/jutoku-chrome.js` — 学校ヘッダー・フッターとモバイルメニュー
- `assets/jutoku/` — 学校ロゴ、ナビゲーション画像、フッター背景
- `assets/project-emblem.png` — サイトロゴ・アイコン
- `assets/product-crepe.webp`、`assets/product-crepe.png` — クレープのイラスト（WebP＋フォールバック）
- `assets/strawberry-illustration.webp`、`assets/strawberry-illustration.png` — 苺のイラスト（WebP＋フォールバック）
