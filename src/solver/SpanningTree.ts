import { pair, type Reason } from "./Reason";
import { Direction, Directions } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { edge } from "./ColorBalance";
import { bridgeIndices, externalCapacity } from "./CutEdges";
import type { Num } from "./Num";

interface TreeLimit {
    from: number;
    to: number;
    dir: Direction;
    max: 0 | 1;
}

// 島外への候補を上限まで使っても足りない分は、必ず同じ島で消費する。
function internalReserve(nums: readonly Num[], surplus: number) {
    const need = nums.map(n => Math.max(0, n.getRemainSelf() - externalCapacity(nums,n)));
    const groups = new Map<number,number[]>();
    for (const [id,d] of need.entries()) {
        if (!d) continue;
        const root = nums[id].getParentIslandId();
        if (!groups.has(root)) groups.set(root,[]);
        groups.get(root)!.push(id);
    }
    let total = 0;
    const reasons: Reason[] = [];
    for (const [root,ids] of groups) {
        let sum = 0, largest = 0, shared = 0;
        const candidates: [number,number][] = [];
        for (const id of ids) {
            sum += need[id];
            largest = Math.max(largest,need[id]);
            const n = nums[id];
            Directions.forEach(dir => {
                const to = n.getSurNumId()[dir];
                if (to === hbc.noNumId || nums[to].getParentIslandId() !== root || (need[to] && to < id)) return;
                const {limit} = edge(nums,id,dir);
                if (!limit) return;
                candidates.push([id,to]);
                shared += Math.min(limit,need[id],need[to]);
            });
        }
        // 1本で満たせるのは各端点で1ずつ。両端の不足が重なる分は過大に数えない。
        const minimum = Math.max(largest, Math.ceil(sum/2), sum-shared);
        total += minimum;
        if (total > surplus) return;
        reasons.push({kind:"treeReserve",values:[sum,largest,shared,minimum],blue:ids,candidates});
    }
    if (total === surplus) return {need,reasons};
}

// 確定橋を縮約した島が V 個なら、全体接続には最低 V−1 本が必要。
export function treePlan(nums: readonly Num[], allowReserve = true) {
    const roots = [...new Set(nums.map(n => n.getParentIslandId()))];
    const remaining = nums.reduce((sum,n) => sum+n.getRemainSelf(),0);
    const surplus = remaining/2 - (roots.length-1);
    if (!remaining || !Number.isInteger(surplus) || surplus < 0) return;
    const reserve = surplus && allowReserve ? internalReserve(nums,surplus) : undefined;
    if (surplus && !reserve) return;

    const changes: TreeLimit[] = [];
    for (const n of nums) {
        if (!n.getRemainSelf()) continue;
        const from = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId) continue;
            const internal = n.getParentIslandId() === nums[to].getParentIslandId();
            // 不足を満たす候補のどれを使うかは決めない。
            if (internal && reserve && (reserve.need[from] || reserve.need[to])) continue;
            const max = internal ? 0 : 1;
            if (edge(nums,from,dir).limit > max) changes.push({from,to,dir,max});
        }
    }
    if (!changes.length) return;
    return {changes,roots,remaining,reserve};
}

export function treeLimits(nums: readonly Num[]): TreeLimit[] {
    return treePlan(nums)?.changes ?? [];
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
