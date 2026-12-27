import type { Pair, Reason } from "./Reason";
import { Direction, Directions } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";

interface Range { min: number; max: number }
interface Edge { from: number; to: number; dir: Direction; limit: number }
export interface Move extends Edge, Range { checked: number[]; crossing?: boolean; reasons?: Reason[] }

export function edge(nums: readonly Num[], from: number, dir: Direction): Edge {
    const to = nums[from].getSurNumId()[dir];
    const limit = Math.min(nums[from].getRemain4way()[dir], nums[to].getRemain4way()[hbc.opposite[dir]],
        nums[from].getRemainSelf(), nums[to].getRemainSelf());
    return { from, to, dir, limit };
}

// 黒合計 − 白合計 = diff。片方の上下限から反対色の範囲も絞れる。
function balance(black: Range, white: Range, diff: number): [Range, Range] | undefined {
    const min = Math.max(black.min, white.min + diff);
    const max = Math.min(black.max, white.max + diff);
    if (min > max || !Number.isInteger(diff)) return;
    return [{ min, max }, { min: min - diff, max: max - diff }];
}

function capacity(edges: Edge[]): number {
    return edges.reduce((sum, e) => sum + e.limit, 0);
}

// ほかの辺を全て使っても不足する分は、この辺に必要。
function* restrict(edges: Edge[], total: Range, checked: number[]): Generator<Move> {
    const slack = capacity(edges) - total.min;
    if (slack < 0 || total.max < total.min) return;
    for (const e of edges) {
        const min = Math.max(0, e.limit - slack);
        const max = Math.min(e.limit, total.max);
        if (min > 0 || max < e.limit) yield { ...e, min, max, checked };
    }
}

function gcd(a: number, b: number): number {
    while (b) [a, b] = [b, a % b];
    return a;
}

/** A: 市松塗り。等間隔の配置では、空いた格子点を詰めずに格子間隔を1とする。 */
export function boardBalance(nums: readonly Num[]): Move | undefined {
    if (nums.length < 2) return;
    const origin = nums[0].getAddress();
    let sx = 0, sy = 0;
    for (const n of nums) {
        const p = n.getAddress();
        sx = gcd(sx, Math.abs(p.x - origin.x));
        sy = gcd(sy, Math.abs(p.y - origin.y));
    }
    // 元の座標も調べる。奇数間隔の軸は縮めても偶奇が変わらない。
    const direct = gridBalance(nums, 1, 1);
    if (direct || ((sx || 1) % 2 && (sy || 1) % 2)) return direct;
    return gridBalance(nums, sx || 1, sy || 1);
}

