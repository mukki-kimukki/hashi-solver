import { Directions, N4way } from "../common/Types";
import { Num } from "./Num";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { ResultLog } from "./ResultLog";

export function hintCost(nums: readonly Num[], ids: readonly number[]) {
    const hints = [...new Set(ids)];
    const adjusted = hints.filter(id => !nums[id].isWhite() && nums[id].getOriginalNumber() !== nums[id].getRemainSelf());
    return { hints, adjusted, cost: hints.length + adjusted.length };
}

// 島の構成・矛盾判定には全員を残し、採点だけ未完成の数字に限定する。
export function islandCost(nums: readonly Num[], members: readonly number[]) {
    return hintCost(nums, members.filter(id => nums[id].getRemainSelf() > 0));
}

// 数字の値を使わず、位置・既存橋数だけで説明できる方向を探す。
// 各方向の隣の数字を無視する全16通りから、同じ橋を保証できる最小の根拠を選ぶ。
export function localCost(nums: readonly Num[], id: number, draw: N4way, code: string, scoring: "standard" | "basic" = "standard") {
    const num = nums[id];
    const neighbors = num.getSurNumId();
    const candidates = Directions.filter(dir => neighbors[dir] !== hbc.noNumId);
    let best = hintCost(nums, [id, ...candidates.map(dir => neighbors[dir])]);
    for (let mask = 0; mask < 1 << candidates.length; mask++) {
        const keep = candidates.filter((_, i) => mask & (1 << i));
        const cost = hintCost(nums, [id, ...keep.map(dir => neighbors[dir])]);
        if (cost.hints.length > best.hints.length ||
            (cost.hints.length === best.hints.length && cost.cost >= best.cost)) continue;
        const copy = num.clone(hbc.rootDepth);
        for (const dir of candidates) {
            if (!keep.includes(dir)) copy.relaxNeighbor(dir);
        }
        const limits = copy.getRemain4way();
        const slack = limits.reduce((sum, n) => sum + n, 0) - copy.getRemainSelf();
        const byCapacity = draw.every((n, i) => n <= Math.max(0, limits[i] - slack));
        if (!byCapacity) {
            const [[forced, code]] = copy.previewLogics();
            if (!code.startsWith(hbc.resultKind.draw) || draw.some((n, i) => n > forced[i])) continue;
        }
        best = cost;
    }
    // 使い切りは根拠の情報を残し、残り本数や隣接数字の数によらず1点とする。
    if (code === hbc.resultCode.rc1X01) return { ...best, cost: 1 };
    // 本線の基本手筋だけ、根拠の選択後に未完成の隣の読み替えを加点する。
    // adjusted は起点・完成数字を含む元の記録を保持する。
    if (scoring === "basic") {
        const changes = best.adjusted.filter(i => i !== id && nums[i].getRemainSelf() > 0);
        return { ...best, cost: best.hints.length + 2 * changes.length };
    }
    return best;
}

export type TrialProof = {
    assumption: string; origin: number; hands: number[][]; direction: N4way;
    terminal: string; target: number | null; witness: number[];
    notifications?: number[]; remain?: number;
    steps: ProofStep[]; removed: { index: number; code: string }[];
} & (ReturnType<typeof scoreProof> & { nestedScore?: never } |
    { counts: ReturnType<typeof nestedCounts>; nestedScore: number; weighted?: never; product?: never });

export type ProofStep = ReturnType<typeof hintCost> & {
    inner?: TrialProof; index: number; code: string; targets: readonly number[]; draw: N4way;
};

export function scoreProof(steps: readonly ProofStep[]): { product: string; weighted: number } {
    // JSONで正確に出力できるよう積を十進文字列にする。
    const product = steps.reduce((p, s) => p * BigInt(s.cost), 1n);
    const weighted = steps.reduce((sum, s, i) => sum + (i + 1) * s.cost, 0);
    return { product: product.toString(), weighted };
}

export function reduceSteps(logs: ResultLog[], replay: (indices: number[]) => ProofStep[] | null, fixed?: number[]) {
    let kept = fixed ?? logs.map((_, i) => i);
    let steps = replay(kept);
    if (!steps) return null;
    // 省略後も同じ結論（矛盾または島の唯一の出口）が再現し、残った手がすべて合法であることを検証する。
    // 後の削除で不要になる手があるため、不動点まで繰り返す。

    // 外側の手を省く試行中は、縮約済みの内側を現在盤面から再検証する。
    while (!fixed) {
        let changed = false;
        for (const index of [...kept].reverse()) {
            const trial = kept.filter(i => i !== index);
            const candidate = replay(trial);
            if (candidate) {
                steps = candidate;
                kept = trial;
                changed = true;
            }
        }
        if (!changed) break;
    }
    const removed = logs.flatMap((log, i) => kept.includes(i) ? [] : [{ index: i, code: log.getResultCode() }]);
    return { steps, removed };
}

// 一段仮定の公開関数では従来どおり両方式の得点を返す。
export function reduceProof(logs: ResultLog[], replay: (indices: number[]) => ProofStep[] | null) {
    const reduced = reduceSteps(logs, replay);
    return reduced && { ...reduced, ...scoreProof(reduced.steps) };
}

// 外側には内側の結論を各1手含める。仮定の開始・破綻はどちらの階層でも除く。
export function nestedCounts(logs: ResultLog[], steps: ProofStep[]) {
    const branches = logs.flatMap(log => log.getBranches());
    const inner = steps.flatMap(step => step.inner ? [step.inner] : []);
    const before = branches.reduce((sum, branch) => {
        const last = branch.logs.at(-1)?.getResultCode();
        return sum + branch.logs.length - 1 - Number(last?.startsWith(hbc.resultKind.contradiction));
    }, 0);
    return {
        before: { outer: logs.length, trials: branches.length, inner: before },
        after: { outer: steps.length, trials: inner.length, inner: inner.reduce((sum, p) => sum + p.steps.length, 0) },
    };
}
