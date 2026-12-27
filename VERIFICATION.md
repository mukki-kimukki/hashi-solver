# 橋をかけろの回帰テスト

Node.js 22.18 以上と npm 10.9.3 以上を使用します。初回はリポジトリのルートで `npm ci` を実行します。追加の依存パッケージはありません。

設計の変更箇所は [ソルバーの設計](ARCHITECTURE.md)、新しい判定の登録は [手筋を追加するとき](TECHNIQUES.md#手筋を追加するとき) を参照してください。

## 日常の確認

```sh
npm test
npm run verify
```

- `npm test` は TypeScript をコンパイルし、`src/test/*Test.ts` をファイルごとに別プロセスで実行します。比較ツールの差分・時間集計もテストします。173問のファイルは不要です。
- `npm run verify` は173問を基準と比較します。実行後に `.verification/report.html` を開くと、問題番号・盤面区分・履歴・差分有無で絞り込めます。処理時間の長い順、増加量の大きい順にも並べ替えられます。
- 結果・手順・仮定証明・難易度・依存関係のいずれかに差分があれば、レポートを出力して終了コード1を返します。処理時間の変動だけでは失敗しません。実行が失敗した場合はレポートの更新日時も確認してください。
- 画面を含むプロジェクト全体の確認には `npm run typecheck` と `npm run build` を使用します。

### 変更に合わせた確認

| 変更した箇所 | 重点的に確認すること |
|---|---|
| 手筋の登録や探索順 | `TechniqueRegistryTest.ts`、通常と先読み優先の最初の相違 |
| 盤面や履歴 | `SolveHistoryTest.ts`、通常求解の最終配置、再検査後の手順 |
| 仮定する辺の優先度 | `TrialOrderTest.ts`、#172320 の連続した2本目、#3292 の数字盤面、#158407 のL字、再求解時の初期化 |
| 仮定と縮約 | `ProofReductionTest.ts`、`DeepTrialTest.ts`、白丸の証明と共有参照 |
| 点数と★ | `PuzzleRatingTest.ts`、上位3手・表示値・下限 |
| 行き止まり | `EndReferenceTest.ts`、`EndEvidenceTest.ts`、直接の通知元と継承の深さ |

仮定の探索順を変えたときは、最終配置と求解結果を先に比較し、次に採用した仮定、縮約後の手数、最大負荷、★の変化を確認します。旧順での特定の証明を検査する場合は `trialPriority: false` を指定します。この設定で戻るのは候補の順序だけです。新しい手筋で仮定自体が不要になった場合は、該当する手筋の設定も確認してください。

画面の変更では `npm start` で例題を開き、3履歴の切替、上位手への移動、根拠の強調、仮定への出入りを [操作表](README.md#履歴の読み方) に沿って確認します。判定カードのタイトル・説明文、実際の描画やキー操作は173問の自動比較の対象外です。

## 基準の準備

参照盤面は配布用のソースに含めません。ローカルの `.verification/cases.json` に、次の形式で通常125問と白丸入り48問を一つの配列にして配置します。IDは重複しない正整数です。例は書式の説明用です。

```json
[
  {"id":1, "group":"normal", "url":"hashi/3/1/1g1"},
  {"id":2, "group":"white", "url":"hashi/5/1/1g.g1"}
]
```

変更前のソルバーで、基準を一度だけ作ります。

```sh
npm run verify:baseline
```

既存の `baseline.json.gz` は上書きしません。挙動変更を採用した場合だけ、旧基準を別名で保管してから新しい基準を作成してください。基準のない環境で変更後の実装から基準を作っても、以前の挙動の検証にはなりません。初回の基準は master の `5380ed9` です。

外部ファイルを使う場合は両コマンドに `-- --cases="パス"` を追加できます。順序を含む ID・区分・URL のハッシュ、比較形式、仮定深度が基準と違う場合は比較を中止します。Gitに含めない入力と結果は別途保管してください。

### 初回基準の再現

`5380ed9` には検証スクリプトがありません。初回と同じ形式（version 1）の検証環境だけを別の作業コピーへ持ち込みます。既存の基準を保管している場合はそちらを使えます。以下は PowerShell で、現行リポジトリのルートから実行する例です。入力には当時と同じ順序の `.verification/cases.json` が必要です。

```powershell
$root = (Get-Location).Path
$old = Join-Path ([IO.Path]::GetTempPath()) ("hashi-" + [guid]::NewGuid())
git clone --local --no-hardlinks --no-checkout $root $old
if ($LASTEXITCODE) { throw "作業コピーを作成できません" }
git -C $old checkout --detach 5380ed9
if ($LASTEXITCODE) { throw "比較元を取得できません" }
Copy-Item scripts -Destination $old -Recurse
Copy-Item package.json,tsconfig.test.json -Destination $old
Push-Location $old
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw "依存関係を準備できません" }
    npm.cmd run verify:baseline -- --cases="$root/.verification/cases.json"
    if ($LASTEXITCODE) { throw "基準を作成できません" }
} finally {
    Pop-Location
}
[IO.File]::Copy("$old/.verification/baseline.json.gz", "$root/.verification/baseline.json.gz", $false)
```

最後のコピーは同名ファイルがあると停止します。元のリポジトリで `npm run verify` を実行し、比較元のリビジョンと件数を確認します。別コピーの場所は `$old` で確認できます。再計測した時間は実行環境によって変動します。

## 比較する内容

仮定深度4、白丸を接続必須として、毎回初期盤面から実行します。時間を除き、反復間でも同じ結果を要求します。以前から未完の #19079、白丸の接続必須条件で解なしの #179913 も、結果コードと到達した履歴の比較に含めます。

| 区分 | 内容 |
|---|---|
| 結果 | 全モードの終了コード、通常求解の方向別の橋の配置、評価の完解段階 |
| 手順 | 手筋ID、確認・操作対象、方向別変化、判定根拠、評価側の手筋名・段階 |
| 仮定証明 | 通常履歴の仮定分岐、評価側の採用・除外手、内側の仮定、証明の点数、共有参照 |
| 難易度 | 素点、継承後の点数、内部値と表示★、上位3手、探索負荷と補正 |
| 依存関係 | 直接の通知元、依存の深さ、係数別の継承点 |

通常ログには終了行を含めます。表示の手番号と `proof`、`dependencies` のキーは1始まりで、配列添字・通知元・共有先の内部値は0始まりです。1手の挿入で後続の差分が増えすぎないように、各区分の最初の差分を表示します。手順がずれた場合は先に手順の相違を確認してください。

## 時間と保存先

各モードで最初の1問を予熱し、全問を同じ順序で3周します。通常求解は盤面生成後の `solve`、手筋優先と先読み優先は盤面生成・採点を含む `ratingSummary` を計測します。レポート生成、コンパイル、ファイル入出力は含めません。画面の描画時間や Worker の起動時間は対象外です。各問の中央値を区分ごとに合計します。比較時は他の重い処理との同時実行を避け、Node.js のバージョンと計測回数を揃えてください。反復回数は両コマンドに `-- --repeats=5` のように正の奇数で指定できます。

| `.verification/` 内のファイル | 用途 |
|---|---|
| `cases.json` | 入力データ |
| `baseline.json.gz` | 基準の全履歴・計測値 |
| `current.json.gz` | 直近の全履歴・計測値 |
| `diff.json` | 問題・モード別の要約と最初に異なる項目のパス、変更前後の値 |
| `report.html` | オフラインで閲覧できる比較表 |

全履歴の例として、次のコマンドで直近の #3883 の手筋優先24手目を確認できます。モード名は `normal`、`technique`、`lookahead` です。

```sh
node -e "const a=JSON.parse(require('node:zlib').gunzipSync(require('node:fs').readFileSync('.verification/current.json.gz')));const r=a.rows.find(p=>p.id===3883).technique.result;console.dir([r.steps[23],r.rating.scores[23],r.dependencies[24]],{depth:null})"
```

## 差分が出たとき

1. `report.html` を「差分あり」に絞り、問題番号とモードを特定します。未完や解なしも比較対象です。差分0は基準との一致を意味し、一意性を保証しません。
2. `steps` の最初の相違を見ます。手が増減した場合は、その後の手番号のずれと、実際の結論の変化を分けて調べます。
3. 上の例でファイル名を `baseline.json.gz` に替え、同じ手の根拠や証明を確認します。仮定は `r.proof[24]`、通知元は `r.dependencies[24]` で調べられます。
4. 採点のみの変更なら、手順・証明・依存先が一致しているかを先に確認します。意図した差分を記録してから基準の更新を判断します。
