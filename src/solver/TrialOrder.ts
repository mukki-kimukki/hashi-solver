import { Direction } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import { indexCrossings, type Edge } from "./SpanningTree";

export type TrialEdge = Pick<Edge, "a" | "b" | "dir">;
type OpenEdge = Edge & { capacity: number; hands: number };

function touches(edge: TrialEdge, id: number) {
    return edge.a === id || edge.b === id;
}

// 分断直後の両端で必須になる橋だけを見積もる。盤面・履歴・難易度の点数は変更しない。
function priority(ban: OpenEdge, edges: OpenEdge[], incident: OpenEdge[][],
    remaining: number[], previous?: TrialEdge) {
    const drawn = new Map<OpenEdge, number>();
    const used = new Map<number, number>();
    const affected = new Set([ban.a, ban.b]);
    const walls: OpenEdge[] = [];
    const left = (id: number) => remaining[id] - (used.get(id) ?? 0);
    let shortage = false;
    for (const id of [ban.a, ban.b]) {
        if (!Number.isFinite(remaining[id])) continue;
        const others = incident[id].filter(e => e !== ban);
        const slack = others.reduce((sum, e) => sum + e.capacity, 0) - remaining[id];
        if (slack < 0) {
            shortage = true;
            continue;
        }
        for (const edge of others) {
            const count = edge.capacity - slack;
            if (count <= 0) continue;
            drawn.set(edge, count);
            if (!edge.hands) walls.push(edge);
            for (const end of [edge.a, edge.b]) {
                used.set(end, (used.get(end) ?? 0) + count);
                affected.add(end);
            }
        }
    }

    // L字は同じ角で曲がる新規の2辺が、同一数字の縦横を遮る場合に限る。
    const blocked = new Set<OpenEdge>();
    const blockers = new Map<number, Set<OpenEdge>>();
    for (const wall of walls) for (const index of wall.crosses) {
        const edge = edges[index];
        if (edge === ban) continue;
        blocked.add(edge);
        for (const id of [edge.a, edge.b]) {
            affected.add(id);
            if (!blockers.has(id)) blockers.set(id, new Set());
            blockers.get(id)!.add(wall);
        }
    }
    let points = walls.length + 2 * blocked.size;
    const exhausted = new Set<OpenEdge>();
    for (const [id, count] of used) {
        if (count !== remaining[id]) continue;
        points += touches(ban, id) ? 2 : 3;
        for (const edge of incident[id]) {
            if (edge === ban || blocked.has(edge) || drawn.get(edge) === edge.capacity) continue;
            exhausted.add(edge);
            affected.add(edge.a);
            affected.add(edge.b);
        }
    }
    points += exhausted.size;
    for (const id of affected) {
        const need = left(id);
        if (!Number.isFinite(need)) continue;
        let available = 0;
        for (const edge of incident[id]) {
            if (edge === ban || blocked.has(edge)) continue;
            const other = edge.a === id ? edge.b : edge.a;
            available += Math.min(edge.capacity - (drawn.get(edge) ?? 0), left(other));
        }
        const slack = available - need;
        if (need < 0 || slack < 0) shortage = true;
        if (need <= 0 || slack > 1 || !blockers.has(id)) continue;
        const cuts = [...blockers.get(id)!];
        if (cuts.some(h => h.dir === Direction.right && cuts.some(v =>
            v.dir === Direction.down && (touches(v, h.a) || touches(v, h.b))))) {
            points += slack <= 0 ? 5 : 2;
        }
    }
    if (previous && ban.hands === 1 && touches(previous, ban.a) && touches(previous, ban.b)) points += 5;
    return { shortage, points };
}

// 本数不足を最優先し、同点では呼び出し側の順序を保つ。足切りや矛盾の判定は従来の探索に任せる。
export function orderTrials<T extends TrialEdge>(nums: readonly Num[], candidates: T[], previous?: TrialEdge): T[] {
    if (candidates.length < 2) return candidates;
    const remaining = nums.map(n => n.getRemainSelf());
    const incident = nums.map((): OpenEdge[] => []);
    const edges: OpenEdge[] = [];
    nums.forEach((n, a) => {
        for (const dir of [Direction.right, Direction.down] as const) {
            const b = n.getSurNumId()[dir];
            if (b === hbc.noNumId) continue;
            const capacity = Math.min(remaining[a], remaining[b], n.getRemain4way()[dir],
                nums[b].getRemain4way()[hbc.opposite[dir]]);
            if (capacity <= 0) continue;
            const edge = { a, b, dir, capacity, hands: n.getHands4way()[dir], crosses: [] };
            edges.push(edge);
            incident[a].push(edge);
            incident[b].push(edge);
        }
    });
    indexCrossings(nums, edges);
    return candidates.map(candidate => {
        const edge = incident[candidate.a].find(e => touches(e, candidate.b));
        const rank = edge ? priority(edge, edges, incident, remaining, previous) : { shortage: false, points: -1 };
        return { candidate, ...rank };
    }).sort((x, y) => Number(y.shortage) - Number(x.shortage) || y.points - x.points)
        .map(item => item.candidate);
}
