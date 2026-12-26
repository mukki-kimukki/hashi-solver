import { endComparison, endRating } from "./EndEvidence";
import { lookaheadAdjustment, displayStars, searchFloor, fiveStarReason, abStars, chainStars, puzzleStars, stepStars, wallStars } from "./Stars";
import { trialHistory, trialName } from "./TrialHistory";
import { BalanceOptions, Level } from "./Difficulty";
import { HashiBoard } from "./HashiBoard";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { techniqueLabel } from "./TechniqueLabel";

const names: Record<Level, string> = {
    [Level.capacity]: "本数手筋", [Level.basicCutEdge]: "基本切断辺", [Level.oneEdgeCut]: "1辺カットの偶奇",
    [Level.local]: "数字手筋", [Level.island]: "島手筋", [Level.chain]: "連鎖",
    [Level.wall]: "壁際はさみうち", [Level.cutEdge]: "拡張切断辺", [Level.cutEnd]: "入口の行き止まり", [Level.parity]: "奇数・偶数連鎖",
    [Level.routeCapacity]: "接続経路の本数制限",
    [Level.singleGate]: "単一出口領域の内部接続",
    [Level.exitPair]: "複数出口の使い切り禁止",
    [Level.twoEdgeCut]: "2辺カット", [Level.boardBalance]: "市松塗り", [Level.islandBalance]: "島の塗り分け", [Level.ab]: "AB原理",
    [Level.crossingTree]: "交差による全域木の辺数制限",
    [Level.spanningTree]: "全域木の本数制限",
    [Level.trial]: trialName(1, false), [Level.nestedTrial]: trialName(1, true),
};

function depthLabel(depth: number): string {
    return depth <= 1 ? "先読み" : trialName(depth, true);
}

export const ratingModes = ["technique", "lookahead"] as const;
export type RatingMode = typeof ratingModes[number];

// 先読み優先では仮定直前の手筋群だけを省く。通常の切断辺や島内連鎖は残す。
const skipLateTechniques: BalanceOptions = {
    oneEdgeCut: false, twoEdgeCut: false, routeCapacity: false,
    boardBalance: false, islandBalance: false, basicAB: false, extendedAB: false,
    localAB: false, wideAB: false, crossingChain: false,
    spanningTree: false, crossingTree: false,
};

