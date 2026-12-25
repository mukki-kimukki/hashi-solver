import type { N4way } from "../common/Types";
import type { BranchLog } from "./ResultLog";
import type { TrialProof } from "./ThinkingCost";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { HashiConstants as hc } from "./hashiConstants";

// 単独の分岐だけを先読みと呼び、多段仮定は末端まで番号を付ける。
export function trialName(depth: number, hasInner: boolean): string {
    if (depth === 1 && !hasInner) return "先読み";
    const numeral = "一二三四五六七八九"[depth - 1] ?? String(depth);
    return numeral + "段仮定";
}

export interface TrialRow {
    code: string;
    checked: readonly number[];
    targets: readonly number[];
    draws: readonly N4way[];
    kind: "start" | "kept" | "excluded" | "contradiction" | "unknown";
    base?: number;
    factor?: number;
    points?: number;
    branch?: TrialHistory;
}

export interface TrialHistory {
    rows: TrialRow[];
    excluded: boolean;
    multiStage: boolean;
    // 自身を含む、この分岐の最大の深さ。
    depth: number;
    total?: number;
    terminal?: string;
    kept: number;
    removed: number;
}

// 先頭の仮定と末尾の矛盾は proof.steps のインデックスに含まれない。
// 元ログを並べたまま、採用手だけに縮約後の順番を割り当てる。
export function trialHistory(branch: BranchLog, proof?: TrialProof | null, excluded = false): TrialHistory {
    const multiStage = proof?.nestedScore !== undefined;
    const kept = new Map(proof?.steps.map((step, i) => [step.index, { step, order: i + 1 }]));
    const removed = new Set(proof?.removed.map(step => step.index));
    const rows: TrialRow[] = branch.logs.map(log => ({
        code: log.getResultCode().split("-")[0], checked: log.getCheckedNumIdList(),
        targets: log.getTargetNumIdList(), draws: log.getResult4wayList(), kind: "unknown",
    }));
    const numeric = rows.at(-1)?.code.startsWith(hbc.resultKind.contradiction);
    const terminal = proof?.terminal ?? branch.terminal ?? (numeric ? rows.at(-1)?.code : undefined);
    // 島の分断と唯一の出口は通常の数字手筋ログにないため、末尾に明示する。
    if (!numeric && terminal) {
        const ids = proof?.witness ?? branch.closed?.[0] ?? [];
        rows.push({ code: terminal, checked: ids, targets: terminal === "singleExit" && proof ? [proof.origin] : ids,
            draws: [], kind: "unknown" });
    }
    rows.forEach((row, i) => {
        const entry = kept.get(i - 1);
        if (i === 0) row.kind = "start";
        else if (row.code.startsWith(hbc.resultKind.contradiction)) row.kind = "contradiction";
        else if (excluded || removed.has(i - 1)) row.kind = "excluded";
        else if (entry) {
            row.kind = "kept";
            row.base = entry.step.cost;
            row.factor = multiStage ? 1 : entry.order;
            row.points = row.base * row.factor;
        }
        const inner = branch.logs[i]?.getBranches()[0];
        if (inner) row.branch = trialHistory(inner, entry?.step.inner, excluded || row.kind === "excluded");
    });
    const depth = rows.reduce((max, row) => Math.max(max, 1 + (row.branch?.depth ?? 0)), 1);
    return { rows, multiStage, depth, excluded, terminal, kept: kept.size, removed: removed.size,
        total: proof?.nestedScore ?? proof?.weighted };
}

export function trialLabel(row: TrialRow): string {
    if (row.kind === "start") return row.code === "1T2S" ? "1本引く仮定" : "追加しない仮定";
    if (row.code === "singleExit") return "出口が一つ";
    if (row.kind === "contradiction") {
        const reason = hc.resultDict.get(row.code) ?? hc.resultDict.get(row.code.slice(0, 3));
        return reason ?? "矛盾 " + row.code;
    }
    return hc.resultDict.get(row.code) ?? row.code;
}
