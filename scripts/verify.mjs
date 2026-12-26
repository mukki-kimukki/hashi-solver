import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { depth, manifest, measure } from "./snapshot.mjs";

const { values } = parseArgs({ options: {
    baseline: {type:"boolean"}, repeats: {type:"string", default:"3"},
    cases: {type:"string", default:".verification/cases.json"},
}});
const repeats = Number(values.repeats);
if (!Number.isSafeInteger(repeats) || repeats < 1 || repeats % 2 === 0)
    throw new Error("--repeats は正の奇数で指定してください");
const dir = ".verification/";
const baseline = dir + "baseline.json.gz";
if (values.baseline && existsSync(baseline)) throw new Error("既存の基準を上書きできません。先に別名で保管してください");
if (!values.baseline && !existsSync(baseline)) throw new Error("比較元で npm run verify:baseline を実行してください");
if (!existsSync(values.cases)) throw new Error("入力ファイルがありません。検証手順は VERIFICATION.md を参照してください");
const cases = JSON.parse(readFileSync(values.cases,"utf8").replace(/^\uFEFF/,""));
const git = (...args) => execFileSync("git",args,{encoding:"utf8"}).trim();
const meta = {
    version:1, depth, dataset:manifest(cases), repeats, node:process.version,
    revision:git("rev-parse","HEAD"), dirty:!!git("status","--porcelain","--","src/common","src/solver"),
    date:new Date().toISOString(),
};
const before = values.baseline ? null : JSON.parse(gunzipSync(readFileSync(baseline)));
if (before) {
    for (const key of ["version","depth","dataset"]) if (before.meta[key] !== meta[key])
        throw new Error("基準と異なる条件です " + key);
    if (before.meta.node !== meta.node || before.meta.repeats !== repeats)
        console.warn("Nodeまたは反復回数が異なります。時間比較に注意してください");
}
const after = {meta, rows:measure(cases,repeats)};
const file = values.baseline ? baseline : dir + "current.json.gz";
const json = JSON.stringify(after, (_,v) => {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error("非有限値を検出しました");
    return v;
});
writeFileSync(file, gzipSync(json), {flag:values.baseline?"wx":"w"});
console.log(file, meta.revision, meta.dirty ? "作業ツリー変更あり" : "");
if (before) {
    const { report } = await import("./report.mjs");
    if (report(before,JSON.parse(json),dir)) process.exitCode = 1;
}