function gridBalance(nums: readonly Num[], sx: number, sy: number): Move | undefined {
    const origin = nums[0].getAddress();
    const colorOf = (x: number, y: number) =>
        (Math.abs(x - origin.x) / sx + Math.abs(y - origin.y) / sy) % 2;
    const groups = [new Map<string, Edge[]>(), new Map<string, Edge[]>()];
    const checked: number[] = [];
    let diff = 0;
    for (const n of nums) {
        if (!n.getRemainSelf()) continue;
        const { x, y } = n.getAddress();
        const color = colorOf(x, y);
        diff += color === 0 ? n.getRemainSelf() : -n.getRemainSelf();
        checked.push(n.getId());
        for (const dir of [Direction.right, Direction.down] as const) {
            if (!n.getRemain4way()[dir]) continue;
            const e = edge(nums, n.getId(), dir);
            const other = nums[e.to].getAddress();
            if (!e.limit || colorOf(other.x, other.y) !== color) continue;
            // 同じ中点を横切る縦横の橋は両立しない。穴ごとの上限は縦横の大きい方。
            const key = (x + other.x) + "," + (y + other.y);
            const alternatives = groups[color].get(key);
            if (alternatives) alternatives.push(e);
            else groups[color].set(key, [e]);
        }
    }
    // 異色間は相殺され、同色間だけが残り本数の差を2ずつ変える。
    const holes = groups.map(group => Array.from(group.values(), edges => ({
        edges, limit: Math.max(...edges.map(e => e.limit)),
    })));
    const totals = holes.map(list => ({ min: 0, max: list.reduce((sum, hole) => sum + hole.limit, 0) }));
    const bounds = balance(totals[0], totals[1], diff / 2);
    if (!bounds) return;
    for (const color of [0, 1]) {
        const slack = totals[color].max - bounds[color].min;
        for (const { edges, limit } of holes[color]) {
            const required = limit - slack;
            for (const e of edges) {
                const otherCanPass = edges.some(other => other !== e && other.limit >= required);
                const min = otherCanPass ? 0 : Math.max(0, required);
                const max = e.limit < required ? 0 : Math.min(e.limit, bounds[color].max);
                if (min > 0 || max < e.limit) {
                    const blue:number[] = [], orange:number[] = [];
                    for (const id of checked) {
                        const p = nums[id].getAddress();
                        (colorOf(p.x,p.y) ? orange : blue).push(id);
                    }
                    const reasons:Reason[] = [{kind:"grid",values:[sx,sy,diff],blue,orange}];
                    for (const c of [0,1]) {
                        if (!holes[c].length) continue;
                        reasons.push({kind:"holes",values:[c,totals[c].max,bounds[c].min],
                            candidates:holes[c].flatMap(h => h.edges.map(endpoints)),...(c ? {orange} : {blue})});
                    }
                    if (required > 0) reasons.push({kind:"hole",values:[required],candidates:edges.map(endpoints)});
                    reasons.push({kind:"result",values:[min,max],...(min ? {forced:[endpoints(e)]} :
                        max ? {candidates:[endpoints(e)]} : {blocked:[endpoints(e)]})});
                    return { ...e, min, max, checked, reasons };
                }
            }
        }
    }
}

interface Vertex {
    inside: Edge[];
    outside: Edge[];
    color: number;
    remaining: number;
    exits: Range;
}

/** C: 同じ島で追加できる内部の辺をたどり、連結成分ごとに二色に塗る。 */
export function islandBalance(nums: readonly Num[]): Move | undefined {
    const colors = new Int8Array(nums.length).fill(-1);
    const active = new Int32Array(nums.length);
    for (const n of nums) if (n.getRemainSelf()) active[n.getParentIslandId()]++;
    for (const start of nums) {
        const root = start.getParentIslandId();
        if (active[root] < 2 || !start.getRemainSelf() || colors[start.getId()] !== -1) continue;
        const checked = [start.getId()];
        colors[start.getId()] = 0;
        const vertices: Vertex[] = [];
        let bipartite = true;
        for (const id of checked) {
            const n = nums[id], color = colors[id];
            const inside: Edge[] = [], outside: Edge[] = [];
            for (const dir of Directions) {
                if (!n.getRemain4way()[dir]) continue;
                const e = edge(nums, id, dir);
                if (!e.limit) continue;
                if (nums[e.to].getParentIslandId() !== root) {
                    outside.push(e);
                    continue;
                }
                inside.push(e);
                if (colors[e.to] === -1) {
                    colors[e.to] = 1 - color;
                    checked.push(e.to);
                } else if (colors[e.to] === color) bipartite = false;
            }
            vertices.push(vertex(inside, outside, color, n.getRemainSelf()));
        }
        if (!bipartite || checked.length < 2) continue;
        // この成分だけで島の未完成数字を全て含むときだけ、島外への接続を要求できる。
        const needsExit = checked.length === active[root] && vertices.some(v => v.outside.length > 0);
        const move = restrictRegion(vertices, checked, needsExit);
        if (move) return explainRegion(nums, vertices, checked, id => colors[id], move);
    }
}

function vertex(inside: Edge[], outside: Edge[], color: number, remaining: number): Vertex {
    const exits = { min: Math.max(0, remaining - capacity(inside)), max: Math.min(remaining, capacity(outside)) };
    return { inside, outside, color, remaining, exits };
}

