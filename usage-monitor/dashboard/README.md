# Chappy Devkit 利用・生産性モニター

**[モニタリングページ（HTML）](index.html)**

このページは**ツールが実際に使われた記録と、作業ごとの操作数・処理時間の改善**を表示するためのもの。devkitの開発進捗や未実装リストを並べるページではない。

## iPhone表示への対応（2026-11-22）

**以前のHTMLはiPhoneのファイルプレビューで数字・棒グラフ・利用履歴が空欄になることがあった。** 原因は表示の組み立てをブラウザ側JavaScriptに依存させていたこと。

現在の `usage-monitor/dashboard/index.html` は、全ての数値・API操作回数の棒グラフ・処理時間・履歴を**HTMLの内容としてあらかじめ生成する方式**。スクリプトを実行できないプレビューでも読める。切り替えボタンは使わず、**API操作回数と処理時間を常に両方表示**する。

`usage-monitor/refresh-dashboard.mjs` または `usage-monitor/record-usage.mjs` で記録を更新した場合にも、数値と棒グラフを静的に再生成する。古いHTMLファイルは自動で入れ替わらないので、最新のファイルを開くこと。

## 開き方

`usage-monitor/dashboard/index.html` をHTMLファイルとしてダウンロードし、ブラウザで直接開く。**外部サービス、トラッキングSDK、パスワード入力は不要**。ページはCSS・実測値・比較グラフを1ファイルに含んでいるため、JavaScriptを実行できないプレビューでもオフライン表示できる。

注意：現在 `chappy-devkit` リポジトリは非公開で、GitHub Pagesを公開していない。GitHubの通常のblobリンクは**ソース表示**であり、Webサイトとして描画された公開URLではない。勝手に公開設定を変更しない。

## 記録コスト込みの正味レポート

モニターに**「記録コスト込みの作業効率」**を追加した。調査時間・測定やログ保存の追加時間・関連ファイル品質を両方式で記録できたケースだけ表示する。結果はHTMLに最初から出力され、iPhoneのプレビューでJavaScriptを必要としない。

**現在の正味比較データは0件で、合計短縮時間は「未算定」**。従来の検証3件は計測・記録コストを測っていないため流用しない。詳細は [実測と算定ルール](../../evaluation/docs/EFFICIENCY.md)。更新は `evaluation/data/efficiency-cases.json` に実測を保存した後、`node usage-monitor/refresh-dashboard.mjs` を実行する。

## ページの数字が意味すること

- **File Scout本体の実行記録：** `usage-monitor/data/usage-events.json` で `node_file_scout_executed` として記録された件数。記録がないことは全チャットで使われていない証拠ではない。
- **devkit手順の活用報告：** `connector_guidance_reported` の件数。既存GitHub連携による調査をFile ScoutのNode版の実行と混同しない。
- **生産性の比較グラフ：** `evaluation/data/measurement-pairs.json` の過去の実測。API操作回数と処理時間を両方並べて表示する。比較は同じタスク・コミット・取得対象で記録できたケースのみ。
- **実開発の生産性向上：** 本番作業の総工数削減を実測したデータがないため「未算定」。過去の検証だけで生産性が何%上がったと表示しない。

2026年11月22日時点の記録は**Node版の実行確認0件／GitHub連携を直接観測した利用1件／ガイド利用報告1件／比較検証3件**。この0件は全チャットにおける利用実態の断定ではない。

## 実運用での記録反映

[2026年11月22日の地図JSON公開経路の読み取り調査](../docs/usage-observation-2026-11-22.md)で、コミットSHA固定のGitHub連携を実際に使い、**API読み取り6回・ファイル4件・エラー0件**を直接確認できた。利用ログを `connector_workflow_observed` として記録し、HTMLにも反映済み。

この1件の調査時間は全体として計測していないため `elapsed_ms` は省略し、**生産性向上率には加えない**。記録とHTML更新には追加のGitHub操作が必要であり、実運用時の計測コストとして無視しない。

## 利用実績の分類（実行と報告は別）

