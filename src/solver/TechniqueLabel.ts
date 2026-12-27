import type { Reason } from "./Reason";
import { codes, technique } from "./TechniqueRegistry";

export function techniqueLabel(raw: string, reasons?: readonly Reason[]): string {
    const code = raw.split("-")[0];
    if (code === codes.rc1M00 && reasons?.some(r=>r.kind==="diagonalAB")) return "AB原理から最低本数の連鎖";
    return technique(code === "singleExit" ? codes.rc1I11 : code)?.label
        ?? (code.startsWith("000") ? "変化なし" : "手筋名未登録");
}
