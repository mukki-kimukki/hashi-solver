import { Direction, Directions, N4way } from "../common/Types";
import { edge, Move, regionBalance } from "./ColorBalance";
import type { BalanceOptions } from "./Difficulty";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import { diagonalAB } from "./DiagonalAB";
import { wideBalance } from "./WideBalance";
import { abEnabled, type ABKind } from "./TechniqueStages";

export { abEnabled, type ABKind };
type Colors = ReadonlyMap<number, number>;

// 同じ段で加わる数字同士の隣接も調べ、両色に所属する数字が出た段は丸ごと捨てる。
function expand(adj: N4way[], colors: Colors, sources: Iterable<number>, dirs: readonly Direction[]): Colors | undefined {
    const next = new Map(colors);
    for (const id of sources) {
        const color = 1 - colors.get(id)!;
        for (const dir of dirs) {
            const to = adj[id][dir];
            if (to < 0 || colors.has(to)) continue;
            if (adj[to].some(k => next.get(k) === color)) return;
            next.set(to, color);
        }
    }
    if (next.size > colors.size) return next;
}

export function abAdjacency(nums: readonly Num[]) {
    return nums.map(n => hbc.byDirection(dir => {
        if (!n.getRemain4way()[dir]) return -1;
        const e = edge(nums, n.getId(), dir);
        return e.limit ? e.to : -1;
    }));
}

export function abBalance(nums: readonly Num[], options: BalanceOptions = {}): (Move & { kind: ABKind }) | undefined {
    if (!abEnabled(options)) return;
    const all = abAdjacency(nums);
    // 白丸は塗り分ける領域に含めない。外向きの候補として regionBalance で数える。
    const adj = nums.some(n => n.isWhite()) ? all.map((row,id) =>
        hbc.byDirection(dir => nums[id].isWhite() || nums[row[dir]]?.isWhite() ? -1 : row[dir])) : all;
    const rectangles: Colors[] = [];
    // 左上から右・下・左・上と一周する候補辺の閉路だけを一度ずつ拾う。
    for (const n of nums) {
        const a = n.getId(), b = adj[a][Direction.right];
        if (b < 0) continue;
        const c = adj[b][Direction.down];
        if (c < 0) continue;
        const d = adj[c][Direction.left];
        if (d < 0 || adj[d][Direction.up] !== a) continue;
        const rect = new Map([[a, 0], [b, 1], [c, 0], [d, 1]]);
        const diff = n.getRemainSelf() + nums[c].getRemainSelf() - nums[b].getRemainSelf() - nums[d].getRemainSelf();
        const kind = diff === 0 ? "basicAB" : "extendedAB";
        if (options[kind] !== false) {
            const move = regionBalance(nums, rect);
            if (move) return { ...move, kind };
        }
        rectangles.push(rect);
    }
    if (options.localAB === false) return;

    // 角の外隣をまとめて取り込む形と、一辺から同方向に一層ずつ広げる形。
    // 小さい領域から試し、別の長方形から同じ領域に達しても再判定しない。
    const seen = new Set<string>();
    const regions: Colors[] = [];
    function add(colors: Colors) {
        const key = [...colors.keys()].sort((a, b) => a - b).join(",");
        if (seen.has(key)) return;
        seen.add(key);
        regions.push(colors);
    }
    for (const rect of rectangles) {
        for (const id of rect.keys()) {
            const corner = expand(adj, rect, [id], Directions);
            if (corner) add(corner);
        }
        for (const dir of Directions) {
            let layer: Colors | undefined = rect;
            while ((layer = expand(adj, layer, layer.keys(), [dir]))) add(layer);
        }
    }
    regions.sort((a, b) => a.size - b.size);
    for (const region of regions) {
        const move = regionBalance(nums, region);
        if (move) return { ...move, kind: "localAB" };
    }
    if (options.diagonalAB !== false) {
        const graph = diagonalAB(nums, all, [...rectangles,...regions]);
        const move = graph?.move() ?? (options.distributions !== false ? graph?.distributions()?.move() : undefined);
        if (move) return { ...move, kind:"localAB" };
    }
    if (options.wideAB === false) return;
    return wideBalance(nums, all, options.crossingChain !== false);
}
