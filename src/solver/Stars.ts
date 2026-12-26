import type { ABKind } from "./AB";
import { Level } from "./Difficulty";

// 斜めの連鎖は2〜8数字以上で表示★3.0、4.0、4.3、4.5、4.6、4.7、4.8。
// 順位と加重平均には表示補正前の値を使う。小数の加算誤差を避けるため10倍して保持する。
const chainTenths = [25, 35, 38, 40, 41, 42, 43] as const;
export function chainStars(hints: number, adjusted: number): number {
    const index = Math.min(hints - 2, chainTenths.length - 1);
    return Math.min(44, chainTenths[index] + adjusted) / 10;
}

// 壁際はさみうちの基本形は3数字で表示★3.5。素点の3点を超えた分は
// 残り本数の読み替えと孤立確認の引き先。両端・中央の③④以外は別に数える。
export function wallStars(score: number, nonStandard: number): number {
    return (30 + (score - 3) + nonStandard) / 10;
}

// 内部4.0が表示★4.5。交差連鎖は交差の負荷を区分に含める。
const abBonus: Record<ABKind, number> = {
    basicAB: 0, extendedAB: 0.1, localAB: 0.3, wideAB: 0.3, crossingChain: 0.7,
};

// 同じ判定結果で手筋の基準と問題全体の下限を決める。迂回経路は手ごとに判定する。
export function fiveStarReason(kind: ABKind | "detour" | undefined, hints: number, wideCount: number) {
    if (kind === "crossingChain") return "AB原理の交差連鎖";
    if (kind === "wideAB" && wideCount >= 2) return "広域AB原理を" + wideCount + "回使用";
    if (hints < 16) return;
    if (kind === "wideAB") return "広域AB原理で" + hints + "ヒントを参照";
    if (kind === "detour") return "迂回経路の本数制限で" + hints + "ヒントを参照";
}

export function abStars(kind: ABKind, score: number, crossing: boolean, largeWide = false): number {
    const extra = crossing && kind !== "crossingChain" ? 0.3 : 0;
    const load = 0.1 * Math.log2(Math.max(1, score / 6));
    const bonus = kind === "wideAB" && largeWide ? 0.6 : abBonus[kind];
    return Math.min(5, 4 + bonus + extra + load);
}

// 内部評価は斜めの連鎖・壁際はさみうち・全域木・1辺カット・市松塗り・AB原理以外の通常手筋1.0〜3.1、先読み3.0〜4.5、多段仮定4.8〜5.0。順位付けと平均にはこの値を使う。
export function stepStars(level: Level, score: number, advanced = false): number {
    if ((level === Level.crossingTree || level === Level.routeCapacity) && advanced) return 4.5; // 表示★5.0
    // 複数出口の使い切り禁止は拡張切断辺の上限より0.1高い表示★3.7で試算。
    if (level === Level.exitPair) return 3.2;
    // 1辺カットは表示★4.5を基準に、素点3点から倍ごとに内部評価を0.2加算。
    if (level === Level.oneEdgeCut) return Math.min(5, 4 + 0.2 * Math.log2(Math.max(1, score / 3)));
    // 盤面全体の市松塗りは表示★4.5から。認識負荷が倍になるごとに内部評価を0.2加算。
    if (level === Level.boardBalance) return Math.min(5, 4 + 0.2 * Math.log2(Math.max(1, score / 6)));
    // 全域木・接続経路・単一出口領域の内部接続は表示★4.5。素点は表示と同じ星の手順の順位付けに残す。
    if (level === Level.spanningTree || level === Level.crossingTree || level === Level.routeCapacity || level === Level.singleGate) return 4.0;
    if (level === Level.nestedTrial) return 4.8 + Math.min(0.2, 0.1 * Math.log10(Math.max(1, score / 50)));
    if (level === Level.trial) return 3.0 + Math.min(1.5, 0.5 * Math.log10(Math.max(1, score)));
    const normal = Math.min(3.1, 1 + 0.36 * Math.max(0, score - 3));
    // 奇数・偶数連鎖は表示★3.0（内部評価2.5）を下限とする。
    return level === Level.parity ? Math.max(2.5, normal) : normal;
}

// 表示だけを補正する。両端の半区間を広げ、丸めで次の区分に繰り上がらないようにする。
export function displayStars(stars: number): number {
    const value = Math.max(1, Math.min(5, stars));
    const grade = Math.round(value);
    const fraction = grade === 1 ? (value - 1) * 2
        : grade === 5 ? (value - 4.5) * 2
        : value - grade + 0.5;
    const tenths = Math.min(9, Math.round(fraction * 10 + 1e-10));
    return grade + tenths / 10;
}

export function starLabel(stars: number, score: number): string {
    return "★" + displayStars(stars).toFixed(1) + "（" + score + "点）";
}

interface RatedStep {
    stars: number | null;
    score: number | null;
}

// 探索負荷は問題の下限にだけ反映する。個々の手の順位・点数は保持する。
export function searchFloor(load: number): number {
    return Math.min(3.1, 1 + 0.4 * Math.log2(1 + load));
}

// 一段先読みの問題全体で一度だけ補正。手数は証明点に織り込み済み。
export function lookaheadAdjustment(hintCount: number, proofHints: readonly number[]) {
    const total = proofHints.reduce((sum,n) => sum + n, 0);
    const delta = proofHints.length ? Math.min(0.1, (hintCount + total - 100) / 1000) : 0;
    return { hintCount, proofHints, total, delta };
}

export function puzzleStars(history: readonly RatedStep[]) {
    // 連鎖と先読みも同じ内部評価で比較し、同点なら素点、次に手順順。
    const leaders = history.flatMap(({stars, score}, index) =>
        stars === null || score === null ? [] : [{ index, stars, score }]
    ).sort((a, b) => b.stars - a.stars || b.score - a.score || a.index - b.index).slice(0, 3);
    if (!leaders.length) return null;
    // 3手に満たない場合は試算と同じく最後の実在手に残りの重みをまとめる。
    const [first, second = first, third = second] = leaders;
    const mean = first.stars * 0.6 + second.stars * 0.25 + third.stars * 0.15;
    return { stars: Math.max(first.stars - 0.4, mean), score: first.score, leaders };
}
