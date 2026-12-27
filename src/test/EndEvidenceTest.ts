import { stepBreakdown } from "../input/ScoreDetails";
import { displayStars } from "../solver/Stars";
import { endComparison, inheritedCost } from "../solver/EndEvidence";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok:boolean, label:string) {
    if (!ok) throw new Error(label);
}
const p7143 = "hashi/17/17/3i3i3g3g3i3g3g2g4i3g2g2g3y3h1h2h1g2h2g3h3g3k4h2g2m4g2h2h2g3h2x2g2g3g3h1g2g2g3n5h3g2j3g3i1l3g3h4h2h4g3g3m3i2g2i2i2g6h1l2g3g3g2g3h2h3g2k2g4k1g1i3g3i3g2i2g3g3i3g2i1g3i3";
const sample = ratingSummary(p7143,4,{routeContinuation:false});
const {history} = sample;
const breakdown = stepBreakdown(sample,72);
check(breakdown.costs.filter(r=>r.index!==undefined).map(r=>r.index).join() === "69,71" &&
    breakdown.costs.at(-1)?.value === history[72].score+"点" &&
    breakdown.stars.at(-1)?.value.includes("★4.5") === true, "73手目の継承元と星を表示");
const [odd,bridge,gate,draw] = history.slice(69,73);
check(odd.code === "1I31" && odd.score === 6 && bridge.endDependencies.join() === "69" &&
    gate.endDependencies.join() === "69" && draw.endDependencies.join() === "71",
    "#7143 70→71と70→72→73を区別");
check(draw.baseScore === 5 && draw.endComparison?.totals.map(n => n?.toFixed(2)).join() === "44.00,58.04,68.00",
    "素点を変えず深さごとに係数を掛ける");
check(history[76].endDependencies.join() === "71", "同じ入口を別の数字から利用");
check(inheritedCost(6) === 6 && inheritedCost(9) === 9 && inheritedCost(18) === 11 &&
    inheritedCost(36) === 13, "9点を超えた分は倍増ごとに2点");
check(draw.score === Math.round((5 + 1.3 * inheritedCost(33) + 1.69 * 6)*100)/100 &&
    displayStars(draw.stars!) === 4.5 && gate.score === 40.8 && displayStars(gate.stars!) === 3.6,
    "深さ2だけ下限を適用し、素点33と6をそれぞれ一度だけ継承");
check(history.filter(s => s.code === "1X01").every(s => s.score === 1), "使い切りの固定点");
const p17338 = "hashi/11/11/3g3g3g3i3g1g2m4g2g2g3g1i2g4g2j24g3g1g2k2g1g3h4g23g2o3h3g3g2g23g1h1g2j2h2l3g3h3g3h3";
const notices = ratingSummary(p17338,4,{},"lookahead").history.slice(15,17);
check(notices.length === 2 && notices.every((s,i) => {
    const neighbor = [2,10][i];
    return s.code === "1T41" && s.checked[0] === 3 && s.targets[0] === neighbor &&
        s.draws.flat().every(n => n === 0) &&
        s.reasons?.some(r => r.kind === "notifyEnd" && r.candidates?.[0].join() === [neighbor,3].join());
}), "#17338 G1からE1・G3への通知に禁止の×を描かない");
check(notices[0].score === 5 && notices[1].score === 0 && notices[1].sharedWith === 15,
    "#17338 16・17手目の証明を共有し、最初の通知だけ採点する");
const diamond = [[],[0],[0],[2],[1,3]].map(endDependencies => ({endDependencies,score:2}));
const result = endComparison(diamond,4);
check(result.sources.length === 5 && result.sources[0].depth === 3 &&
    result.totals[0] === 10 && result.totals[2] === 2*(1+1.5*2+2.25+3.375),
    "共通の出典は最大深度で一度だけ加算");
check(endComparison([{score:null,endDependencies:[]},{score:2,endDependencies:[0]}],1)
    .totals.every(t => t === null), "未採点の根拠を0点にしない");
console.log("end evidence checks passed");
