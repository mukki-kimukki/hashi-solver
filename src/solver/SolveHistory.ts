import type { N4way } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Reason } from "./Reason";
import { ResultLog, type BranchLog, type BranchOutcome } from "./ResultLog";

// 変更後にさらに引ける本数が limit。省略時は通常の線引きに伴う更新だけを行う。
export type EdgeChange = {
    from: number;
    to: number;
    dir: number;
} & ({draw: N4way; limit?: number} | {draw?: undefined; limit: number});

export interface StepDetails {
    checked: readonly number[];
    code: string;
    reasons?: Reason[];
    // 上限だけが変わる場合の表示。既存の橋に×を重ねない手筋では none を指定する。
    mark?: "none" | "pair";
}

// 盤面や再検査キューを参照せずに、一手分の表示対象と描画内容を組み立てる。
export function edgeLog(changes: readonly EdgeChange[], details: StepDetails): ResultLog {
    const targets: number[] = [];
    const draws: N4way[] = [];
    for (const {from,to,dir,draw,limit} of changes) {
        if (draw) {
            targets.push(from);
            draws.push(draw);
        } else {
            targets.push(from,to);
            const mark = details.mark ?? (limit === 0 ? "blocked" : "pair");
            if (mark === "blocked") draws.push(...hbc.logDraws.blocked[dir]);
            else if (mark === "pair") draws.push(hbc.default4way.all0,hbc.default4way.all0);
            else draws.push(hbc.default4way.all0);
        }
    }
    const log = new ResultLog(details.checked,targets,draws,details.code);
    log.reasons = details.reasons;
    return log;
}

export class SolveHistory {
    private readonly levels: ResultLog[][] = [[]];

    reset(): void {
        // 描画側が保持する本線の参照を維持する。
        this.levels.length = hbc.rootDepth + 1;
        this.levels[hbc.rootDepth].length = 0;
    }

    beginTrial(depth: number): void {
        this.levels.length = depth;
        this.levels.push([]);
    }

    get main(): ResultLog[] {
        return this.levels[hbc.rootDepth];
    }

    append(depth: number, log: ResultLog): void {
        this.levels[depth].push(log);
    }

    // 橋を動かさない通知。従来の島手筋は全対象で1組、連鎖と入口は対象ごとに1組。
    notice(depth: number, checked: readonly number[], targets: readonly number[], code: string,
        reasons?: Reason[], branches?: BranchLog[]): ResultLog {
        const perTarget = code === hbc.resultCode.rc1G02 || code === hbc.resultCode.rc1I31;
        const draws = perTarget ? targets.map(() => hbc.default4way.all0) : hbc.logDraws.unchanged;
        const log = new ResultLog(checked,targets,draws,code,branches);
        log.reasons = reasons;
        this.append(depth,log);
        return log;
    }

    static diagonal(chain: number[], id: number, draw: N4way, reasons: Reason[]) {
        return new ResultLog(chain,[id],[draw],hbc.resultCode.rc1M00).withReasons(reasons);
    }

    trialDraw(depth: number, from: number, dir: number, code: string, proof?: BranchLog): void {
        const checked = code === hbc.resultCode.rc1T19 || code === hbc.resultCode.rc1T49 ? [from] : hbc.noIds;
        this.append(depth,new ResultLog(checked,[from],hbc.logDraws.plus1[dir],code,proof && [proof]));
    }

    trialBlock(depth: number, from: number, to: number, dir: number, proof?: BranchLog): void {
        const code = proof ? hbc.resultCode.rc1T29 : hbc.resultCode.rc1T1S;
        this.append(depth,new ResultLog(proof ? [from] : hbc.noIds,[from,to],hbc.logDraws.blocked[dir],code,proof && [proof]));
    }

    trialRestrictions(depth: number, from: number, targets: number[], directions: number[]): void {
        const draws = directions.map(dir => hbc.default4way.minus1[hbc.opposite[dir]]);
        this.append(depth,new ResultLog([from],targets,draws,hbc.resultCode.rc1T4S));
    }

    contradiction(depth: number, code: string, targets: readonly number[], draw?: N4way): void {
        this.append(depth,new ResultLog(draw ? targets : hbc.noIds,targets,
            draw ? [draw] : hbc.logDraws.unchanged,ResultLog.withDepth(code,depth)));
    }

    branch(depth: number, label: string, outcome: BranchOutcome) {
        return ResultLog.branch(label,this.levels[depth],outcome);
    }

    markPairCheck(depth: number): void {
        if (depth === hbc.rootDepth) return;
        const last = this.levels[depth].at(-1);
        if (last) last.checkDeadEndPairsAfter = true;
    }

    finish(result: string, usedDepth: number): string {
        this.append(hbc.rootDepth,new ResultLog(hbc.noIds,hbc.noIds,hbc.logDraws.unchanged,
            ResultLog.withDepth(result,usedDepth)));
        return result;
    }
}
