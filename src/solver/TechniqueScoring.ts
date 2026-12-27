import { endComparison, endRating } from "./EndScoring";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Reason } from "./Reason";
import type { AnalysisStep, PassageLoad, RouteLoad } from "./StepEffort";
import { technique } from "./TechniqueRegistry";
import { Level, stages, abBonus, type ABKind } from "./TechniqueStages";

// 斜めの連鎖は2〜8数字以上で表示★3.0、4.0、4.3、4.5、4.6、4.7、4.8。
// 順位と加重平均には表示補正前の値を使う。小数の加算誤差を避けるため10倍して保持する。
const chainTenths = [25, 35, 38, 40, 41, 42, 43] as const;
export function chainStars(hints: number, adjusted: number): number {
    const index = Math.min(hints - 2, chainTenths.length - 1);
    return Math.min(44, chainTenths[index] + adjusted) / 10;
}

// 2出口の両端に相当する4ヒントまでは表示★4.5。16ヒントで★5.0。
// 読み替えは思考負荷の点数だけに含め、領域の大きさには加えない。
export function cutAllocationStars(hints: number): number {
    return Math.min(5, 4 + 0.25 * Math.log2(Math.max(1, hints / 4)));
}

// 壁際はさみうちの基本形は3数字で表示★3.5。素点の3点を超えた分は
// 残り本数の読み替えと孤立確認の引き先。両端・中央の③④以外は別に数える。
export function wallStars(score: number, nonStandard: number): number {
    return (30 + (score - 3) + nonStandard) / 10;
}

// 同じ判定結果で手筋の基準と問題全体の下限を決める。迂回経路は手ごとに判定する。
export function fiveStarReason(kind: ABKind | undefined, hints: number, wideCount: number) {
    if (kind === "crossingChain") return "AB原理の交差連鎖";
    if (kind === "wideAB" && wideCount >= 2) return "広域AB原理を" + wideCount + "回使用";
    if (hints < 16) return;
    if (kind === "wideAB") return "広域AB原理で" + hints + "ヒントを参照";
}

export function abBreakdown(kind: ABKind, score: number, crossing: boolean, largeWide = false,
    reasons: readonly Reason[] = []) {
    const extra = crossing && kind !== "crossingChain" ? 0.3 : 0;
    const load = 0.1 * Math.log2(Math.max(1, score / 6));
    const bonus = kind === "wideAB" && largeWide ? 0.6 : abBonus[kind];
    const region = kind === "localAB" && reasons.some(r=>r.kind === "diagonalAB" || r.kind === "diagonalPair") ? 0.2 : 0;
    let depth = 0, merges = 0;
    if (kind === "localAB") {
        for (const {derivation} of new Set(reasons)) {
            if (!derivation) continue;
            depth = Math.max(depth,derivation.depth - 1);
            if (derivation.merged) merges++;
        }
    } else if (kind === "crossingChain") {
        // 一つの必須辺が何本を遮っても1段。両分岐で伝播したときだけ合流。
        const branches: Set<string>[] = [];
        for (const r of reasons) {
            if (r.kind === "omit") branches.push(new Set());
            if (r.kind === "propagation" && r.forced) branches.at(-1)?.add(r.forced[0].join(","));
        }
        depth = Math.max(0,...branches.map(b=>b.size - 1));
        if (branches.filter(b=>b.size > 0).length >= 2) merges = 1;
    }
    const combination = Math.min(0.5,0.1 * depth + 0.15 * merges);
    const stars = Math.min(5, 4 + bonus + extra + load + region + combination);
    return {bonus, extra, load, region, depth, merges, combination, stars};
}

export function abStars(kind: ABKind, score: number, crossing: boolean, largeWide = false,
    reasons?: readonly Reason[]): number {
    return abBreakdown(kind,score,crossing,largeWide,reasons).stars;
}

// 内部評価は斜めの連鎖・壁際はさみうち・全域木・1辺カット・市松塗り・AB原理以外の通常手筋1.0〜3.1、先読み3.0〜4.5、多段仮定4.8〜5.0。順位付けと平均にはこの値を使う。
export function stepStars(level: Level, score: number, advanced = false): number {
    if ((level === Level.spanningTree || level === Level.crossingTree) && advanced) return 4.5; // 表示★5.0
    const fixed = stages[level].fixedStars;
    if (fixed !== undefined) return fixed;
    // 1辺カットは表示★4.5を基準に、素点3点から倍ごとに内部評価を0.2加算。
    if (level === Level.oneEdgeCut) return Math.min(5, 4 + 0.2 * Math.log2(Math.max(1, score / 3)));
    // 盤面全体の市松塗りは表示★4.5から。認識負荷が倍になるごとに内部評価を0.2加算。
    if (level === Level.boardBalance) return Math.min(5, 4 + 0.2 * Math.log2(Math.max(1, score / 6)));
    if (level === Level.nestedTrial) return 4.8 + Math.min(0.2, 0.1 * Math.log10(Math.max(1, score / 50)));
    if (level === Level.trial) return 3.0 + Math.min(1.5, 0.5 * Math.log10(Math.max(1, score)));
    const normal = Math.min(3.1, 1 + 0.36 * Math.max(0, score - 3));
    // 奇数・偶数連鎖は表示★3.0（内部評価2.5）を下限とする。
    return level === Level.parity ? Math.max(2.5, normal) : normal;
}

