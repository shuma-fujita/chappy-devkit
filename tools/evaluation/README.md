# 📊 効果測定・比較

GitHub調査やdevkit支援の効果を**実測**で比較する。API要求数・取得品質・調査時間に加え、記録コスト込みの正味効率も別に測る。

## このフォルダ

- [compare-metrics.mjs](compare-metrics.mjs)：2つの測定結果を比較
- [evaluate-work.mjs](evaluate-work.mjs)：タスク単位の作業比較
- [evaluate-efficiency.mjs](evaluate-efficiency.mjs)：ログ作成などの追加コストを含む正味効率
- [tests/](tests/)：比較・集計テスト
- [測定ルール](../../docs/measurement/MEASUREMENT.md) ／ [記録コスト込みのルール](../../docs/measurement/EFFICIENCY.md)
- 共有記録はリポジトリルート `data/measurement-pairs.json` と `data/efficiency-cases.json` に置く。

```bash
node tools/evaluation/evaluate-work.mjs data/measurement-pairs.json
node tools/evaluation/evaluate-efficiency.mjs data/efficiency-cases.json
node --test tools/evaluation/tests/*.test.mjs
```

**注意：** 少数の事例を全体の改善率と見なさない。正味効率の実測がない場合は未算定と報告。
