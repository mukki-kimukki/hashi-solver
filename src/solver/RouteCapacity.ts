import { Direction } from "../common/Types";
import { bridgeIndices } from "./CutEdges";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import { indexCrossings, type Edge } from "./SpanningTree";

type Candidate = Edge & { limit: number };

// 2位置に各1本を使った後、数字kを満たせるかを上界だけで調べる。
// 同じ島内の追加橋や2本目も、数字を満たす候補には含める。
function conflicts(nums: readonly Num[], edges: Candidate[], incident: number[][]) {
    const blocked = edges.map(() => new Map<number, number>());
    const left = nums.map(n => n.getRemainSelf());
    const cost = (e: Edge, id: number) => +(e.a === id || e.b === id);
    function fits(k: number, i: number, j: number) {
        const x = edges[i], y = edges[j];
        const rest = (id: number) => left[id] - cost(x,id) - cost(y,id);
        let need = rest(k);
        if (need < 0) return false;
        for (const t of incident[k]) {
            if (x.crosses.includes(t) || y.crosses.includes(t)) continue;
            const e = edges[t];
            need -= Math.min(e.limit - +(t === i || t === j), rest(e.a === k ? e.b : e.a));
            if (need <= 0) return true;
        }
        return need <= 0;
    }
    for (const [k, ends] of incident.entries()) {
        if (!ends.length || nums[k].isWhite()) continue;
        // kの候補を横切る辺と、候補の端点を消費する辺だけが影響する。
        const related = new Set(ends);
        for (const t of ends) {
            const e = edges[t];
            for (const i of e.crosses) related.add(i);
            for (const i of incident[e.a === k ? e.b : e.a]) related.add(i);
        }
        for (const i of related) for (const j of related) {
            if (i >= j || blocked[i].has(j) || edges[i].crosses.includes(j)) continue;
            if (!fits(k,i,j)) {
                blocked[i].set(j,k);
                blocked[j].set(i,k);
            }
        }
    }
    return blocked;
}

// 必須の島だけを対象にする。白丸の0本を許可する場合は呼ばない。
export function routeCapacity(nums: readonly Num[]) {
    const island = nums.map(n => n.getParentIslandId());
    const roots = [...new Set(island)];
    if (roots.length < 2) return;
    const edges: Candidate[] = [];
    const incident = nums.map((): number[] => []);
    for (const n of nums) {
        const a = n.getId();
        for (const dir of [Direction.right, Direction.down] as const) {
            const b = n.getSurNumId()[dir];
            if (b === hbc.noNumId) continue;
            const limit = Math.min(n.getRemainSelf(), nums[b].getRemainSelf(),
                n.getRemain4way()[dir], nums[b].getRemain4way()[hbc.opposite[dir]]);
            if (limit <= 0) continue;
            incident[a].push(edges.length);
            incident[b].push(edges.length);
            edges.push({a,b,dir,limit,crosses:[]});
        }
    }
    indexCrossings(nums,edges);
    const blocked = conflicts(nums,edges,incident);
    const links = edges.map(e => ({a:island[e.a], b:island[e.b]}));
    const adj = nums.map((): number[] => []);
    links.forEach(({a,b},i) => {
        if (a === b) return;
        adj[a].push(i);
        adj[b].push(i);
    });
    const initial = bridgeIndices(adj,links,roots[0]);
    if (roots.some(a => !initial.order[a])) return;
    const ids = (i: number) => [edges[i].a,edges[i].b];

    // 出口が2つで同時使用できない島は通り道にならない。
    // この島を除いたとき初めて切断辺になる位置を確定する。
    for (const root of roots) {
        if (adj[root].length !== 2) continue;
        const [i,j] = adj[root], witness = blocked[i].get(j);
        if (witness === undefined) continue;
        const rest = adj.map(row => row.filter(t => t !== i && t !== j));
        const { required } = bridgeIndices(rest,links);
        for (const t of required) {
            if (initial.required.has(t)) continue;
            const checked = [...new Set([...ids(i),...ids(j),witness,...ids(t)])];
            return {edge:edges[t], checked, draw:true};
        }
    }

    // iを使うなら交差辺と本数不足を起こす相手を同時に除ける。
    // それでも全島に届くことが必要。実盤面の変更や仮定内の再求解は行わない。
    for (const [i, edge] of edges.entries()) {
        if (!blocked[i].size && !edge.crosses.length) continue;
        const seen = new Set([roots[0]]);
        const checked = new Set(ids(i));
        for (const a of seen) {
            for (const j of adj[a]) {
                const link = links[j], b = link.a === a ? link.b : link.a;
                if (blocked[i].has(j) || edge.crosses.includes(j)) continue;
                seen.add(b);
            }
        }
        if (seen.size === roots.length) continue;
        links.forEach(({a,b},j) => {
            if (seen.has(a) === seen.has(b)) return;
            for (const id of ids(j)) checked.add(id);
            const witness = blocked[i].get(j);
            if (witness !== undefined) checked.add(witness);
        });
        return {edge,checked:[...checked],draw:false};
    }
}
