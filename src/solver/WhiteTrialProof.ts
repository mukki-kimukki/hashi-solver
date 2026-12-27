import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import type { ResultLog } from "./ResultLog";
import { hintCost, reduceProof, type TrialProof } from "./ThinkingCost";
import type { Change, Crossing } from "./WhiteHints";

const rc = hbc.resultCode;

export interface WhiteEvidence {
    a: number;
    b: number;
    draw: boolean;
    start: ResultLog;
    logs: ResultLog[];
    changes: Change[];
    crossing?: Crossing;
}

export function explainWhiteTrial(nums: readonly Num[], evidence: WhiteEvidence,
    replay: (accept: (change: Change) => boolean) => {result:string; crossing?:Crossing}): TrialProof | undefined {
    const {a,b,draw,start,logs,changes} = evidence;
    // 省略した制約を再適用せず、残した更新だけで破綻することを検証する。
    const reduced = reduceProof(logs, indices => {
        let pos = 0;
        const {result,crossing} = replay(change => {
            const expected = changes[indices[pos]];
            if (!expected || change.edge.a !== expected.edge.a || change.edge.b !== expected.edge.b ||
                change.code !== expected.code || change.add !== expected.add || change.max !== expected.max ||
                change.checked.join() !== expected.checked.join()) return false;
            pos++;
            return true;
        });
        if (result !== rc.rc9H0 || pos !== indices.length) return null;
        // 別の矛盾にすり替わる縮約では表示した交差を説明できない。
        if (crossing?.existing !== evidence.crossing?.existing ||
            crossing?.required !== evidence.crossing?.required ||
            crossing?.terminal !== evidence.crossing?.terminal) return null;
        // 採用した手による残り本数の変化だけを加点する。
        const touched = new Set(draw ? [a,b] : []);
        return indices.map(index => {
            const log = logs[index], targets = log.getTargetNumIdList();
            const cost = hintCost(nums,[...log.getCheckedNumIdList(),...targets]);
            for (const id of cost.hints) {
                if (!nums[id].isWhite() && touched.has(id) && !cost.adjusted.includes(id)) {
                    cost.adjusted.push(id);
                    cost.cost++;
                }
            }
            const {add,edge} = changes[index];
            if (add) { touched.add(edge.a); touched.add(edge.b); }
            return {index, targets, code:log.getResultCode(), draw:log.getResult4wayList()[0], ...cost};
        });
    });
    if (!reduced) return;
    return {...reduced, assumption:start.getResultCode(), origin:a, direction:start.getResult4wayList()[0],
        hands:nums.map(n => [...n.getHands4way()]), terminal:evidence.crossing?.terminal ?? rc.rc9H0, target:null, witness:[]};
}
