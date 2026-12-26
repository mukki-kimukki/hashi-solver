import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";

const require = createRequire(import.meta.url);
const { HashiBoard } = require("../.verification/build/solver/HashiBoard.js");
const { ratingSummary } = require("../.verification/build/solver/RatingSummary.js");
const { displayStars } = require("../.verification/build/solver/Stars.js");

export const modes = ["normal", "technique", "lookahead"];
export const depth = 4;

// 画面と同じ入力と順序を固定。別の盤面に同じ問題番号が付いた場合も検出する。
export function manifest(cases) {
    if (!Array.isArray(cases) || cases.length !== 173 ||
        cases.filter(c => c.group === "normal").length !== 125 ||
        cases.filter(c => c.group === "white").length !== 48 ||
        new Set(cases.map(c => c.id)).size !== cases.length) {
        throw new Error("重複のない通常125問・白丸48問が必要です");
    }
    for (const { id, group, url } of cases) {
        if (!Number.isSafeInteger(id) || id <= 0 || typeof url !== "string" ||
            new HashiBoard(url).getNumDict()[0].some(n => n.isWhite()) !== (group === "white"))
            throw new Error("問題番号・盤面・区分を確認してください #" + id);
    }
    return createHash("sha256").update(JSON.stringify(cases.map(c => [c.id,c.group,c.url]))).digest("hex");
}

// 内部フィールド名の変更では差分が出ないよう、公開されている履歴から再構成する。
function logRow(log) {
    return {
        code: log.getResultCode(), checked: log.getCheckedNumIdList(),
        targets: log.getTargetNumIdList(), draws: log.getResult4wayList(),
        reasons: log.reasons, checkPairs: log.checkDeadEndPairsAfter,
    };
}

function branch({label, outcome, terminal, closed, logs}) {
    return {label, outcome, terminal, closed, logs: logs.map(log => ({
        ...logRow(log), branches: log.getBranches().map(branch),
    }))};
}

function normal(url) {
    const board = new HashiBoard(url);
    const start = performance.now();
    const result = board.solve(depth);
    const ms = performance.now() - start;
    const logs = board.getResultLogArr();
    const proof = {};
    logs.forEach((log,i) => {
        if (log.hasBranches()) proof[i+1] = log.getBranches().map(branch);
    });
    return {ms, result: {code: result, bridges: board.getNumDict()[0].map(n => n.getHands4way())},
        steps: logs.map(logRow), proof};
}

function rated(url, mode) {
    // Worker向けの要約から落ちる証明も、同一の判定呼び出しから取得する。
    // 検証専用の同期プロセス内でのみ差し替え、例外時にも復元する。
    const original = HashiBoard.analyzeDifficulty;
    let raw, summary, ms;
    HashiBoard.analyzeDifficulty = function(...args) {
        if (raw) throw new Error("判定が複数回実行されました");
        raw = original.apply(this,args);
        return raw;
    };
    try {
        const start = performance.now();
        summary = ratingSummary(url, depth, {}, mode);
        ms = performance.now() - start;
    } finally {
        HashiBoard.analyzeDifficulty = original;
    }
    const {history, rating, top, warning, preview} = summary;
    if (raw.steps.length !== history.length) throw new Error("判定と表示の履歴件数が不一致");
    const proof = {}, dependencies = {};
    const steps = history.map((row,i) => {
        const {branch: tree, sharedWith, endDependencies, endComparison, score, stars, baseScore, search, ...step} = row;
        const {level, ab, proof: evidence, proofIndex} = raw.steps[i];
        if (tree || evidence || proofIndex !== undefined)
            proof[i+1] = {tree, evidence, proofIndex, sharedWith};
        if (endDependencies.length || endComparison)
            dependencies[i+1] = {endDependencies, endComparison};
        return {...step, level, ab};
    });
    const scores = history.map(({score, stars, baseScore, search}, i) => ({
        score, stars, baseScore, search, effort:raw.steps[i].effort,
        shown: stars == null ? null : displayStars(stars),
    }));
    return {ms, result: {code:raw.result, solved:raw.solved, solvedAt:raw.solvedAt}, steps, proof, dependencies,
        rating: {shown: rating && displayStars(rating.stars), rating, top, warning, preview, scores, comparison:raw.comparison}};
}

function run(url,mode) {
    return mode === "normal" ? normal(url) : rated(url,mode);
}

export function measure(cases, repeats) {
    for (const mode of modes) run(cases[0].url,mode);
    const rows = cases.map(({id,group}) => ({id,group}));
    for (let round=0; round<repeats; round++) {
        console.log("計測 " + (round+1) + "/" + repeats);
        for (const [i,{id,url}] of cases.entries()) for (const mode of modes) {
            try {
                const {ms,...result} = run(url,mode);
                const prev = rows[i][mode];
                if (!prev) rows[i][mode] = {result, samples:[ms]};
                else {
                    if (!isDeepStrictEqual(prev.result,result)) throw new Error("同じ条件の反復で結果が変化しました");
                    prev.samples.push(ms);
                }
            } catch (cause) {
                throw new Error("#" + id + " " + mode, {cause});
            }
        }
    }
    return rows;
}
