import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { BranchLabel, BranchOutcome } from "../solver/ResultLog";
import { edgeLog, SolveHistory } from "../solver/SolveHistory";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const change = {from: 0, to: 1, dir: 2, limit: 0};
const details = {checked: [0,1], code: "1G11"};
const blocked = edgeLog([change],details);
const existing = edgeLog([change],{...details,mark:"none"});
check(blocked.getResult4wayList()[0][2] === -1 && blocked.getResult4wayList()[1][0] === -1,
    "空き辺の両側に×を表示");
check(existing.getTargetNumIdList().join() === "0,1" && existing.getResult4wayList().length === 1 &&
    existing.getResult4wayList()[0].every(n => !n), "2本目の禁止では既存の橋に×を重ねない");
const batch = edgeLog([change,{from:1,to:2,dir:3,limit:1}],{checked:[0,1,2],code:"1G04"});
check(batch.getTargetNumIdList().join() === "0,1,1,2" && batch.getResult4wayList().length === 4 &&
    batch.getResult4wayList().slice(2).every(row => row.every(n => !n)), "一括上限の表示順");
const drawn = edgeLog([{...change,draw:hbc.default4way.plus1[2]}],{checked:[0,1],code:"1G05"});
check(drawn.getTargetNumIdList().join() === "0" && drawn.getResult4wayList()[0][2] === 1,
    "描画と残り上限の更新が同時なら橋を表示");

const history = new SolveHistory();
const main = history.main;
history.beginTrial(1);
history.trialBlock(1,0,1,2);
history.markPairCheck(1);
history.beginTrial(2);
history.trialBlock(2,1,2,3);
const inner = history.branch(2,BranchLabel.remain0,BranchOutcome.contradiction);
history.trialDraw(1,1,3,"1T19",inner);
const outer = history.branch(1,BranchLabel.nestedRemain0,BranchOutcome.contradiction);
history.trialDraw(0,0,2,"1T39",outer);
history.beginTrial(1);
history.trialDraw(1,0,2,"1T2S");
const saved = main[0].getBranches()[0];
check(saved.logs.length === 2 && saved.assumption?.getResultCode() === "1T1S" &&
    saved.assumption.checkDeadEndPairsAfter && saved.logs[1].getBranches()[0].logs.length === 1,
    "次の仮定で保存済みの証明と上限再検査位置を失わない");
history.reset();
check(main === history.main && main.length === 0, "再求解で本線の参照を保つ");
