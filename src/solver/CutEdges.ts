import { Direction } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { Num } from "./Num";

interface Candidate {
    from: number;
    to: number;
    dir: Direction;
    a: number;
    b: number;
}

export type CutMode = "basic" | "extended";

// 基本では元の①だけを末端扱いする。拡張では確定橋でつながる島全体の
// 残りが1本なら通過できない。完成数字はどちらでも新しい橋を受け取れない。
export function cutEdges(nums: readonly Num[], mode: CutMode = "extended"): Candidate[] {
    return findCuts(nums, mode).cuts;
}

function findCuts(nums: readonly Num[], mode: CutMode) {
    const budget = new Int32Array(nums.length);
    for (const n of nums) {
        if (mode === "basic" && n.getOriginalNumber() === 1) continue;
        budget[n.getParentIslandId()] += n.getRemainSelf();
    }
    const minimum = mode === "basic" ? 1 : 2;
    const start = budget.findIndex(n => n >= minimum);
    if (start < 0) return { cuts: [], edges: [] };

    const adj = Array.from(nums, () => [] as number[]);
    const edges: Candidate[] = [];
    for (const n of nums) {
        const a = n.getParentIslandId();
        if (budget[a] < minimum || !n.getRemainSelf()) continue;
        for (const dir of [Direction.right, Direction.down] as const) {
            const to = n.getSurNumId()[dir];
            if (to === hbc.noNumId || n.getRemain4way()[dir] <= 0) continue;
            const other = nums[to], b = other.getParentIslandId();
            if (a === b || budget[b] < minimum || !other.getRemainSelf() ||
                other.getRemain4way()[hbc.opposite[dir]] <= 0) continue;
            adj[a].push(edges.length);
            adj[b].push(edges.length);
            edges.push({ from: n.getId(), to, dir, a, b });
        }
    }

    // 反復DFS。親へ戻る辺も、親に入った辺と別の候補なら迂回路になる。
    const order = new Int32Array(nums.length), low = new Int32Array(nums.length);
    const stack = [{ id: start, parentEdge: -1, next: 0 }];
    const required = new Set<number>();
    let time = 1;
    order[start] = low[start] = time;
    while (stack.length) {
        const frame = stack[stack.length - 1];
        const { id, parentEdge } = frame;
        if (frame.next < adj[id].length) {
            const index = adj[id][frame.next++];
            if (index === parentEdge) continue;
            const edge = edges[index];
            const next = edge.a === id ? edge.b : edge.a;
            if (order[next]) {
                low[id] = Math.min(low[id], order[next]);
            } else {
                order[next] = low[next] = ++time;
                stack.push({ id: next, parentEdge: index, next: 0 });
            }
        } else {
            stack.pop();
            if (!stack.length) break;
            const parent = stack[stack.length - 1].id;
            if (low[id] > order[parent]) required.add(parentEdge);
            low[parent] = Math.min(low[parent], low[id]);
        }
    }
    // 既に分断した盤面から橋を確定しない。結果は数字ID順、右→下。
    if (budget.some((n, i) => n >= minimum && !order[i])) return { cuts: [], edges: [] };
    return { cuts: edges.filter((_, i) => required.has(i)), edges };
}

// C方式の試算のみ。切断辺以外を縮約した木で、葉に接する辺を距離1とする。
export function firstCutDistance(nums: readonly Num[], mode: CutMode): number {
    const { cuts, edges } = findCuts(nums, mode);
    if (!cuts.length) throw new Error("切断辺を再現できません");
    const bridges = new Set(cuts);
    const parent = nums.map((_, i) => i);
    function root(i: number) {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    }
    for (const edge of edges) {
        if (!bridges.has(edge)) parent[root(edge.a)] = root(edge.b);
    }
    const tree = nums.map(() => [] as number[]);
    for (const edge of cuts) {
        const a = root(edge.a), b = root(edge.b);
        tree[a].push(b);
        tree[b].push(a);
    }
    const queue = [root(cuts[0].a), root(cuts[0].b)];
    const depth = new Int32Array(nums.length);
    depth[queue[0]] = depth[queue[1]] = 1;
    for (const id of queue) {
        if (tree[id].length === 1) return depth[id];
        for (const next of tree[id]) {
            if (depth[next]) continue;
            depth[next] = depth[id] + 1;
            queue.push(next);
        }
    }
    throw new Error("切断辺の木に末端がありません");
}
