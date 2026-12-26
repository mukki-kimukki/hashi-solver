import { reduceSteps } from "../solver/ProofReduction";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

// 後続のBを使う間はCも必要。Bの省略後、次の走査でCが不要になる。
const logs = ["A","B","C"].map(code => ({getResultCode: () => code}));
const attempts: string[] = [];
const reduced = reduceSteps(logs, indices => {
    attempts.push(indices.join(""));
    if (!indices.includes(0) || (indices.includes(1) && !indices.includes(2))) return null;
    return indices.slice();
});
check(attempts.join("/") === "012/01/02/2/0//", "末尾からの繰り返し縮約");
check(reduced?.steps.join() === "0" &&
    reduced.removed.map(s => s.index + s.code).join() === "1B,2C", "除外手の元の位置と順序");

let calls = 0;
const fixed = [0,2];
const inner = reduceSteps(logs, indices => {
    calls++;
    return indices.map(i => i * 3);
},fixed);
check(calls === 1 && inner?.steps.join() === "0,6" && inner.removed[0].index === 1,
    "内側は採用手を変更せず現盤面から再計算");
check(reduceSteps(logs, () => null, fixed) === null, "固定手順を再現できなければ採用しない");
check(reduceSteps(logs, () => null) === null, "元の履歴で再現できなければ縮約しない");
const immediate = reduceSteps(logs, ids => ids.map(i => i));
check(immediate?.steps.length === 0 && immediate.removed.length === logs.length, "仮定直後の矛盾");
check(logs.map(s => s.getResultCode()).join() === "A,B,C", "元の履歴は保持");
