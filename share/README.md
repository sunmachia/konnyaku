# 先生に共有するファイル

`konnyaku-site/` は、学校の静的サーバーへそのまま置けるサイト一式です。このフォルダをzipにしてお渡しすれば、先生側でアップロードするだけで商品ページが表示できます。

## 共有するもの

- `konnyaku-site/` — アップロードするサイト一式
- `konnyaku-site.zip` — 上記をzipにしたもの（必要な場合）
- `konnyaku-site/README.txt` — 先生向けの簡単な説明（`README-for-teacher.txt` のコピー）
- `README-for-teacher.txt` — 上記の元ファイル

## アップロード後のURL

```text
https://<学校サイトのURL>/product-jutoku/
```

商品ページ単体は `/product/` です。`product-jutoku/` は学校サイトのヘッダー・フッター付き、`product/` は商品ページ単体です。

## 作り直すとき

リポジトリのルートで以下を実行すると、共有用フォルダを最新の内容に更新できます。

```bash
rsync -a --delete \
  index.html 404.html robots.txt product product-jutoku survey assets \
  share/konnyaku-site/
cp share/README-for-teacher.txt share/konnyaku-site/README.txt
```

`README.txt` は先生向けの説明書です。`rsync --delete` で消えるため、コピーし直してください。

zipを作り直す場合：

```bash
cd share
rm -f konnyaku-site.zip
zip -r konnyaku-site.zip konnyaku-site
```

## 含めていないもの

- `source-media/` — 撮影した元のJPEG・MOV（容量が大きいためGit管理外）
- `gas/` — アンケートのGoogle Apps Script（サーバー側の設定用）
- `README.md`、`PROJECT_PLAN.md`、`PRODUCT_PAGE_RELEASE.md` — 班内向けの資料

## 注意

- `source-media/videos/IMG_0257.MOV` はファイル末尾の `moov` が欠けており、現状では再生できません。再共有されたら `assets/videos/route-2.mp4` として追加してください。
- アンケートの送信先は `survey/config.js` の `gasEndpoint` で設定します。空欄のまま学校サイトへ置くと、アンケートはプレビュー表示になります。
- 学校サイトのヘッダー・フッターは2026年9月時点のデザインを再現したものです。公開時は学校の公式素材・最新メニューに差し替えてください。