- `node_file_scout_executed`：Node版File Scoutそのものの起動を直接確認できた場合に限る
- `connector_workflow_observed`：チャッピーが既存GitHub連携を実際に使い、devkitに記載した手順でファイル調査をしたと直接確認できた場合に限る
- `connector_guidance_reported`：別チャット等からの利用報告。GitHub連携の実使用をこのチャットで直接観測した回数とは混ぜない

追加した記録には、確認できた場合だけ `api_requests`、`elapsed_ms`、`files_read`、`commit_sha` を保存する。未計測の数値を0で埋めない。時刻・ソース本文・トークン・会話内容は保存しない。

**既存1件はユーザーの利用報告であり、直接観測されたFile Scout本体実行ではない。** 記録のないチャットを「ツール不使用」と決めつけない。

## 記録を追加・ページを更新する

**ローカルで最も簡単な方法：** devkitルートから次のコマンドを使う。関連する `file-scout/validation/*.md`・`usage-monitor/docs/*.md` など の検証記録を**先に用意する**（実測のあるものだけ）。以下は入力形式の例であり、未実施の利用を記録するものではない。実際に記録するときは、指定する根拠ファイルを先に作成し、存在するパスを指定する。

```bash
node usage-monitor/record-usage.mjs \
  --date 2026-11-22 \
  --kind connector_workflow_observed \
  --verification direct_tool_observation \
  --task "実際に調査した内容の短い名前" \
  --evidence usage-monitor/docs/recorded-example.md \
  --event-id observation-20261122-001 \
  --api-requests 4 \
  --files-read 2
```

これで、同一イベントの重複登録を防ぎながら **`usage-monitor/data/usage-events.json` と `usage-monitor/dashboard/index.html` を一度に更新**する。同じIDで数値だけを変える操作は拒否する。API回数・時間・ファイル数などは直接測れた場合だけ指定し、計測していなければ省略する。

このコマンドは**Nodeを動かせるローカル環境専用**。ChatGPTのGitHub連携だけの環境で、このNodeコードが自動起動するわけではない。チャッピーがGitHub連携で実際の利用を確認できた場合も、ログの書き込みは **devkit側だけ** に行い、モニターへ反映する。その更新にはGitHubの書き込み操作が必要であり、完全自動・無料のリアルタイム監視ではない。

既存の実測比較は [計測ルール](../../evaluation/docs/MEASUREMENT.md) に従う。誤解を避けるため、File Scoutの利用回数とGitHub API要求数は別指標として扱う。



ログは**利用事実が確認できる場合だけ**追加する。根拠資料は `file-scout/validation/`・`usage-monitor/docs/` など各ツール配下に保存し、各イベントの根拠ファイルを確認する。関連する根拠文書の `file-scout/validation/*.md`・`usage-monitor/docs/*.md` など パスを明記し、Node版の実行を確認できた場合にだけ `node_file_scout_executed` を使用する。

実測比較は [計測ルール](../../evaluation/docs/MEASUREMENT.md) に従い `evaluation/data/measurement-pairs.json` に追記。記録はソース本文・個人情報・秘密を含まない最小限の件数・時間に限る。

比較データだけを書き換えた場合など、利用イベントを追加せずに再生成したいときは次を使う：

```bash
node usage-monitor/refresh-dashboard.mjs
node --test usage-monitor/tests/refresh-dashboard.test.mjs
```

この単独の再生成コマンドで更新するのは `usage-monitor/dashboard/index.html` だけ。**ブラウザ表示だけではGitHubの記録やページは更新されない**。GitHubへ更新を反映するには通常のコミットが必要。

## データ収集の制約

現在はChatGPTの全チャットの使用履歴を自動取得できないため**リアルタイム監視・自動更新ではない**。今後、新しい利用証拠を得たときに記録を更新する方式。ページにアクセスしてもGitHubへのAPIアクセスは発生せず、ソースコードは収集されない。Komorebi本体に計測コード・外部連携・依存関係は追加しない。
