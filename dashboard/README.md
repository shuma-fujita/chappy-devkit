# Chappy Devkit 利用・生産性モニター

**[モニタリングページ（HTML）](index.html)**

このページは**ツールが実際に使われた記録と、作業ごとの操作数・処理時間の改善**を表示するためのもの。devkitの開発進捗や未実装リストを並べるページではない。

## 開き方

`dashboard/index.html` をHTMLファイルとしてダウンロードし、ブラウザで直接開く。**外部サービス、トラッキングSDK、パスワード入力は不要**。ページはCSS・JavaScript・実測値を1ファイルに含んでいるためオフラインでも表示できる。

注意：現在 `chappy-devkit` リポジトリは非公開で、GitHub Pagesを公開していない。GitHubの通常のblobリンクは**ソース表示**であり、Webサイトとして描画された公開URLではない。勝手に公開設定を変更しない。

## ページの数字が意味すること

- **File Scout本体の実行記録：** `data/usage-events.json` で `node_file_scout_executed` として記録された件数。記録がないことは全チャットで使われていない証拠ではない。
- **devkit手順の活用報告：** `connector_guidance_reported` の件数。既存GitHub連携による調査をFile ScoutのNode版の実行と混同しない。
- **生産性の比較グラフ：** `data/measurement-pairs.json` の過去の実測。API操作回数と処理時間を切り替えられる。比較は同じタスク・コミット・取得対象で記録できたケースのみ。
- **実開発の生産性向上：** 本番作業の総工数削減を実測したデータがないため「未算定」。過去の検証だけで生産性が何%上がったと表示しない。

現時点の初期値は**Node版の実行確認0件（記録ベース）／ガイド利用報告1件／比較検証3件**。この0件は全チャットにおける利用実態の断定ではない。

## 記録を追加・ページを更新する

過去のGitHub操作の実測を後から捏造せず、**利用事実が確認できる場合だけ** `data/usage-events.json` にイベントを追加する。必須フィールド：`date`、`kind`、`task`、`evidence`、`verification`。関連する検証メモの `docs/*.md` のパスを示す。Node版の実行を確認できたときだけ `node_file_scout_executed` を使う。

実測比較は [計測ルール](../docs/MEASUREMENT.md) に従い `data/measurement-pairs.json` に追記。記録はソース本文・個人情報・秘密を含まない最小限の件数・時間に限る。

ローカルのNode.js環境で、次のコマンドをdevkitのルートから実行すれば、記録済みデータをページ内へ埋め込んで更新できる：

```bash
node tools/refresh-dashboard.mjs
node --test tests/refresh-dashboard.test.mjs
```

更新するのは `dashboard/index.html` だけ。**ブラウザ表示だけではGitHubの記録やページは更新されない**。GitHubへ更新を反映するには通常のコミットが必要。

## データ収集の制約

現在はChatGPTの全チャットの使用履歴を自動取得できないため**リアルタイム監視・自動更新ではない**。今後、新しい利用証拠を得たときに記録を更新する方式。ページにアクセスしてもGitHubへのAPIアクセスは発生せず、ソースコードは収集されない。Komorebi本体に計測コード・外部連携・依存関係は追加しない。
