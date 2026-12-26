import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { N4way } from "../common/Types";
import { Num } from "./Num";
import { isFalseIsolation } from "./CutEdges";

export const Level = {
    capacity: 1, basicCutEdge: 1.5, local: 2, island: 3, chain: 4, wall: 4.25, cutEdge: 4.5, cutEnd: 4.625, parity: 4.75, exitPair: 4.76, singleGate: 4.77, twoEdgeCut: 4.775,
    oneEdgeCut: 4.79, routeCapacity: 4.795, boardBalance: 4.8, islandBalance: 4.9, ab: 4.95, spanningTree: 4.975, crossingTree: 4.99, trial: 5, nestedTrial: 6,
} as const;
export type Level = typeof Level[keyof typeof Level];
type Code = typeof hbc.resultCode[keyof typeof hbc.resultCode];
type LocalCode = Extract<Code, `1${number}` | "1X01" | "1B00">;

export interface BalanceOptions {
    allowZeroWhite?: boolean;
    deadEndPairs?: boolean;
    singleEndPairs?: boolean;
    spanningTree?: boolean;
    crossingTree?: boolean;
    shortChainEnds?: boolean;
    cutEnds?: boolean;
    oneEdgeCut?: boolean;
    routeCapacity?: boolean;
    extendedRouteCapacity?: boolean;
    exitPairs?: boolean;
    singleGate?: boolean;
    twoEdgeCut?: boolean;
    boardBalance?: boolean;
    islandBalance?: boolean;
    basicAB?: boolean;
    extendedAB?: boolean;
    localAB?: boolean;
    wideAB?: boolean;
    crossingChain?: boolean;
}

export interface RatingOptions extends BalanceOptions {
    maxLevel?: Level;
    // 先読みを含む探索の上限。0なら仮定なし。
    maxTrialDepth?: number;
    cutEdges?: boolean;
    wallPinch?: boolean;
    parityChains?: boolean;
    cutPreview?: "C";
    // 数字手筋の段階を比較するための仮設定。島以降は依存関係順に実行する。
    levels?: Partial<Record<LocalCode, typeof Level.capacity | typeof Level.local>>;
    order?: "ascending" | "descending";
}

export interface Candidate {
    id: number;
    code: string;
    level: Level;
    draw: N4way;
}

const rc = hbc.resultCode;
const simple = new Set<string>([
    rc.rc1X01, rc.rc1B00, rc.rc1101, rc.rc1301, rc.rc1501, rc.rc1701,
    rc.rc1211, rc.rc12111, rc.rc12112, rc.rc1311, rc.rc13111, rc.rc13112,
    rc.rc1411, rc.rc1511, rc.rc15111, rc.rc15112, rc.rc1611,
]);

function localLevel(code: string, options: RatingOptions): Level {
    return options.levels?.[code as LocalCode] ??
        (simple.has(code) ? Level.capacity : Level.local);
}

// 一つの数字が複数の理由で進むときは、現在使える最も易しい理由を返す。
function inspect(nums: readonly Num[], id: number, options: RatingOptions) {
    const num = nums[id];
    const remaining = num.getRemainSelf();
    if (!remaining) return {};
    const [[draw, code]] = num.previewLogics();
    if (isFalseIsolation(nums, id, code)) return {};
    if (code.startsWith(hbc.resultKind.contradiction)) return { error: code };
    if (!code.startsWith(hbc.resultKind.draw)) return {};

    const level = localLevel(code, options);
    const basic = localLevel(rc.rc1B00, options);
    if (level > basic) {
        const limits = num.getRemain4way();
        const slack = limits.reduce((a, b) => a + b, 0) - remaining;
        // 余裕が1本なら、上限2の各方向には最低1本が必要。
        if (slack === 1) {
            const minimum = hbc.drawWhere(dir => limits[dir] > slack);
            if (minimum.some(Boolean) && minimum.some((n, i) => n < draw[i])) {
                return { draw: minimum, code: rc.rc1B00, level: basic };
            }
        }
    }
    return { draw, code, level };
}

