import { pair, type Reason } from "./Reason";
import { Direction } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { bridgeIndices } from "./CutEdges";
import type { Num } from "./Num";

interface TreeLimit {
    from: number;
    to: number;
    dir: Direction;
    max: 0 | 1;
}

// 確定橋を縮約した島が V 個なら、全体接続には最低 V−1 本が必要。
// 余剰が0なら、島内の橋も同じ2島を再びつなぐ橋も追加できない。
export function treeLimits(nums: readonly Num[]): TreeLimit[] {
    const islands = new Set<number>();
    let remaining = 0;
    for (const n of nums) {
        islands.add(n.getParentIslandId());
        remaining += n.getRemainSelf();
    }
    if (!remaining || remaining !== 2 * (islands.size - 1)) return [];

    const changes: TreeLimit[] = [];
    for (const n of nums) {
        if (!n.getRemainSelf()) continue;
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId) continue;
            const other = nums[to];
            const max = n.getParentIslandId() === other.getParentIslandId() ? 0 : 1;
            const limit = Math.min(n.getRemainSelf(), other.getRemainSelf(),
                n.getRemain4way()[dir], other.getRemain4way()[hbc.opposite[dir]]);
            if (limit > max) changes.push({ from: n.getId(), to, dir, max });
        }
    }
    return changes;
}

export type Edge = { a: number; b: number; dir: Direction; crosses: number[] };

export function indexCrossings(nums: readonly Num[], edges: Edge[]) {
    // 隣接するヒント間の開区間だけが交差する。端点の共有は許可する。
    const horizontal = new Map<string, number>();
    for (const dir of [Direction.right, Direction.down]) {
        edges.forEach((e, i) => {
            if (e.dir !== dir) return;
            const end = nums[e.b].getAddress();
            let {x, y} = nums[e.a].getAddress();
            while (true) {
                x += hbc.dirX[dir];
                y += hbc.dirY[dir];
                if (x === end.x && y === end.y) break;
                const key = x + "," + y;
                if (dir === Direction.right) horizontal.set(key, i);
                else {
                    const j = horizontal.get(key);
                    if (j !== undefined) {
                        edges[j].crosses.push(i);
                        e.crosses.push(j);
                    }
                }
            }
        });
    }
}

// 橋の候補位置を頂点、交差を辺とする横・縦の二部グラフ。
export function crossingChoices(edges: readonly Edge[]) {
    const mate = new Int32Array(edges.length).fill(-1);
    const prev = new Int32Array(edges.length);
    const seen = new Int32Array(edges.length).fill(-1);
    let matching = 0;
    // 横から交互路を探索し、未対応の縦に届いたら対応を反転する。
    for (let start = 0; start < edges.length; start++) {
        if (edges[start].dir !== Direction.right || !edges[start].crosses.length) continue;
        const queue = [start];
        search: for (let i = 0; i < queue.length; i++) {
            for (const v of edges[queue[i]].crosses) {
                if (seen[v] === start) continue;
                seen[v] = start;
                prev[v] = queue[i];
                if (mate[v] !== -1) {
                    queue.push(mate[v]);
                    continue;
                }
                let y = v;
                while (y !== -1) {
                    const x = prev[y];
                    const old = mate[x];
                    mate[x] = y;
                    mate[y] = x;
                    y = old;
                }
                matching++;
                break search;
            }
        }
    }
    // 最大数を残すには未対応の位置は全て必須、対応した各組は片方だけ必須。
    const required = new Set<number>();
    const forbidden = new Set<number>();
    mate.forEach((m, i) => { if (m === -1) required.add(i); });
    // Setの走査中に追加した必須位置からも伝播する。
    for (const i of required) {
        for (const j of edges[i].crosses) {
            forbidden.add(j);
            required.add(mate[j]);
        }
    }
    return { matching, required, forbidden, mate };
}

// 確定島を縮約し、交差のない候補だけのグラフで独立閉路数と切断辺を求める。
// 同じ島同士を結ぶ別の候補位置は平行辺として残す。
export function nonCrossingForest(islands: readonly number[], edges: readonly Edge[]) {
    const adj = islands.map((): number[] => []);
    let count = 0;
    const contracted = edges.map((e, i) => {
        const a = islands[e.a], b = islands[e.b];
        if (!e.crosses.length) {
            adj[a].push(i);
            adj[b].push(i);
            count++;
        }
        return {a, b};
    });
    const { required, treeEdges } = bridgeIndices(adj, contracted);
    return { cycles: count - treeEdges, bridges: required };
}

export function crossingTree(nums: readonly Num[]) {
    const needed = new Set(nums.map(n => n.getParentIslandId())).size - 1;
    if (needed <= 0) return;
    const edges: Edge[] = [];
    for (const n of nums) {
        if (!n.getRemainSelf()) continue;
        for (const dir of [Direction.right, Direction.down] as const) {
            const b = n.getSurNumId()[dir];
            if (b === hbc.noNumId || !n.getRemain4way()[dir]) continue;
            const other = nums[b];
            if (n.getParentIslandId() === other.getParentIslandId() ||
                !other.getRemainSelf() || !other.getRemain4way()[hbc.opposite[dir]]) continue;
            edges.push({a: n.getId(), b, dir, crosses: []});
        }
    }
    if (edges.length <= needed) return;
    indexCrossings(nums, edges);
    const { matching, required, mate } = crossingChoices(edges);
    const surplus = edges.length - matching - needed;
    if (surplus < 0 || matching === 0) return;
    const islands = nums.map(n => n.getParentIslandId());
    const { cycles, bridges } = nonCrossingForest(islands, edges);
    if (surplus !== cycles) return;
    // 非交差辺は全て選ぶ必要はない。閉路に含まれない辺だけが必須。
    const forced = edges.filter((e, i) => e.crosses.length ? required.has(i) : bridges.has(i));
    if (!forced.length) return;
    const left = nums.map(n => n.getRemainSelf());
    for (const {a,b} of forced) {
        if (--left[a] < 0 || --left[b] < 0) return;
    }
    const intersections = edges.flatMap((e,i) => mate[i] >= 0 && e.dir === Direction.right
        ? [[edges[mate[i]].a,e.a] as const] : []);
    const reasons: Reason[] = [
        {kind:"islands", values:[needed+1], blue:[...new Set(islands)]},
        {kind:"positions", values:[edges.length], candidates:edges.map(pair)},
        {kind:"crossings", values:[edges.length,matching], intersections, candidates:edges.filter((_,i) => mate[i] >= 0).map(pair)},
    ];
    const ring = edges.filter((e,i) => !e.crosses.length && !bridges.has(i));
    if (cycles) reasons.push({kind:"cycles", values:[cycles], blocked:ring.map(pair)});
    reasons.push({kind:"tight", values:[edges.length,matching,cycles], candidates:edges.map(pair), blocked:ring.map(pair)},
        {kind:"required", values:[forced.length], forced:forced.map(pair)});
    return { edges: forced, cycles, reasons };
}
