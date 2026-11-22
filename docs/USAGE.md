# Chappy File Scout v0.1 — 利用ガイド

**ChatGPT（チャッピー）用の独自開発支援ツールです。GitHub公式サービスではありません。**

## 最重要ルール

- Komorebiの開発は従来どおり。必要かつ効果が見込めるときだけFile Scoutを利用する。
- Komorebi本体にはdevkitへの依存、専用設定、起動処理、必須ワークフローを一切追加しない。
- ユーザーがdevkitを削除・停止したら利用をやめ、勝手に再作成しない。
- 取得したソースをGitHub blob、コミット、一時リポジトリへ保存しない。
- File Scout初期版は**読み取り専用**。対象コードの変更には通常の開発上の承認が別途必要。
- シークレットや認証情報を調査対象・計測ログへ含めない。

## チャッピーの使い分け

**方式A（ChatGPTにGitHub連携がある場合）：** 既存のGitHub読み取り操作で、下記の手順を実行する。devkitのNodeプログラムを実行できているわけではない。

**方式B（Node.js実行環境が利用できる場合）：** tools/file-scout.mjs を使う。GitHub REST APIへの読み取り権限が必要で、プライベートリポジトリの場合は環境変数 GITHUB_TOKEN または GH_TOKEN を設定する。トークンをコミット、コマンド引数、ログに記載しない。

現在のGitHubコネクタには、GitHub上に保存した任意のNodeプログラムをそのまま実行する操作を確認できていない。したがって、**リポジトリにコードを置いたことと、別チャットから自動起動できることは別**。この制約を隠さない。

## 方式A：ChatGPTのGitHub連携で実行

1. 依頼に合った対象リポジトリとブランチを決める。
2. ブランチのコミットSHAを取得する。
3. 同じSHAのGitツリーを読み、関連しそうなファイルパスを選定する。
4. 選定した少数のファイルを、必ず同じSHAで取得する。
5. 追加調査は段階的に行う。取得コードは処理中のメモリで扱う。
6. 作業完了時に保存用のファイルを作らず終了する。必要なら計測値だけ確認する。

次は、ChatGPT内部のCode Mode（functions.exec）でチャッピー自身が使う**読み取り専用の例**。対象・抽出条件・取得件数は依頼内容に応じて調整する。ユーザーにこのコードを操作させない。

~~~js
const repo = "shuma-fujita/komorebi";
const started = Date.now();
let apiRequests = 0;
const get = async path => {
  apiRequests++;
  const r = await tools.mcp__GitHub__fetch({url:"https://api.github.com/repos/"+repo+path});
  return JSON.parse(r.result.content);
};
const branch = await get("/git/ref/heads/main");
const sha = branch.object.sha;
const tree = await get("/git/trees/"+sha+"?recursive=1");
if (tree.truncated) throw new Error("Incomplete tree: do not assume all files were found");
const candidates = tree.tree.filter(e =>
  e.type === "blob" &&
  /\.(html?|css|mjs|js|json|md)$/i.test(e.path) &&
  !/(^|\/)(\.env(?:\..*)?|secrets?(?:\.json|\.ya?ml)?|credentials(?:\..*)?|[^/]*\.(?:pem|key|p12))$/i.test(e.path) &&
  /panels|layout|build-ui/i.test(e.path) // 書き換え：依頼内容に合うパスを選ぶ
);
const chosen = candidates.slice(0, 5);
const files = await Promise.all(chosen.map(async x => {
  apiRequests++;
  const r = await tools.mcp__GitHub__fetch_file({
    repository_full_name:repo, path:x.path, ref:sha
  });
  return {path:x.path, blob_sha:r.result.sha, content:r.result.content};
}));
text({repository:repo, commit_sha:sha, files,
  metrics:{api_requests:apiRequests, files_read:files.length,
    elapsed_ms:Date.now()-started}});
~~~

この方法は**新しいアプリの自動起動ではなく、既存ツールで同じ処理を再現する手順**。別の実行呼び出しまでJavaScript変数を保持できないため、Q9の「同じ開発作業内で再利用」は完全には実現していない。無理に一時blobを作らず、必要に応じて再取得する。

## 方式B：Node.js 20以上で実行

依存パッケージのインストール、GitHub Actions、常時サーバーは不要。

~~~bash
# 候補のパスだけ表示
node tools/file-scout.mjs --repo owner/repo --list --query "panel"

# 読み取り結果と件数・時間の計測値を表示（ソース本文は省略）
node tools/file-scout.mjs --repo owner/repo --summary --query "panel"

# 同じコミットを指定して、ファイルの内容を標準出力に取得
node tools/file-scout.mjs --repo owner/repo --ref aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa --path src/a.js --path src/b.js

# テスト
node --test tests/*.test.mjs
~~~

- --query は**ファイル名・パスの部分一致**。日本語で書かれた要望を意味理解するものではない。関連ファイルはチャッピーが選ぶ。
- --path は複数回指定可能。最初は --list で候補を見てから選ぶのがおすすめ。
- 既定は最大8ファイル、1ファイル120KB、合計400KB。絶対上限は20ファイル・合計1MB。
- 機密ファイル名に見えるもの、バイナリ、大きすぎるファイルを避ける。ツリーが省略されている場合は安全のため停止。
- GitHubへのHTTPリクエストはGETのみ。取得したソースは**メモリと標準出力**にのみ置き、ローカルファイルへの自動保存はしない。
- --summary を指定せずに実行した場合は、ソース本文が標準出力に表示される。チャット・端末のログに残る可能性には注意する。

## 効果測定（初期版）

File Scoutの実行結果には metrics が含まれる。

- api_requests：実際のGitHub API呼び出し数
- files_read / bytes_read：取得したファイルの件数・本文量
- skipped_files / errors：制限等で取得しなかった件数・読み取りエラー数
- elapsed_ms：その実行の経過時間

**まだ利用回数を全チャットから自動収集する仕組みはない。** ダッシュボードも未実装。利用回数や削減率を推測して報告しない。

同じくらいの条件で従来方式と比較し、両方で実際に計測した数値があれば、次の比較機能が使える。

~~~bash
node tools/compare-metrics.mjs baseline.json scout.json
~~~

比較ファイルにはソース本文・秘密情報を入れず、数値など最低限のメタデータだけを含める。改善の判断では品質・取得漏れ・手戻りも確認する。速いだけで間違った結果を出す仕組みは不採用。

## 今後の未解決事項

- 別チャットから自動的に発見・利用されるかの実証
- ChatGPTのコネクタ経由で、GitHubに保存した独自コードそのものを起動する方法
- 同じ開発作業の別実行間で安全にキャッシュを再利用できるか
- 中断時の消去保証、継続的な効果測定の永続集計、複雑なリポジトリへの対応

初期版の範囲外の機能は**実装済みとみなさない**。追加機能の必要性が生じたら、ユーザーの意思とKomorebiへの完全独立性を優先する。
