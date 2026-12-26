// 判定時点の数字IDと辺の両端だけを保持する。Workerへ盤面や探索グラフは渡さない。
export type Pair = readonly [number, number];
export const pair = (e: {a:number; b:number}): Pair => [e.a,e.b];
export interface Marks {
    blue?: number[];
    orange?: number[];
    candidates?: Pair[];
    intersections?: Pair[]; // 縦の列と横の行を与える数字ID
    blocked?: Pair[];
    forced?: Pair[];
}

interface Facts {
    hint: [original:number, remaining:number];
    limits: [limits:readonly number[], total:number];
    minimum: [directions:number[], other:number, remaining:number];
    noExit: [omitted:number, bounds:number[][]];
    localFlags: [omitted:number, flags:number[][]];
    digitResult: [draw:readonly number[]];
    degree: [hint:number, other:number, lower:boolean];
    terminalIslands: [extended:boolean];
    partition: [];
    gate: [count:number];
    rear: [];
    add: [count:number];
    roots: [];
    cutSum: [sum:number];
    parityOne: [total:number, existing:number];
    parityTwo: [sum:number];
    smaller: [];
    activeHints: [count:number];
    onlyExit: [remain:number];
    notifyEnd: [count:number];
    pairEnd: [count:number];
    path: [length:number];
    partial: [];
    odd: [];
    even: [];
    pinch: [left:number,right:number];
    pinched: [need:number,limit:number];
    isolated: [];
    diagonal: [drawn:boolean, minimum:number];
    relay: [remain:number,capacity:number];
    diagonalLimit: [remain:number,maximum:number];
    grid: [x:number,y:number,diff:number];
    holes: [color:number,max:number,min:number];
    hole: [min:number];
    shortage: [blue:number,orange:number,maximum:number];
    allocation: [rejected:number];
    alternatives: [];
    omit: [possible:boolean];
    propagation: [];
    interval: [min:number,max:number];
    islands: [count:number];
    remaining: [sum:number];
    positions: [count:number];
    crossings: [count:number, matching:number];
    cycles: [cycles:number];
    tight: [positions:number, matching:number, cycles:number];
    treeLimit: [max:number];
    required: [count:number];
    passage: [];
    trying: [];
    capacity: [need:number, available:number];
    conflict: [];
    split: [reachable:number, total:number];
    detour: [];
    colors: [a:number, b:number];
    exits: [color:number, min:number, max:number];
    balance: [diff:number, needsExit:boolean, amin:number, amax:number, bmin:number, bmax:number];
    vertex: [remaining:number, min:number, max:number];
    group: [external:boolean, min:number, max:number, other:number];
    exclusive: [];
    without: [possible:boolean];
    result: [min:number, max:number];
}
export type Reason = { [K in keyof Facts]: {kind:K; values:Facts[K]} & Marks }[keyof Facts];
