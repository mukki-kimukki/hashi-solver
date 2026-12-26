import type { AnalysisStep } from "./StepEffort";
import { basePoints, requiresCutScore, scoreTechniques, sharesProof } from "./TechniqueScoring";
import { Level } from "./TechniqueStages";

export const ratingModes = ["technique", "lookahead"] as const;
export type RatingMode = typeof ratingModes[number];

interface RatedStep {
    stars: number | null;
    score: number | null;
}

// 探索負荷は問題の下限にだけ反映する。個々の手の順位・点数は保持する。
export function searchFloor(load: number): number {
    return Math.min(3.1, 1 + 0.4 * Math.log2(1 + load));
}

// 一段先読みの問題全体で一度だけ補正。手数は証明点に織り込み済み。
export function lookaheadAdjustment(hintCount: number, proofHints: readonly number[]) {
    const total = proofHints.reduce((sum,n) => sum + n, 0);
    const delta = proofHints.length ? Math.min(0.1, (hintCount + total - 100) / 1000) : 0;
    return { hintCount, proofHints, total, delta };
}

export function puzzleStars(history: readonly RatedStep[]) {
    // 連鎖と先読みも同じ内部評価で比較し、同点なら素点、次に手順順。
    const leaders = history.flatMap(({stars, score}, index) =>
        stars === null || score === null ? [] : [{ index, stars, score }]
    ).sort((a, b) => b.stars - a.stars || b.score - a.score || a.index - b.index).slice(0, 3);
    if (!leaders.length) return null;
    // 3手に満たない場合は試算と同じく最後の実在手に残りの重みをまとめる。
    const [first, second = first, third = second] = leaders;
    const mean = first.stars * 0.6 + second.stars * 0.25 + third.stars * 0.15;
    return { stars: Math.max(first.stars - 0.4, mean), score: first.score, leaders };
}

// 現行の比較用素点。継承後の表示点や問題全体の補正とは分けて保持する。
export function compareScores(steps: readonly AnalysisStep[], solved: boolean) {
    if (!solved) return null;
    const cuts = steps.filter(requiresCutScore);
    const trials = steps.filter((s,i) => s.level >= Level.trial && !sharesProof(s,i));
    if (cuts.some(s => s.cutScore === undefined) || trials.some(s => basePoints(s) === undefined)) return null;
    const hardest = Math.max(0,...steps.filter(s => s.level < Level.trial).map(s => basePoints(s) ?? 0));
    const singles = trials.filter(s => s.level === Level.trial);
    const nested = trials.filter(s => s.level === Level.nestedTrial).map(s => s.proof?.nestedScore ?? 0);
    const nestedMax = Math.max(0,...nested);
    const nestedTotal = nested.reduce((sum,n) => sum+n,0);
    const weighted = Math.max(0,...singles.map(s => s.proof?.weighted ?? 0));
    return {
        ...(cuts.length ? {preview:"C" as const} : {}),
        tier:nested.length ? "nestedTrial" : trials.length ? "trial" : "normal",
        hardest,
        product:singles.reduce((max,s) => {
            const product = BigInt(s.proof?.product ?? "0");
            return product > max ? product : max;
        },0n).toString(),
        weighted,
        ...(nested.length ? {nestedMax,nestedTotal} : {}),
        score:nested.length ? nestedMax : trials.length ? weighted : hardest,
    };
}

interface Analysis {
    steps: readonly AnalysisStep[];
    hintCount: number;
    comparison: ReturnType<typeof compareScores>;
}

// 表示用の履歴を作らず、同じ求解結果から何度でも集計できる。
export function ratePuzzle({steps,hintCount,comparison}: Analysis, mode: RatingMode) {
    const {scores,guarantee} = scoreTechniques(steps);
    const base = comparison ? puzzleStars(scores) : null;
    const load = steps.reduce((sum,s) => sum + (s.search?.points ?? 0),0);
    const floor = searchFloor(load);
    // 同じ仮定からの複数通知は1回。同一証明では起点と縮約後の根拠を重複なしで数える。
    const proofHints = mode === "lookahead" && comparison?.tier === "trial" ? steps.flatMap((s,i) =>
        s.proof && !sharesProof(s,i) ? [new Set([s.proof.origin, ...s.proof.steps.flatMap(row => row.hints)]).size] : []
    ) : [];
    const adjustment = lookaheadAdjustment(hintCount, proofHints);
    const techniqueFloor = guarantee ? 4.5 : 0; // 表示★5.0
    const rating = base && { ...base, techniqueFloor,
        stars: Math.min(5, Math.max(base.stars + adjustment.delta, floor, techniqueFloor)),
        baseStars:base.stars, load, floor, adjustment };
    const top = rating?.leaders[0].index ?? -1;
    return {scores,guarantee,rating,top};
}

interface HistoryEntry extends RatedStep {
    branch?: {depth:number};
    sharedWith?: number;
}

// 表示する仮定段数には縮約で除外した分岐も含める。
export function usageStats(steps: readonly AnalysisStep[], history: readonly HistoryEntry[]) {
    const levelCounts = new Map<Level,number>();
    for (const step of steps) {
        if (step.level < Level.trial) levelCounts.set(step.level,(levelCounts.get(step.level) ?? 0) + 1);
    }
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
    const hardest = Math.max(0,...history.map((s,i) => steps[i].level < Level.trial ? s.score ?? 0 : 0));
    return {levelCounts,totals,depths,hardest};
}
