import { ResultLog, type BranchLog } from "./ResultLog";
import type { N4way } from "../common/Types";
import type { Reason } from "./Reason";

// Worker 境界では表示用データだけを渡す。仮定の先頭手は復元時に logs から設定する。
export interface HistoryRow {
    code: string;
    checked: readonly number[];
    targets: readonly number[];
    draws: readonly N4way[];
    reasons?: Reason[];
    branches: (Omit<BranchLog, "logs" | "assumption"> & {logs: HistoryRow[]})[];
}

export function serializeLog(log: ResultLog): HistoryRow {
    return {
        code: log.getResultCode(), checked: log.getCheckedNumIdList(),
        targets: log.getTargetNumIdList(), draws: log.getResult4wayList(),
        reasons: log.reasons,
        branches: log.getBranches().map(({label, terminal, closed, outcome, logs}) =>
            ({label, terminal, closed, outcome, logs: logs.map(serializeLog)})),
    };
}

export function restoreLog(row: HistoryRow): ResultLog {
    const branches = row.branches.map(({logs, ...branch}) => {
        const steps = logs.map(restoreLog);
        return {...branch, logs: steps, assumption: steps[0]};
    });
    const log = new ResultLog(row.checked, row.targets, row.draws, row.code, branches);
    log.reasons = row.reasons;
    return log;
}