export function ratingSummary(url: string, maxTrialDepth = 4, balance: BalanceOptions = {}, mode: RatingMode = "technique") {
    if (mode === "lookahead") balance = { ...balance, ...skipLateTechniques };
    const { hintCount, steps, solved, solvedAt, result, comparison: c, white } =
        HashiBoard.analyzeDifficulty(url, { ...balance, cutPreview: "C", maxTrialDepth });
    // Workerからは再生に必要な値だけを渡す。仮定の生ログや証明木は転送しない。
    const wideCount = steps.filter(s => s.ab?.kind === "wideAB").length;
    const guarantees = steps.map(s => fiveStarReason(
        s.code === hbc.resultCode.rc1G14 ? "detour" : s.ab?.kind, s.effort?.hints.length ?? 0, wideCount));
    const guaranteedBy = guarantees.findIndex(reason => reason !== undefined);
    const entries = steps.map((step, i) => {
        const shared = step.proofIndex !== undefined && step.proofIndex !== i;
        const score = shared ? 0 : step.level === Level.nestedTrial ? step.proof?.nestedScore
            : step.level === Level.trial ? step.proof?.weighted : step.cutScore ?? step.effort?.cost;
        const branch = step.history && trialHistory(step.history, step.proof);
        return {
            code: step.code, search: step.search, endDependencies:step.endDependencies, reasons: step.reasons, checked: step.checked, targets: step.targets, draws: step.draws,
            branch,
            name: techniqueLabel(step.code) + (step.ab?.crossing ? "（交差考慮）" : ""),
            stars: shared || score === undefined ? null
                : step.ab ? abStars(step.ab.kind, score, step.ab.crossing, guarantees[i] !== undefined)
                : step.code === hbc.resultCode.rc1G14 && guarantees[i] ? 4.6
                : step.wallNonStandard !== undefined ? wallStars(score, step.wallNonStandard)
                : step.code === hbc.resultCode.rc1M00 && step.effort
                    ? chainStars(step.effort.hints.length, step.effort.adjusted.length)
                    : stepStars(step.level, score, step.code === hbc.resultCode.rc1G09 || step.code === hbc.resultCode.rc1G14),
            score: score ?? null, sharedWith: shared ? step.proofIndex : undefined,
        };
    });
    // 常に元の履歴から計算し、途中で圧縮・加算した点を重ねて継承しない。
    const history = entries.map((entry,i) => {
        const comparison = entry.endDependencies.length ? endComparison(entries,i) : undefined;
        const row = {...entry, baseScore:entry.score, endComparison:comparison};
        if (!comparison || entry.stars === null) return row;
        const inherited = endRating(comparison);
        if (!inherited) return {...row, score:null, stars:null};
        // 使い切りは1点固定。ただし2段以上の依存が成立する場合は深さの下限を優先する。
        if (entry.code === "1X01" && inherited.depth < 2) return row;
        const {depth,score} = inherited;
        const stars = Math.max(entry.stars, stepStars(steps[i].level,score), depth >= 2 ? 4 : 0);
        return {...row,score,stars};
    });
    const base = c ? puzzleStars(history) : null;
    const load = history.reduce((sum,s) => sum + (s.search?.points ?? 0),0);
    const floor = searchFloor(load);
    const unique = steps.filter((s, i) => (s.proofIndex ?? i) === i);
    // 同じ仮定からの複数通知は1回。同一証明では起点と縮約後の根拠を重複なしで数える。
    const proofHints = mode === "lookahead" && c?.tier === "trial" ? unique.flatMap(s =>
        s.proof ? [new Set([s.proof.origin, ...s.proof.steps.flatMap(row => row.hints)]).size] : []
    ) : [];
    const adjustment = lookaheadAdjustment(hintCount, proofHints);
    const techniqueFloor = guaranteedBy >= 0 ? 4.5 : 0; // 表示★5.0
    const rating = base && { ...base, techniqueFloor,
        stars: Math.min(5, Math.max(base.stars + adjustment.delta, floor, techniqueFloor)),
        baseStars:base.stars, load, floor, adjustment };
    const top = rating?.leaders[0].index ?? -1;
    const counts = Object.values(Level).filter(level => level < Level.trial).map(level => {
        const n = unique.filter(s => s.level === level).length;
        return n ? names[level] + " " + n + "回" : "";
    }).filter(Boolean);
    const totals = new Map<number, { count: number; max: number; sum: number }>();
    for (const row of history) {
        if (!row.branch || row.sharedWith !== undefined) continue;
        const depth = row.branch.depth;
        const stats = totals.get(depth) ?? { count: 0, max: 0, sum: 0 };
        stats.count++;
        stats.max = Math.max(stats.max, row.score ?? 0);
        stats.sum += row.score ?? 0;
        totals.set(depth, stats);
    }
    const depths = [...totals.keys()].sort((a, b) => a - b);
    for (const d of depths) counts.push(depthLabel(d) + " " + totals.get(d)!.count + "回");
    const details: string[] = [];
    const contradiction = result.startsWith(hbc.resultKind.contradiction);
    let title = solved ? "採点保留" : contradiction ? "判定中に矛盾" : "未完";
    let summary = "判定 " + steps.length + "手";
    if (white) details.push(balance.allowZeroWhite ? "0本の白丸を許可します。" : "すべての白丸をつなぎます。");
    if (c && solvedAt !== null) {
        const deepest = depths.at(-1);
        const stage = deepest ? depthLabel(deepest) : names[solvedAt];
        title = (deepest ? stage : "通常手筋") + "　" + (rating?.score ?? c.score) + "点";
        summary += "　" + stage + "までで完解";
        if (top >= 0) {
            const step = history[top];
            details.push("最難手（同点時は最初）　判定 " + (top + 1) + "手目　" +
                step.name);
        }
        details.push("★の整数部分は難易度1〜5、小数部分はその中での難しさです。問題の基本評価は表示補正前の上位3手を60%・25%・15%で平均し、最難手からの低下を最大0.4に抑えます。括弧内は最難手の点数です。");
        if (rating) {
            const star = (v:number) => "★" + displayStars(v).toFixed(1);
            if (proofHints.length) {
                const signed = (adjustment.delta > 0 ? "+" : "") + adjustment.delta.toFixed(3);
                details.push("先読み " + proofHints.length + "回。盤面" + hintCount + "個＋証明で参照したヒント延べ" +
                    adjustment.total + "個。基本評価" + star(rating.baseStars) + "の内部値を" + signed +
                    "補正（証明ごとに重複を除外）。");
            }
            details.push("探索負荷 " + load + "点（下限" + star(floor) + "）。" +
                (proofHints.length ? "先読み補正後の評価" : "基本評価" + star(rating.baseStars)) +
                "と下限の高い方を採用します。問題全体の補正は最難手の点数には含めません。");
            if (guaranteedBy >= 0) {
                details.push("判定 " + (guaranteedBy + 1) + "手目（" + guarantees[guaranteedBy] +
                    "）により、問題全体の下限は" + star(techniqueFloor) + "です。");
            }
        }
        if (history.some(s => s.score !== s.baseScore)) {
            details.push("行き止まりの通知元は9点超を圧縮して依存1段ごとに×1.3。深さ2以上の手は★4.5以上です。手順にカーソルを合わせると素点と通知元を確認できます。");
        }
        const hardest = Math.max(0,...history.map((s,i) => steps[i].level < Level.trial ? s.score ?? 0 : 0));
        const scores = ["通常手筋の最高点 " + hardest];
        for (const d of depths) {
            const { max, sum } = totals.get(d)!;
            scores.push(depthLabel(d) + "の最高点 " + max + (d > 1 ? "（合計 " + sum + "）" : ""));
        }
        details.push(scores.join("　／　"));
    } else {
        summary += solved ? "　証明不足のため未採点" : "　" + techniqueLabel(result);
    }
    if (mode === "lookahead") {
        details.push("カットの偶奇、接続経路の本数制限、市松塗り・島の塗り分け、AB原理、交差連鎖、全域木の判定を省きます。");
    }
    if (counts.length) details.push(counts.join("　／　"));
    if (c?.preview) details.push("C方式の試算では末端の辺を距離1とし、基本切断辺は距離、拡張切断辺は（距離＋1）×5点です。");
    details.push("初期盤面から独立に判定します。仮定深度 " + maxTrialDepth + "（" +
        (maxTrialDepth === 0 ? "仮定なし" : maxTrialDepth === 1 ? "先読みのみ" : depthLabel(maxTrialDepth) + "まで") +
        "）。単独の先読みだけ手順加重し、多段仮定は最終段も含めすべて×1です。手数は通常の解答履歴と異なる場合があります。同じ仮定の通知はまとめて1回と数えます。");
    return { history, top, rating, title, summary, details, warning: !c, preview: !!c?.preview };
}

export type RatingSummary = ReturnType<typeof ratingSummary>;
