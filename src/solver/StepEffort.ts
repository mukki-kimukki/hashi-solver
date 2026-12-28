import type { N4way } from "../common/Types";
import { firstCutDistance, terminalRadius } from "./CutEdges";
import type { RatingOptions, SearchCost } from "./Difficulty";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Island } from "./Island";
import type { Num } from "./Num";
import type { Reason } from "./Reason";
import type { BranchLog, ResultLog } from "./ResultLog";
import { Level, type ABKind } from "./TechniqueStages";
import { hintCost, islandCost, localCost, type TrialProof } from "./ThinkingCost";

export type ABInfo = { kind: ABKind; crossing: boolean };

export interface RouteLoad {
    distance: number;
    reserved: number;
    crossings: number;
}

// 決定した辺の両端から、上下左右に見えるヒントを1段ずつたどる。
// 経路候補が消えても見た目の隣接距離は変えない。
function hintDistances(nums:readonly Num[], edge:readonly number[]) {
    const queue = [...edge];
    const distances = nums.map(()=>Infinity);
    for (const id of queue) distances[id] = 0;
    for (const id of queue) for (const next of nums[id].getSurNumId()) {
        if (distances[next] !== Infinity) continue;
        distances[next] = distances[id]+1;
        queue.push(next);
    }
    return distances;
}

export function routeEffort(nums: readonly Num[], reasons: readonly Reason[]) {
    const end = reasons.at(-1);
    const edge = (end?.forced ?? end?.blocked ?? end?.candidates)?.[0];
    if (!edge) throw new Error("経路の結論に対象辺がありません");
    const distances = hintDistances(nums,edge);
    const hints: number[] = [...edge];
    const crossings = new Set<string>();
    let reserved = 0, distance = 0;
    for (const r of reasons) {
        // 探索の起点・目標として着色しただけの島は加点しない。
        if (r.kind === "routeGoal" || r.kind === "routeSource") continue;
        const lines = [...r.candidates ?? [], ...r.blocked ?? [], ...r.forced ?? []];
        hints.push(...r.orange ?? [], ...lines.flat());
        if (r.kind === "routeReserve") reserved++;
        if (r.kind === "conflict") {
            const key = lines.map(([a,b])=>Math.min(a,b)+","+Math.max(a,b)).sort().join("/");
            crossings.add(key);
            for (const [a,b] of lines) distance = Math.max(distance,distances[a],distances[b]);
        }
        if (r.kind === "routeSpent" || r.kind === "capacity" || r.kind === "routeLimit")
            for (const id of r.orange ?? []) distance = Math.max(distance,distances[id]);
    }
    return {effort:hintCost(nums,hints),routeLoad:{distance,reserved,crossings:crossings.size}};
}

export interface PassageLoad {
    distance:number;
    depth:number;
    merges:number;
    multipleCrossings:boolean;
    inherited:boolean;
}

interface Effort {
    cutRadius?:number;
    passage?:PassageLoad;
    routeLoad?: RouteLoad;
    effort: ReturnType<typeof hintCost> | null;
    cutScore?: number;
    wallNonStandard?: number;
}

export interface AnalysisStep extends Effort {
    code: string;
    level: Level;
    checked: readonly number[];
    targets: readonly number[];
    draws: readonly N4way[];
    reasons?: Reason[];
    ab?: ABInfo;
    search: SearchCost | undefined;
    endDependencies: number[];
    proof: TrialProof | null;
    proofIndex?: number;
    history?: BranchLog;
}

interface Context {
    before: readonly Num[];
    islands: ReadonlyMap<number, Island>;
    chainEnds?: ReadonlySet<number>;
    allowZero?: boolean;
    cutPreview?: RatingOptions["cutPreview"];
}

// 盤面が次の手に進む前に必要な値だけを取り出す。盤面自体は履歴に保持しない。
export function measureEffort(log: ResultLog, level: Level, dependsOnEnd: boolean, context: Context): Effort {
    const {before,islands,chainEnds,allowZero,cutPreview} = context;
    const code = log.getResultCode(), checked = log.getCheckedNumIdList(), targets = log.getTargetNumIdList();
    // 白丸専用の手は、同じ階層の数字手筋や切断辺とは別に数える。
    const whiteEffort = code.startsWith("1H") ? hintCost(before,[...checked,...targets]) : null;
    if (level === Level.basicCutEdge || level === Level.cutEdge) {
        if (cutPreview !== "C") return {effort:whiteEffort};
        const basic = level === Level.basicCutEdge;
        const distance = firstCutDistance(before,basic ? "basic" : "extended",allowZero,basic ? undefined : chainEnds);
        if (basic) return {effort:whiteEffort, cutScore:distance};
        const cutRadius = terminalRadius(before,checked[0],checked[1],hintDistances(before,checked),chainEnds);
        return {effort:whiteEffort, cutScore:(distance + 1) * 5, cutRadius};
    }
    if (whiteEffort) return {effort:whiteEffort};
    if (level === Level.island || level === Level.parity) {
        const members = code === hbc.resultCode.rc1I12
            ? islands.get(before[checked[0]].getParentIslandId())!.getNumList(hbc.rootDepth) : checked;
        return {effort:islandCost(before,members)};
    }
    if (level === Level.capacity || level === Level.local) {
        return {effort:localCost(before,targets[0],log.getResult4wayList()[0],code,dependsOnEnd ? "standard" : "basic")};
    }
    if (level === Level.routeFollow) return {effort:routeEffort(before,log.reasons ?? []).effort};
    if (code === hbc.resultCode.rc1G19 || code === hbc.resultCode.rc1G20)
        return routeEffort(before,log.reasons ?? []);
    const effort = hintCost(before,[...checked,...targets]);
    if (code === hbc.resultCode.rc1G10 || code === hbc.resultCode.rc1G11 || code === hbc.resultCode.rc1G14) {
        const reasons = log.reasons!;
        const {distance} = routeEffort(before,reasons).routeLoad;
        const end = reasons.at(-1);
        const [depth,merges,multipleCrossings] = end?.kind==="routeRequired" ? end.values : [0,0,false] as const;
        return {effort,passage:{distance,depth,merges,multipleCrossings,inherited:dependsOnEnd}};
    }
    if (code !== hbc.resultCode.rc1W00) return {effort};
    // 4番目の数字は孤立確認の引き先。はさみうちの形を作る3数字だけを対象にする。
    const wallNonStandard = checked.slice(0,3).filter(id => {
        const hint = before[id].getOriginalNumber();
        return hint !== 3 && hint !== 4;
    }).length;
    return {effort,wallNonStandard};
}
