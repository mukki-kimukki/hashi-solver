// Object.values(Level) が難易度判定の探索順。値と宣言順をともに維持する。
export const Level = {
    capacity: 1, basicCutEdge: 1.5, local: 2, island: 3, chain: 4, routeFollow: 4.125, wall: 4.25, cutEdge: 4.5, cutEnd: 4.625, parity: 4.75, exitPair: 4.76, singleGate: 4.77, abChain: 4.772, twoEdgeCut: 4.775,
    oneEdgeCut: 4.79, routeCapacity: 4.795, boardBalance: 4.8, islandBalance: 4.9, ab: 4.95, loopCapacity: 4.96, spanningTree: 4.975, crossingTree: 4.99, threeEdgeCut: 4.995, trial: 5, nestedTrial: 6,
} as const;
export type Level = typeof Level[keyof typeof Level];

export interface BalanceOptions {
    /** 旧順での仮定証明を再現するときだけ false にする。 */
    trialPriority?: boolean;
    allowZeroWhite?: boolean;
    noLoop?: boolean;
    deadEndPairs?: boolean;
    singleEndPairs?: boolean;
    spanningTree?: boolean;
    treeReserve?: boolean;
    crossingTree?: boolean;
    shortChainEnds?: boolean;
    cutEnds?: boolean;
    oneEdgeCut?: boolean;
    routeCapacity?: boolean;
    extendedRouteCapacity?: boolean;
    /** 引き継ぎと独立探索の両方を省く場合だけ false を指定する。 */
    routeContinuation?: boolean;
    /** 引き継ぎだけを省いて従来の独立探索と比較する。 */
    routeFollow?: boolean;
    loopCapacity?: boolean;
    exitPairs?: boolean;
    singleGate?: boolean;
    twoEdgeCut?: boolean;
    threeEdgeCut?: boolean;
    cutAllocations?: boolean;
    boardBalance?: boolean;
    islandBalance?: boolean;
    basicAB?: boolean;
    extendedAB?: boolean;
    localAB?: boolean;
    diagonalAB?: boolean;
    abChain?: boolean;
    distributions?: boolean;
    whiteAB?: boolean;
    wideAB?: boolean;
    crossingChain?: boolean;
}

// 単独の分岐だけを先読みと呼び、多段仮定は末端まで番号を付ける。
export function trialName(depth: number, hasInner: boolean): string {
    if (depth === 1 && !hasInner) return "先読み";
    const numeral = "一二三四五六七八九"[depth - 1] ?? String(depth);
    return numeral + "段仮定";
}

export type ABKind = "basicAB" | "extendedAB" | "localAB" | "wideAB" | "crossingChain";

export function abEnabled(options: BalanceOptions): boolean {
    return options.basicAB !== false || options.extendedAB !== false || options.localAB !== false;
}

// 内部4.0が表示★4.5。交差連鎖は交差の負荷を区分に含める。
export const abBonus: Record<ABKind, number> = {
    basicAB: 0, extendedAB: 0.1, localAB: 0.3, wideAB: 0.3, crossingChain: 0.7,
};

interface Stage {
    name: string;
    enabled?: (options: StageOptions) => boolean;
    // 先読み優先では仮定直前の手筋だけを省く。
    late?: readonly (keyof BalanceOptions)[];
    fixedStars?: number; // 表示補正前
}
export type StageOptions = BalanceOptions & {cutEdges?: boolean; wallPinch?: boolean; parityChains?: boolean};

export const followEnabled = (o:StageOptions) => o.cutEdges !== false && o.routeCapacity !== false &&
    o.extendedRouteCapacity !== false && o.routeContinuation !== false && o.routeFollow !== false && !o.allowZeroWhite;

export const stages: Record<Level, Stage> = {
    [Level.capacity]: { name: "本数手筋" },
    [Level.basicCutEdge]: { name: "基本切断辺", enabled: o => o.cutEdges !== false },
    [Level.local]: { name: "数字手筋" },
    [Level.island]: { name: "島手筋" },
    [Level.chain]: { name: "連鎖" },
    [Level.routeFollow]: { name: "方向と目標を引き継ぐ経路延伸", enabled: followEnabled, fixedStars: 1.5 },
    [Level.wall]: { name: "壁際はさみうち", enabled: o => o.wallPinch !== false },
    [Level.cutEdge]: { name: "拡張切断辺", enabled: o => o.cutEdges !== false },
    [Level.cutEnd]: { name: "入口の行き止まり", enabled: o => o.cutEdges !== false && o.cutEnds !== false },
    [Level.parity]: { name: "奇数・偶数連鎖", enabled: o => o.parityChains !== false },
    [Level.exitPair]: { name: "複数出口の使い切り禁止", enabled: o => o.cutEdges !== false && o.exitPairs !== false, fixedStars: 3.2 },
    [Level.singleGate]: { name: "単一出口領域の内部接続", enabled: o => o.cutEdges !== false && o.singleGate !== false, fixedStars: 4.0 },
    [Level.abChain]: { name: "AB原理から最低本数の連鎖", late: ["abChain"],
        enabled: o => o.abChain !== false && o.localAB !== false && o.diagonalAB !== false },
    [Level.twoEdgeCut]: { name: "2辺カット", enabled: o => o.cutEdges !== false && o.twoEdgeCut !== false, late: ["twoEdgeCut"] },
    [Level.oneEdgeCut]: { name: "1辺カットの偶奇", enabled: o => o.cutEdges !== false && o.oneEdgeCut !== false, late: ["oneEdgeCut"] },
    [Level.routeCapacity]: { name: "接続経路の本数制限", enabled: o => o.cutEdges !== false && o.routeCapacity !== false, late: ["routeCapacity"] },
    [Level.boardBalance]: { name: "市松塗り", enabled: o => o.boardBalance !== false, late: ["boardBalance"] },
    [Level.islandBalance]: { name: "島の塗り分け", enabled: o => o.islandBalance !== false, late: ["islandBalance"] },
    [Level.ab]: { name: "AB原理", enabled: abEnabled, late: Object.keys(abBonus) as ABKind[] },
    [Level.loopCapacity]: { name: "単一ループの接続経路の本数制限", enabled: o => o.cutEdges !== false && o.routeCapacity !== false && o.loopCapacity !== false, late: ["loopCapacity"], fixedStars: 4.5 },
    [Level.spanningTree]: { name: "全域木の本数制限", enabled: o => o.spanningTree !== false, late: ["spanningTree"], fixedStars: 4.0 },
    [Level.crossingTree]: { name: "交差による全域木の辺数制限", enabled: o => o.crossingTree !== false, late: ["crossingTree"], fixedStars: 4.0 },
    [Level.threeEdgeCut]: { name: "3辺カットの領域の出口本数制限", enabled: o => o.cutEdges !== false && o.threeEdgeCut !== false, late: ["threeEdgeCut"], fixedStars: 4.5 },
    [Level.trial]: { name: trialName(1, false) },
    [Level.nestedTrial]: { name: trialName(1, true) },
};

export const skipLateTechniques: BalanceOptions = {};
for (const stage of Object.values(stages)) {
    for (const key of stage.late ?? []) skipLateTechniques[key] = false;
}

export function enabledStages(options: StageOptions) {
    const enabled = new Set<Level>();
    for (const level of Object.values(Level)) {
        if (stages[level].enabled?.(options) !== false) enabled.add(level);
    }
    return enabled;
}
