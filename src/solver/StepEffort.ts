import type { N4way } from "../common/Types";
import { firstCutDistance } from "./CutEdges";
import type { RatingOptions, SearchCost } from "./Difficulty";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Island } from "./Island";
import type { Num } from "./Num";
import type { Reason } from "./Reason";
import type { BranchLog, ResultLog } from "./ResultLog";
import { Level, type ABKind } from "./TechniqueStages";
import { hintCost, islandCost, localCost, type TrialProof } from "./ThinkingCost";

export type ABInfo = { kind: ABKind; crossing: boolean };

interface Effort {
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
        return {effort:whiteEffort, cutScore:basic ? distance : (distance + 1) * 5};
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
    const effort = hintCost(before,[...checked,...targets]);
    if (code !== hbc.resultCode.rc1W00) return {effort};
    // 4番目の数字は孤立確認の引き先。はさみうちの形を作る3数字だけを対象にする。
    const wallNonStandard = checked.slice(0,3).filter(id => {
        const hint = before[id].getOriginalNumber();
        return hint !== 3 && hint !== 4;
    }).length;
    return {effort,wallNonStandard};
}
