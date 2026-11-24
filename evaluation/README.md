# 📊 Evaluation｜効果測定・比較

File Scoutなどの開発支援で、API回数・品質・作業時間・**計測や記録にかかった追加時間**を比較する独立した評価ツール。

| フォルダ・ファイル | 内容 |
| --- | --- |
| [compare-metrics.mjs](compare-metrics.mjs) | 単純な数値比較 |
| [evaluate-work.mjs](evaluate-work.mjs) | 同条件・品質確認済みのAPI・時間比較 |
| [evaluate-efficiency.mjs](evaluate-efficiency.mjs) | 記録コスト込みの正味効率 |
| [docs/](docs/README.md) | **評価方法・品質条件** |
| [data/](data/README.md) | **保存済み実測数値**と参照する検証ファイルの案内 |
| [tests/](tests/) | 評価プログラムのテスト |

```bash
node evaluation/evaluate-work.mjs evaluation/data/measurement-pairs.json
node evaluation/evaluate-efficiency.mjs evaluation/data/efficiency-cases.json
node --test evaluation/tests/*.test.mjs
```

現在の3件のAPI比較は **[File Scoutの検証結果](../file-scout/validation/README.md)** が根拠。記録コスト込みの正味比較は実測0件で未算定。少数の単発結果を開発全体の高速化と呼ばない。
