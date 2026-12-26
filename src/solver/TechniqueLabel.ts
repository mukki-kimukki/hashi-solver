import { codes, technique } from "./TechniqueRegistry";

export function techniqueLabel(raw: string): string {
    const code = raw.split("-")[0];
    return technique(code === "singleExit" ? codes.rc1I11 : code)?.label
        ?? (code.startsWith("000") ? "変化なし" : "手筋名未登録");
}
