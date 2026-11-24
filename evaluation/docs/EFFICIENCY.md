# 作業効率レポート：計測・記録コストを含めた比較（v1）

## 目的

**調査が速くなるだけでなく、その調査を測定・記録・モニターに反映する手間を含めて、本当に時間を節約できているか**を確認する。

これまでの `evaluation/data/measurement-pairs.json` の実測3件はAPI操作数と処理時間の単発比較。**計測・ログ保存の負担が未測定なので、正味の生産性向上率には転用しない。**

新しい `evaluation/data/efficiency-cases.json` には、**同一範囲・同一コミットで品質を確認できた比較**だけ記録する。2026-11-22現在、計測・記録コストを両方式で記録済みの比較は**0件**。したがってモニターの「正味の短縮」は**未算定**で正しい。

## 実測の手順

1. 比較する実作業について、必要な関連ファイル／回答品質、対象コミット、作業範囲を先に決める。
2. 従来方式・改善方式を**同じ範囲**で実施。各方式で、調査開始から結果が確定するまでの**実際の壁時計時間**（調査・判断・再確認を含む）を `work_elapsed_ms` に記録する。GitHub API応答時間だけを足した値を、作業全体の時間と偽らない。
3. **各方式**で、計測準備、根拠メモ作成、ログ追記、HTMLの再生成、GitHubへの保存など、測定・記録のために発生した**追加時間**を `overhead_elapsed_ms` に計上する。比較のために余計な作業を行ったなら、その負荷も含める。
4. 同様に調査のAPI要求数を `work_api_requests`、計測・記録のための追加API要求数を `overhead_api_requests` に分離する。失敗した試行や書き込み操作も、実際に数えた範囲に含める。**0は実測で0だった場合だけ**使用する。
5. `relevant_found` / `relevant_total` / `errors` により品質を確認する。関連ファイル取得漏れやエラーが増えた比較は「時間短縮の成果」としない。
6. 根拠になる計測範囲・時計の始点と終点・操作計上ルールを `file-scout/validation/*.md`・`usage-monitor/docs/*.md` など に記録する。*秘密情報・ソース本文・個人情報は残さない。*

**比較式（両方式に適用）：**

```text
正味の所要時間 = 調査の実測時間 + 計測・記録の追加実測時間
正味のAPI操作数 = 調査のAPI操作数 + 計測・記録の追加API操作数
正味の短縮時間 = 従来方式の正味時間 − 改善方式の正味時間
```

両方式の追加コストを測っていない場合は、**正味改善率を未算定**とする。候補方式の実測だけで従来方式を推定しない。

## 記録形式

`evaluation/data/efficiency-cases.json` は `schema_version:1` と `cases` を持つ。各ケースには以下の値を指定する。

| 項目 | 説明 |
| --- | --- |
| `task_id` | 英数字・ハイフン等の一意な識別子 |
| `task_kind` | `known_files` / `discovery` / `other` |
| `runner` | `connector_procedure` / `node_file_scout`。Node版は本体起動を確認した場合のみ |
| `source` | 根拠となる `file-scout/validation/*.md`・`usage-monitor/docs/*.md` など |
| `same_commit` / `same_scope` / `quality_checked` | 同一条件で品質確認できた場合のみ `true` |
| `baseline` / `candidate` | 各方式の実測値オブジェクト |

各方式の実測値は `work_elapsed_ms`、`work_api_requests`、`relevant_found`、`relevant_total`、`errors` の非負整数を必要とする。追加コストの `overhead_elapsed_ms` と `overhead_api_requests` は**必ずセットで記入**し、未測定なら両方省略する。片方だけの記録・未測定を0で埋める操作・未知のフィールドは禁止。

`source` は必ず実測の根拠を示す。テストデータを本番データとして `cases` に追加しない。

## 実行と見方

```bash
node evaluation/evaluate-efficiency.mjs evaluation/data/efficiency-cases.json
node usage-monitor/refresh-dashboard.mjs
node --test evaluation/tests/evaluate-efficiency.test.mjs
node --test file-scout/tests/*.test.mjs evaluation/tests/*.test.mjs osm-facade-diagnostics/tests/*.test.mjs usage-monitor/tests/*.test.mjs
```

- `net_faster` / `net_slower` / `net_equal`：同条件、品質非悪化、両方式の追加コストを測定済み
- `quality_regression`：取得漏れ・エラー悪化。**改善としない**
- `overhead_unmeasured`：記録コスト未測定。**正味時間を出さない**
- `not_comparable`：コミット・範囲・品質条件が揃わない。**正味改善を出さない**

モニターの「記録コスト込みの作業効率」は**JavaScript不要の静的HTML**。iPhoneのファイルプレビューでも読める形式。比較できる記録が増えると、各案件について調査時間・追加コスト・正味時間・総API操作を表示する。

複数ケースの合計が正でも、全開発業務の平均改善率とは呼ばない。統計的な速度改善を主張するには複数回の再現が必要。

## 実装の独立性

全て `chappy-devkit` の読み取り専用評価・HTML生成。比較用の数値は手動で正しく収集したものだけを記録する。全チャット横断ログや利用者の行動監視は実装しない。GitHub Pages・外部サーバー・Komorebiのコード・CIへの依存追加は行わない。