// 島に限らず、追加可能な内部辺が全て異色間になる領域に適用できる。
export type ExitConflict = (first:Pair, second:Pair) => Reason[] | undefined;
export function regionBalance(nums: readonly Num[], colors: ReadonlyMap<number, number>, conflict?:ExitConflict): Move | undefined {
    const checked = [...colors.keys()].sort((a, b) => a - b);
    let needsExit = checked.length < nums.length;
    const vertices = checked.map(id => {
        const n = nums[id];
        const inside: Edge[] = [], outside: Edge[] = [];
        for (const dir of Directions) {
            const internal = colors.has(n.getSurNumId()[dir]);
            if (!internal && n.getHands4way()[dir]) needsExit = false;
            if (!n.getRemain4way()[dir]) continue;
            const e = edge(nums, id, dir);
            if (e.limit) (internal ? inside : outside).push(e);
        }
        return vertex(inside, outside, colors.get(id)!, n.getRemainSelf());
    });
    const direct = conflict ? undefined : restrictRegion(vertices, checked, needsExit);
    const move = direct ?? crossingExits(nums, vertices, checked, needsExit, conflict);
    if (!move) return;
    return explainRegion(nums, vertices, checked, id => colors.get(id)!, direct || conflict ? move : {...move,crossing:true});
}

function explainRegion(nums:readonly Num[], vertices:Vertex[], checked:number[], colorOf:(id:number)=>number, move:Move): Move {
    const ids = (color:number) => checked.filter(id => colorOf(id) === color);
    const sum = (color:number) => ids(color).reduce((s,id) => s+nums[id].getRemainSelf(),0);
    const reasons: Reason[] = [{kind:"colors", values:[sum(0),sum(1)], blue:ids(0), orange:ids(1)}];
    const white = vertices.flatMap(v => v.outside.filter(e => nums[e.to].isWhite()));
    if (white.length) {
        const positive = white.filter(e => colorOf(e.from) === 0).length;
        reasons.push({kind:"whiteExits",values:[positive,white.length-positive],candidates:white.map(endpoints),
            blue:ids(0),orange:ids(1)});
    }
    for (const color of [0,1]) {
        const side = vertices.filter(v => v.color === color);
        const outside = side.flatMap(v => v.outside.map(endpoints));
        reasons.push({kind:"exits", values:[color,side.reduce((s,v)=>s+v.exits.min,0),side.reduce((s,v)=>s+v.exits.max,0)],
            ...(color ? {orange:ids(color)} : {blue:ids(color)}), candidates:outside});
    }
    reasons.push(...move.reasons ?? [], {kind:"result", values:[move.min,move.max],
        ...(move.min ? {forced:[endpoints(move)]} : move.max ? {candidates:[endpoints(move)]} : {blocked:[endpoints(move)]})});
    return {...move, reasons};
}

function restrictRegion(vertices: Vertex[], checked: number[], needsExit: boolean): Move | undefined {
    return deductions(vertices, checked, needsExit)?.next().value;
}

