import type { Reason } from "./Reason";
import type { Direction, N4way } from "../common/Types";

export const BranchOutcome = {
    contradiction: "contradiction", solved: "solved", continued: "continued", unknown: "unknown",
} as const;
export type BranchOutcome = (typeof BranchOutcome)[keyof typeof BranchOutcome];
export const BranchLabel = {
    trial: "trial", remain0: "try-remain0", nestedRemain0: "try-remain0-nested", draw: "try-draw",
} as const;

export type BranchLog = {
    readonly label: string;
    readonly assumption: ResultLog | undefined;
    readonly logs: ResultLog[];
    readonly outcome: BranchOutcome;
    // 次の仮定で探索盤面が上書きされる前に、島の破綻も含めて保存する。
    readonly terminal?: string;
    readonly closed?: number[][];
};

// 採点用の参照は描画色・説明文とは別に持つ。追加0本は既存橋の先の行き止まり。
interface EndRead { readonly id:number; readonly dir:Direction; readonly add:number }

export class ResultLog{
    #endReads?: EndRead[];

    readEnd(id:number, dir:Direction, add:number): void {
        (this.#endReads ??= []).push({id,dir,add});
    }

    get endReads(): readonly EndRead[] | undefined {
        return this.#endReads;
    }

    private readonly numIdCheck:readonly number[];
    private readonly numIdTarget:readonly number[];
    private readonly result4wayList:readonly N4way[];
    private readonly resultCode:string;
    private readonly branches:BranchLog[];
    // 探索でこの手の直後に行き止まり同士の上限を再判定したか。橋の手順には数えない。
    public checkDeadEndPairsAfter = false;

    public reasons?: Reason[];

    withReasons(reasons:Reason[]) {
        this.reasons = reasons;
        return this;
    }

    public static withDepth(code: string, depth: number): string {
        return code + "-" + depth;
    }

    public static branch(label:string, logs:ResultLog[], outcome:BranchOutcome = BranchOutcome.unknown):BranchLog{
        const copiedLogs = logs.concat();
        return {
            label,
            assumption: copiedLogs[0],
            logs: copiedLogs,
            outcome,
        };
    }

    constructor(numIdCheck:readonly number[],numIdTarget:readonly number[],result4wayList:readonly N4way[],resultCode:string,branches?:BranchLog[]|ResultLog[]){
        this.numIdCheck = numIdCheck;
        this.numIdTarget =numIdTarget;
        this.result4wayList = result4wayList;
        this.resultCode = resultCode;
        this.branches = this.normalizeBranches(branches);
    }

    private normalizeBranches(branches?:BranchLog[]|ResultLog[]):BranchLog[]{
        if(typeof branches === "undefined" || branches.length === 0){
            return [];
        }
        if(branches[0] instanceof ResultLog){
            return [ResultLog.branch(BranchLabel.trial, branches as ResultLog[])];
        }
        return (branches as BranchLog[]).map((branch) => {
            const copiedLogs = branch.logs.concat();
            return {
                ...branch,
                assumption: branch.assumption ?? copiedLogs[0],
                logs: copiedLogs,
            };
        });
    }

    public getCheckedNumIdList():readonly number[]{
        return this.numIdCheck;
    }

    public getTargetNumIdList():readonly number[]{
        return this.numIdTarget;
    }

    public getResult4wayList():readonly N4way[]{
        return this.result4wayList;
    }

    public getResultCode():string{
        return this.resultCode;
    }

    public getBranches():BranchLog[]{
        return this.branches;
    }

    public hasBranches():boolean{
        return this.branches.length > 0;
    }

    /** @deprecated Use getBranches() for branch-aware UI. */
    public getTryLog():ResultLog[]{
        return this.branches[0]?.logs ?? [];
    }

    public consoleLog():void{
        console.log("id= " + this.numIdTarget +" 4way= [" + this.result4wayList +"] resultCode= " +this.resultCode);
    }

}