// 白丸を0本にできるとき、または全島接続後は本数だけで保証できる手に限る。
export function byCapacity(num: Num, draw: N4way) {
    const limits = num.getRemain4way();
    const slack = limits.reduce((sum,v) => sum + v,0) - num.getRemainSelf();
    return draw.every((v,i) => v <= Math.max(0,limits[i]-slack));
}

export interface SearchCost {
    candidates: number;
    already: boolean;
    points: number;
}

// 難易度履歴の本線だけで使用。探索キューには触れず、適用直前の盤面を読む。
export class SearchLoad {
    private previous?: { nums: readonly Num[]; nearby: Set<number>; capacityOnly: boolean };

    constructor(private readonly options: RatingOptions, private readonly white: boolean) {}

    record(nums: readonly Num[], level: Level, id: number, draw: N4way, code: string): SearchCost | undefined {
        const prev = this.previous;
        if (level !== Level.capacity && level !== Level.local) {
            this.previous = undefined;
            return;
        }
        const capacityOnly = this.white && (!!this.options.allowZeroWhite ||
            nums.every(n => n.getParentIslandId() === nums[0].getParentIslandId()));
        const ends = [id, ...nums[id].getSurNumId().filter((_,d) => draw[d] > 0)];
        const nearby = new Set(ends);
        for (const end of ends) for (const n of nums[end].getSurNumId()) {
            if (n !== hbc.noNumId) nearby.add(n);
        }
        this.previous = { nums, nearby, capacityOnly };
        // 使い切りも次の探索の起点にはなる。
        if (!prev || code === rc.rc1X01 || prev.nearby.has(id)) return;

        let candidates = 0;
        for (const n of nums) {
            const i = n.getId();
            const c = inspect(nums, i, this.options);
            if (!c.draw || c.level !== level || (capacityOnly && !byCapacity(n,c.draw))) continue;
            if (prev.nearby.has(i)) return;
            candidates++;
        }
        if (!candidates) return;
        const old = inspect(prev.nums, id, this.options);
        const prior = old.draw;
        const already = !!prior && (!prev.capacityOnly ||
            (old.level === Level.capacity && byCapacity(prev.nums[id],prior))) &&
            draw.every((v,d) => v <= prior[d]);
        const points = candidates === 1 ? (already ? 5 : 4) : candidates <= 3 ? 2 : 1;
        return { candidates, already, points };
    }
}

/** キューに保存するのは数字IDだけ。レベル上限で保留中のIDも残す。 */
export class CandidateQueue {
    private readonly buckets = new Map<Level, Set<number>>();
    private readonly dirty: Set<number>;

    constructor(private readonly nums: readonly Num[], private readonly options: RatingOptions) {
        this.dirty = new Set(nums.map(n => n.getId()));
    }

    invalidate(ids: readonly number[]) {
        for (const id of ids) this.dirty.add(id);
    }

    take(max: Level): { error?: string; next?: Candidate } {
        for (const id of this.dirty) {
            for (const bucket of this.buckets.values()) bucket.delete(id);
            const { error, level } = inspect(this.nums, id, this.options);
            if (error) return { error };
            if (level === undefined) continue;
            if (!this.buckets.has(level)) this.buckets.set(level, new Set());
            this.buckets.get(level)!.add(id);
        }
        this.dirty.clear();

        for (const level of [Level.capacity, Level.local]) {
            if (level > max) break;
            const bucket = this.buckets.get(level);
            if (!bucket?.size) continue;
            const compare = this.options.order === "descending" ? Math.max : Math.min;
            const id = [...bucket].reduce((a, b) => compare(a, b));
            bucket.delete(id);
            const current = inspect(this.nums, id, this.options);
            if (current.error) return { error: current.error };
            if (current.level !== level) throw new Error("Missing invalidation for " + id);
            return { next: { id, level, code: current.code!, draw: current.draw! } };
        }
        return {};
    }
}