// 交差する出口の少なくとも一方は0本。両方の可能性に共通する制限だけを採用する。
function crossingExits(nums: readonly Num[], vertices: Vertex[], checked: number[], needsExit: boolean,
    conflict?:ExitConflict): Move | undefined {
    // 端点を共有するだけの辺は交差に含めない。複数の交点は一組ずつ調べる。
    const exits = vertices.flatMap(v => v.outside);
    let support:Reason[] | undefined;
    function cases(h:Edge,v:Edge,left?:Move,right?:Move): Reason[] {
        const reasons: Reason[] = support?.slice() ?? [{kind:"exclusive", values:[], candidates:[endpoints(h),endpoints(v)]}];
        for (const [e,m] of [[h,left],[v,right]] as const) {
            reasons.push({kind:"without", values:[!!m], blocked:[endpoints(e)]});
            if (m) reasons.push(...(m.reasons ?? []).map(r => ({...r, blocked:[endpoints(e)]})),
                {kind:"result",values:[m.min,m.max],
                ...(m.min ? {forced:[endpoints(m)]} : m.max ? {candidates:[endpoints(m)]} : {blocked:[endpoints(m)]})});
        }
        return reasons;
    }
    const vertical = exits.filter(e => e.dir === Direction.up || e.dir === Direction.down);
    if (!vertical.length) return;
    const cache = new Map<Edge, Move[] | undefined>();
    function without(blocked: Edge) {
        if (!cache.has(blocked)) {
            const reduced = vertices.map(v => v.outside.includes(blocked)
                ? vertex(v.inside, v.outside.filter(e => e !== blocked), v.color, v.remaining) : v);
            const moves = deductions(reduced, checked, needsExit);
            cache.set(blocked, moves && [...moves, { ...blocked, min: 0, max: 0, checked }]);
        }
        return cache.get(blocked);
    }
    for (const h of exits) {
        if (h.dir !== Direction.left && h.dir !== Direction.right) continue;
        const a = nums[h.from].getAddress(), b = nums[h.to].getAddress();
        for (const v of vertical) {
            const c = nums[v.from].getAddress(), d = nums[v.to].getAddress();
            if (conflict) {
                support = conflict(endpoints(h),endpoints(v));
                if (!support) continue;
            } else if ((a.x - c.x) * (b.x - c.x) >= 0 || (c.y - a.y) * (d.y - a.y) >= 0) continue;
            const noH = without(h), noV = without(v);
            if (!noH && !noV) continue;
            if (!noH) return { ...v, min: 0, max: 0, checked, reasons: cases(h,v,undefined,noV?.at(-1)) };
            if (!noV) return { ...h, min: 0, max: 0, checked, reasons: cases(h,v,noH.at(-1)) };
            for (const left of noH) {
                const right = noV.find(m => m.from === left.from && m.dir === left.dir);
                if (!right) continue;
                const min = Math.min(left.min, right.min), max = Math.max(left.max, right.max);
                if (min > 0 || max < left.limit) return { ...left, min, max, reasons: cases(h,v,left,right) };
            }
        }
    }
}

// undefined は収支が成立しない場合。成立して確定手がない場合は空の列を返す。
function deductions(vertices: Vertex[], checked: number[], needsExit: boolean): Generator<Move> | undefined {
    const totals = [{ min: 0, max: 0 }, { min: 0, max: 0 }];
    let diff = 0;
    for (const { color, remaining, exits } of vertices) {
        if (exits.min > exits.max) return;
        diff += color === 0 ? remaining : -remaining;
        totals[color].min += exits.min;
        totals[color].max += exits.max;
    }
    // 内部の橋は黒白から1本ずつ消費する。差が0なら外へ出る本数も両色で等しい。
    const bounds = balance(totals[0], totals[1], diff);
    if (!bounds) return;
    if (needsExit && diff === 0) {
        if (!bounds[0].max) return;
        bounds[0].min = bounds[1].min = Math.max(1, bounds[0].min);
    }
    return regionMoves(vertices, checked, totals, bounds, diff, needsExit);
}

function endpoints(e:Edge): Pair { return [e.from,e.to]; }

function* regionMoves(vertices: Vertex[], checked: number[], totals: Range[], bounds: Range[],
    diff:number, needsExit:boolean): Generator<Move> {
    for (const { inside, outside, color, remaining, exits } of vertices) {
        const min = Math.max(exits.min, bounds[color].min - (totals[color].max - exits.max));
        const max = Math.min(exits.max, bounds[color].max - (totals[color].min - exits.min));
        for (const [edges,range] of [[outside,{min,max}], [inside,{min:remaining-max,max:remaining-min}]] as const) {
            for (const move of restrict(edges,range,checked)) {
                const reasons: Reason[] = [
                    {kind:"balance", values:[diff,needsExit,bounds[0].min,bounds[0].max,bounds[1].min,bounds[1].max],
                        blue:vertices.filter(v => !v.color).flatMap(v => v.outside.map(e => e.from)),
                        orange:vertices.filter(v => v.color).flatMap(v => v.outside.map(e => e.from)),
                        candidates:vertices.flatMap(v => v.outside.map(endpoints))},
                    {kind:"vertex", values:[remaining,min,max], blue:[move.from], candidates:outside.map(endpoints)},
                    {kind:"group", values:[edges === outside,range.min,range.max,capacity(edges)-move.limit],
                        blue:[move.from], candidates:edges.map(endpoints)},
                ];
                if (!reasons[0].candidates?.length) reasons[0].blue = checked;
                yield {...move,reasons};
            }
        }
    }
}