// 白丸専用の接続判定は同じ段階でも、切断辺の試算を必須としない。
export function requiresCutScore(step: AnalysisStep) {
    return step.code === hbc.resultCode.rc1G00 || step.code === hbc.resultCode.rc1G01;
}

export function sharesProof(step: AnalysisStep, index: number) {
    return step.proofIndex !== undefined && step.proofIndex !== index;
}

// 未採点と0点を区別する。
export function basePoints(step: AnalysisStep): number | undefined {
    if (step.level === Level.nestedTrial) return step.proof?.nestedScore;
    if (step.level === Level.trial) return step.proof?.weighted;
    return step.cutScore ?? step.effort?.cost;
}

// 閉路の見落としやすさを既存経路の区間数で評価する。
export function loopStars(length: number) {
    return length <= 3 ? 1.25 : length <= 5 ? 1.5 : length <= 10 ? 2 : length <= 20 ? 2.5 : 3;
}

// 表示基準は距離1から順に★2.5、3.5、4.0、4.5、4.8、5.0。
const routeBases = [2,3,3.5,4,4.3,4.5] as const;
export function routeBreakdown({distance,reserved,crossings}: RouteLoad, score:number) {
    const range = Math.max(distance,reserved+1);
    const base = routeBases[Math.min(range,routeBases.length)-1];
    const reading = Math.min(0.15,0.05*Math.log2(Math.max(1,score/6)));
    const extra = Math.min(0.15,0.05*Math.max(0,crossings-1));
    return {range,base,reading,extra,stars:base+reading+extra};
}

export function extendedCutStars(tree:number, radius:number) {
    return 2.5 + 0.15 * Math.min(4,Math.max(tree,radius,1)-1);
}

export function passageBreakdown(load:PassageLoad) {
    const {distance,depth,merges,multipleCrossings,inherited} = load;
    const span = Math.min(5,Math.max(1,distance,depth+1)-1);
    // 0.05単位で加算し、★5.0の境界での丸め誤差を避ける。
    const units = 70 + 2*span + 2*depth + 3*merges + 3*Number(multipleCrossings) + 2*Number(inherited);
    return {span,stars:Math.min(100,units)/20};
}

function scoreStep(step: AnalysisStep, index: number, wideCount: number) {
    const advanced = technique(step.code)?.advanced;
    const abChain = step.level === Level.abChain;
    const passage = step.passage && passageBreakdown(step.passage);
    const reason = abChain ? stages[Level.abChain].name :
        advanced==="detour" && passage && passage.stars>=4.5 ? "迂回経路の本数制限が★5.0以上" :
        fiveStarReason(step.ab?.kind,step.effort?.hints.length ?? 0,wideCount);
    const shared = sharesProof(step,index);
    const score = shared ? 0 : basePoints(step) ?? null;
    let stars: number | null = null;
    if (!shared && score !== null) {
        const path = step.reasons?.find(r => r.kind === "noLoopPath");
        if (path) stars = loopStars(path.values[0]);
        else if (step.routeLoad) stars = routeBreakdown(step.routeLoad,score).stars;
        else if (step.ab) {
            stars = abStars(step.ab.kind,score,step.ab.crossing,reason !== undefined,step.reasons);
            if (abChain) stars = Math.max(4.5, stars);
        }
        else if (passage) stars = passage.stars;
        else if (step.cutRadius !== undefined) stars = extendedCutStars(score/5-1,step.cutRadius);
        else if (step.wallNonStandard !== undefined) stars = wallStars(score,step.wallNonStandard);
        else if (step.code === hbc.resultCode.rc1G15 && step.effort)
            stars = cutAllocationStars(step.effort.hints.length);
        else if (step.code === hbc.resultCode.rc1M00 && step.effort)
            stars = chainStars(step.effort.hints.length,step.effort.adjusted.length);
        else stars = stepStars(step.level,score,advanced !== undefined);
    }
    return {score,stars,reason,endDependencies:step.endDependencies,sharedWith:shared ? step.proofIndex : undefined};
}

export function scoreTechniques(steps: readonly AnalysisStep[]) {
    const wideCount = steps.filter(step => step.ab?.kind === "wideAB").length;
    const entries = steps.map((step,i) => scoreStep(step,i,wideCount));
    const index = entries.findIndex(entry => entry.reason !== undefined);
    const guarantee = index < 0 ? undefined : {index, reason:entries[index].reason!};

    // すべての参照元は素点で読む。途中の圧縮や係数を二重に適用しない。
    const scores = entries.map(({score,stars,sharedWith,endDependencies},i) => {
        const comparison = endDependencies.length ? endComparison(entries,i) : undefined;
        const row = {score,stars,sharedWith,baseScore:score,endComparison:comparison};
        if (!comparison || stars === null) return row;
        const inherited = endRating(comparison);
        if (!inherited) return {...row,score:null,stars:null};
        // 使い切りは1点固定。依存が2段以上なら深さの下限を優先する。
        if (steps[i].code === hbc.resultCode.rc1X01 && inherited.depth < 2) return row;
        return {...row,score:inherited.score,
            stars:Math.max(stars,stepStars(steps[i].level,inherited.score),inherited.depth >= 2 ? 4 : 0)};
    });
    return {scores,guarantee};
}
