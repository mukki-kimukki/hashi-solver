import { reasonLabels } from "../input/ReasonText";
import { Direction } from "../common/Types";
import { diagonalLog, readPartialExits } from "../solver/ChainReasons";
import { EndEvidence } from "../solver/EndEvidence";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { Num } from "../solver/Num";
import { numberLog } from "../solver/NumberReasons";
import { ResultLog } from "../solver/ResultLog";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

// 左の③から中央に通知。起点が履歴0番でも参照を失わない。
function fixture(center: number, add: number) {
    const before = [0,1,2].map(id => new Num(0,0,id,[[3,center,3]],[[0,1,2]],id));
    const nums = before.map(n => n.clone(0));
    const evidence = new EndEvidence();
    check(nums[1].setIsEndDirTrue(Direction.left,add),"行き止まりの設定");
    const notice = new ResultLog([0],[1],hbc.logDraws.unchanged,"1I12");
    evidence.record(before,nums,notice,0);
    return {nums,evidence};
}

const {nums,evidence} = fixture(1,1);
const digit = numberLog(nums[1],hbc.default4way.plus1[Direction.right],"1123");
check(!!digit.reasons?.some(row => row.kind === "noExit"),"配分がすべて行き止まり");
digit.reasons = undefined;
check(evidence.record(nums,nums,digit,1).join() === "0","根拠の表示がなくても依存を維持");
const unrelated = new ResultLog([1],[1],hbc.logDraws.plus1[Direction.right],"1123");
unrelated.reasons = [{kind:"noExit",values:[2,[[1],[],[],[]]]}];
check(evidence.record(nums,nums,unrelated,2).length === 0,"表示だけで依存を追加しない");

const second = fixture(2,2);
const chain = diagonalLog(second.nums,[1,2],Direction.left,hbc.default4way.plus1[0]);
chain.reasons = [];
check(second.evidence.record(second.nums,second.nums,chain,1).join() === "0","斜め連鎖の末端で参照");
second.nums[1].drawFrom(Direction.left,1);
const partial = new ResultLog([0],[2],hbc.logDraws.unchanged,"1I31");
readPartialExits(partial,second.nums,[1]);
check(second.evidence.record(second.nums,second.nums,partial,2).join() === "0",
    "部分連鎖の島外への参照は2本通知から1本引いた後も同じ通知元");
second.nums[1].clearDeadEnd(Direction.left);
check(second.evidence.record(second.nums,second.nums,partial,3).length === 0,"取り消した通知を継承しない");

const labels = reasonLabels([
    {kind:"vertex",values:[3,1,2],blue:[2]},
    {kind:"omit",values:[true]},
    {kind:"without",values:[false]},
    {kind:"result",values:[1,2]},
],id => ({x:id,y:0}));
check(labels[0].startsWith("1行3列　") && labels[1].startsWith("場合1　") &&
    labels[2].startsWith("場合2　") && labels[3].startsWith("両場合からの結論　"),"座標と場合分けの表示");
