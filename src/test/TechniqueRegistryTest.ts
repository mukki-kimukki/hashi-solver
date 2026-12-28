import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { HashiConstants as hc } from "../solver/hashiConstants";
import { techniqueLabel } from "../solver/TechniqueLabel";
import { balanceCodes, technique } from "../solver/TechniqueRegistry";
import { enabledStages, Level, skipLateTechniques, stages } from "../solver/TechniqueStages";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

for (const [key, code] of Object.entries(hbc.resultCode)) {
    check(key === "rc" + code, key);
    const label = techniqueLabel(code);
    check(!!label && label !== "手筋名未登録" && techniqueLabel(code + "-2") === label, code);
    const local = /^1(?:[0-9]|X01|B00)/.test(code);
    check((technique(code)?.localLevel !== undefined) === local, "数字手筋の段階 " + code);
}
check(techniqueLabel("010") === "完解" && hc.resultDict.get("010") === "正常終了", "終了表示");
check(techniqueLabel("singleExit") === "島の出口が1つ", "旧履歴");
check(techniqueLabel("unknown") === "手筋名未登録", "未知のコード");
check(technique("1G14")?.chain === "bridge" && technique("1G14")?.advanced === "detour", "迂回経路");

const balance = Object.values(balanceCodes).flat();
check(new Set(balance).size === balance.length, "色別収支の重複");
for (const code of Object.values(hbc.resultCode)) {
    if (code.startsWith("1C")) check(balance.some(id => id === code), code);
}

const levels = Object.values(Level);
const all = enabledStages({});
const lookahead = enabledStages(skipLateTechniques);
const noCuts = enabledStages({cutEdges: false});
levels.forEach((level, i) => {
    check(i === 0 || level > levels[i - 1], "探索順 " + level);
    check(all.has(level) && !!stages[level].name, "標準設定 " + level);
    check(lookahead.has(level) === (level < Level.abChain && level !== Level.routeFollow || level >= Level.trial), "先読み " + level);
});
check(!noCuts.has(Level.singleGate) && !noCuts.has(Level.routeCapacity) && noCuts.has(Level.ab), "切断辺の無効化");
check(!enabledStages({wallPinch: false}).has(Level.wall), "壁際の無効化");
