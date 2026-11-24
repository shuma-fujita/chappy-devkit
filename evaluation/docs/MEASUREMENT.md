# 開発支援の効果測定｜記録方式 v1

## 何が計測できるか

- **現在できること：** ある開発タスクについて、従来方式とdevkit相当の手順を同じ条件で実測した結果を手動登録し、API要求数・時間・関連ファイル発見数・エラー数を比較できる。
- **まだできないこと：** 別チャットのツール利用履歴を横断収集、毎回の利用回数を自動計上、常時監視、未測定値の補完、Node版の実GitHub接続による確実な高速化証明。
- **利用実態の区別：** `connector_procedure` はChatGPTの既存GitHub連携で手順を再現した場合。`node_file_scout` はNode版の**実行を確認した場合だけ**。READMEを読んだだけではFile Scout本体を使用した扱いにしない。

## 記録の仕方

`evaluation/data/measurement-pairs.json` の `cases` に、**実測した比較ケースだけ**追加する。サンプル数を水増ししない。記録したケースは必ず 各ツールの `validation/` または `docs/` にある根拠メモへリンクさせる。

- `task_kind`: `known_files`（パスが既知）か `discovery`（探索が必要）。違う種類のタスクを一緒に速度比較しない。
- `runner`: `connector_procedure` または `node_file_scout`。利用モードの偽装禁止。
- `source`: 記録の根拠となる `file-scout/validation/*.md` など実在するツール内の検証メモ（ソース本文やユーザー情報を記録しない）。
- `same_commit`, `same_scope`: 両方式で固定したコミット・調査対象範囲が同じなら `true`。比較可能でないなら `false`。
- `quality_checked`: 同じ関連ファイル集合を比較でき、参照先や取得結果を確認できた場合だけ `true`。
- `baseline` / `candidate`: `api_requests`, `elapsed_ms`, `relevant_found`, `relevant_total`, `errors` の**実測数値**。整数のみ。未測定の値を0で埋めない。

比較に必要な数値が揃わないケースは、このデータセットへ作り足さず、検証メモで「未計測」と記載する。

## 記録コスト込みの新しい評価方法

**[作業効率レポート](EFFICIENCY.md)** は従来のAPI操作比較とは別に、作業本体と計測・ログ保存の追加コストを**両方式で実測した場合だけ**正味の時間短縮を算出する。

`evaluation/data/efficiency-cases.json` と `evaluation/evaluate-efficiency.mjs` を使用。2026年11月22日時点で正味比較実測は0件。従来のベンチマーク3件は記録コストが未計測なので正味改善率として流用しない。

## 集計と判定

```
node evaluation/evaluate-work.mjs evaluation/data/measurement-pairs.json
node --test evaluation/tests/evaluate-work.test.mjs
```

評価ツールは**読み取り専用**で、JSONの入力内容を編集・永続保存・外部送信しない。未知のフィールドを拒否し、認証情報やソース本文をメトリクスに混ぜない。

判定は「同一コミット・同一範囲・品質確認済み」で、関連ファイルの取得漏れとエラーが悪化していない場合にだけ、API要求が減ったか増えたかを見る。品質が落ちれば、要求数が少なくても**改善扱いにしない**。時間は単発の参考値であって、統計的な速度向上の証拠にはしない。

現在の実測データは読み取り専用ベンチマーク3件で、いずれも `connector_procedure`。既知パスは6→7回（悪化）、探索タスクは9→7回（22.2%削減）および7→4回（42.9%削減）。最後の事例は[建物エディターの探索検証](../../file-scout/validation/benchmark-guide-2026-11-22.md)。**これをFile ScoutのNode版の利用実績と混同しない。** 3件とも各1回の実測であり、将来も高速化できることを保証しない。この先の記録は比較条件が揃ったときだけ追加する。

## 保管と独立性

GitHubに保存するのは **最小限の実測値と根拠への相対リンクだけ**。ChatGPTの全会話の自動ログ、取得したソース、個人情報、シークレットは保存しない。記録の更新はdevkitに限り、KomorebiのコードやCIに計測依存を作らない。devkitを削除・停止した場合は計測も終了する。
