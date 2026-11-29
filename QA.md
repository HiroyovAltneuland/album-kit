# 制作ツールのUI確認

[creator-ui-reviewスキル](skills/creator-ui-review/SKILL.md)に、主要操作の優先順位、PC・スマホ縦横、長文・大量データ、演出の開始・中断、データ保護の確認手順をまとめています。フォルダごとCodexのスキルディレクトリへコピーして利用できます。

## 確認用作品を作る

リポジトリのルートから実行します。実作品は読み込まず、MITのオリジナルサンプル素材から別フォルダを作ります。既存フォルダを上書きしません。

```sh
node make-fixture.cjs ../album-kit-qa normal
node make-fixture.cjs ../album-kit-qa-long long-content
node make-fixture.cjs ../album-kit-qa-pages many-pages
node make-fixture.cjs ../album-kit-qa-effects visuals
node make-fixture.cjs ../album-kit-qa-all all
```

| プリセット | 確認対象 |
|---|---|
| normal | 基本の2章・6ページ |
| long-content | 長短混在の見出し、長文、改行、絵文字・結合文字 |
| many-pages | 多数のページ、編集欄の末尾までのスクロール |
| visuals | 背景色、画像継続、フェード、黒を挟む演出 |
| all | 7章・840ページで上記を組み合わせる |

生成作品の `album-kit/open-studio.bat`（Macは `.command`）を開き、画像端、折り返し、本文枠、最後のページへの到達を確認します。画面サイズの例は1440×900、390×844、844×390です。変更に対応するケースを選びます。

```sh
npm test
node verify-demo.cjs
```

動画用ライブラリを導入した環境で `ALBUM_TRAILER_SMOKE=1` を環境変数に指定し、`node verify-trailer.cjs` を実行すると5秒のMP4生成まで検証します。通常のテストにはPythonや動画用ライブラリは不要です。
