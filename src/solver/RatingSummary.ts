import { abStars, chainStars, puzzleStars, stepStars, wallStars } from "./Stars";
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
    [Level.exitPair]: "複数出口の使い切り禁止",
    [Level.twoEdgeCut]: "2辺カット", [Level.boardBalance]: "市松塗り", [Level.islandBalance]: "島の塗り分け", [Level.ab]: "AB原理",
    [Level.crossingTree]: "交差による全域木の辺数制限",
    [Level.spanningTree]: "全域木の本数制限",
    [Level.trial]: trialName(1, false), [Level.nestedTrial]: trialName(1, true),
};

function depthLabel(depth: number): string {
    return depth <= 1 ? "先読み" : trialName(depth, true);
}

export function ratingSummary(url: string, maxTrialDepth = 4, balance: BalanceOptions = {}) {
    const { steps, solved, solvedAt, result, comparison: c, white } =
        HashiBoard.analyzeDifficulty(url, { ...balance, cutPreview: "C", maxTrialDepth });
    // Workerからは再生に必要な値だけを渡す。仮定の生ログや証明木は転送しない。
    const history = steps.map((step, i) => {
        const shared = step.proofIndex !== undefined && step.proofIndex !== i;
        const score = shared ? 0 : step.level === Level.nestedTrial ? step.proof?.nestedScore
            : step.level === Level.trial ? step.proof?.weighted : step.cutScore ?? step.effort?.cost;
        const branch = step.history && trialHistory(step.history, step.proof);
        return {
            code: step.code, checked: step.checked, targets: step.targets, draws: step.draws,
            branch,
            name: techniqueLabel(step.code) + (step.ab?.crossing ? "（交差考慮）" : ""),
            stars: shared || score === undefined ? null
                : step.ab ? abStars(step.ab.kind, score, step.ab.crossing)
                : step.wallNonStandard !== undefined ? wallStars(score, step.wallNonStandard)
                : step.code === hbc.resultCode.rc1M00 && step.effort
                    ? chainStars(step.effort.hints.length, step.effort.adjusted.length)
                    : stepStars(step.level, score, step.code === hbc.resultCode.rc1G09),
            score: score ?? null, sharedWith: shared ? step.proofIndex : undefined,
        };
    });
    const rating = c ? puzzleStars(history) : null;
    const top = rating?.leaders[0].index ?? -1;
    const unique = steps.filter((s, i) => (s.proofIndex ?? i) === i);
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
        title = (deepest ? stage : "通常手筋") + "　" + c.score + "点";
        summary += "　" + stage + "までで完解";
        if (top >= 0) {
            const step = history[top];
            details.push("最難手（同点時は最初）　判定 " + (top + 1) + "手目　" +
                step.name);
        }
        details.push("★の整数部分は難易度1〜5、小数部分はその中での難しさです。問題の評価は表示補正前の上位3手を60%・25%・15%で平均し、最難手からの低下を最大0.4に抑えます。括弧内は最難手の点数です。");
        const scores = ["通常手筋の最高点 " + c.hardest];
        for (const d of depths) {
            const { max, sum } = totals.get(d)!;
            scores.push(depthLabel(d) + "の最高点 " + max + (d > 1 ? "（合計 " + sum + "）" : ""));
        }
        details.push(scores.join("　／　"));
    } else {
        summary += solved ? "　証明不足のため未採点" : "　" + techniqueLabel(result);
    }
    if (counts.length) details.push(counts.join("　／　"));
    if (c?.preview) details.push("C方式の試算では末端の辺を距離1とし、基本切断辺は距離、拡張切断辺は（距離＋1）×5点です。");
    details.push("初期盤面から独立に判定します。仮定深度 " + maxTrialDepth + "（" +
        (maxTrialDepth === 0 ? "仮定なし" : maxTrialDepth === 1 ? "先読みのみ" : depthLabel(maxTrialDepth) + "まで") +
        "）。単独の先読みだけ手順加重し、多段仮定は最終段も含めすべて×1です。手数は通常の解答履歴と異なる場合があります。同じ仮定の通知はまとめて1回と数えます。");
    return { history, top, rating, title, summary, details, warning: !c, preview: !!c?.preview };
}

export type RatingSummary = ReturnType<typeof ratingSummary>;
