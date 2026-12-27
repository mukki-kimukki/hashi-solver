import { allocations } from "../solver/Distributions";
import { edge } from "../solver/ColorBalance";
import { intersections } from "../solver/WideBalance";
import { HashiBoard } from "../solver/HashiBoard";
import { diagonalAB } from "../solver/DiagonalAB";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { stepBreakdown } from "../input/ScoreDetails";
import { displayStars } from "../solver/Stars";
import { abBreakdown } from "../solver/TechniqueScoring";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

const input = "hashi/21/21/2g3h2i3g2i3h4g3zg3i3g2h3g2h3g2i2zi2g5g4g2i3g2g2g3h3j3j2j3j3h4g5g2g3i3g2g5g3q1g1s3g2g2i2g2g3j3g6j2g3g4g2j2g3k2j3j2k1g2j1g5g4g2j3g2j2g2g2i2g1g2s3g2q2g4g4g3i3g3g5g2h2j3j2j3j2h2g4g4g2i3g2g2g2zi3i2g2h2g2h3g3i2zg2g3h3i2g4i2h3g3";
const nums = new HashiBoard(input).getNumDict()[0];
const graph = diagonalAB(nums,nums.map(n=>hbc.byDirection(d => n.getRemain4way()[d] ? n.getSurNumId()[d] : -1)));
check(graph, "初期盤面で斜め制約を保持");
function id(cell:string) {
    const x = cell.charCodeAt(0)-65, y = Number(cell.slice(1))-1;
    const n = nums.find(n=>n.getAddress().x === x && n.getAddress().y === y);
    check(n,cell);
    return n.getId();
}
function corner(cell:string,d:number) {
    const from = id(cell), adj = nums[from].getSurNumId();
    return graph!.conflict([from,adj[d]],[from,adj[(d+1)%4]]);
}
check(corner("F6",0)?.some(r=>r.kind==="diagonal" && r.blue?.includes(id("E5"))), "解説1 最低1本");
check(corner("F6",1)?.some(r=>r.kind==="diagonalAB" && r.values[2] && r.blue?.includes(id("G5"))),
    "解説2 受け先の②を使い切ると孤立");
check(corner("P6",0)?.some(r=>r.kind==="diagonalAB" && r.values[2] && r.blue?.join()===[id("O3"),id("M5")].join()),
    "解説3 2数字の収支から斜め制約を生成");
const cross = corner("P6",1);
check(cross?.some(r=>r.kind==="exclusive") && cross.some(r=>r.kind==="diagonalAB" && r.values.join()==="5,4,false"),
    "解説4 交差する出口の上限");
const linked = corner("F6",2);
check(linked?.some(r=>r.kind==="diagonalAB" && r.blue?.join()===[id("F6"),id("K11")].join() &&
    r.values.join()==="6,5,true") && linked.at(-1)?.kind==="diagonalMerge",
    "解説5・6 中央の斜め制約を収支に利用し、別の2条件と合わせて右下を禁止");
for (const cell of ["F6","P6","K11","F16","P16"]) {
    for (let d=0;d<4;d++) check(corner(cell,d),cell+" のL字禁止 "+d);
}
const result = graph.distributions();
check(result, "初期配分が成立");
const group = result.patterns[0];
check(group.ids.join() === ["F6","P6","K11","F16","P16"].map(id).join(), "直線型5数字を共有する②でまとめる");
const links = nums.flatMap(n=>([2,3] as const).flatMap(d=>n.getRemain4way()[d] ? [edge(nums,n.getId(),d)] : []));
const onlyThrees = allocations(nums,links,intersections(nums,links),(a,b)=>
    group.ids.includes(a[0]) ? graph.conflict(a,b) : undefined);
const local = onlyThrees?.patterns[0].local;
check(local?.join() === "1,2,8,15,16,23,29,30" && local.every(mask =>
    !(mask & 3) || !(mask & 24) || (mask & 9) === 9 || (mask & 18) === 18), "解説8 横断候補は必ず存在");
check(group.local.join() === "1,2,8,15,16,29,30" && corner("K16",0)?.some(r=>r.blue?.includes(id("J14"))),
    "中継点K16の左上禁止で23も除く");
check(group.adjacent.join() === "1,2,8,15,29,30" && group.masks.join() === "8", "全隣接・交差の順に照合");
for (const [cell,hands] of Object.entries({
    F6:"2010", K6:"1010", P6:"1020", K11:"1020", F11:"0011", F16:"0102", P16:"2010",
})) {
    const rows = result.domains[id(cell)];
    check(rows.length === 1 && rows[0].join("") === hands, "解説9・10 " + cell);
}
check(nums.every(n=>n.getHands4way().every(v=>v===0)), "候補照合中は盤面を変更しない");
check(!corner("Q15",0), "すべての角を一律に禁止しない");
const board = new HashiBoard(input);
check(board.solve(0)==="010", "AB連鎖後も仮定なしで完解");
const used = board.getResultLogArr().filter(log=>log.getResultCode()==="1M00" &&
    log.reasons?.some(r=>r.kind==="diagonalAB"));
check(used.map(log=>log.getTargetNumIdList()[0]).join() === ["Q15","E5","Q7","P6"].map(id).join(),
    "通常探索でAB由来の4手を記録");
const hands = board.getNumDict()[0].map(n=>n.getHands4way().join()).join();
check(board.solve(0,{abChain:false})==="010" && hands===board.getNumDict()[0].map(n=>n.getHands4way().join()).join(),
    "連携の有無で最終盤面は同じ");
const rated = ratingSummary(input,0);
const linkedSteps = rated.history.filter(s=>s.code==="1M00" && s.name.includes("AB原理"));
check(linkedSteps.map(s=>displayStars(s.stars!)).join() === "5.5,5.9,5.5,5.2" &&
    rated.rating?.techniqueFloor === 4.5 && rated.guarantee?.index === 10 &&
    displayStars(rated.rating.stars) === 5.7, "AB連携は領域・依存・合流を加点した後に最低保証");
const details = stepBreakdown(rated,11).stars;
check(details.some(s=>s.label.includes("依存1段") && s.label.includes("合流1か所") && s.value==="＋0.25"),
    "E5の4条件は1か所で合流");
const branches = abBreakdown("crossingChain",6,false,false,[
    {kind:"omit",values:[true]}, {kind:"propagation",values:[],forced:[[0,1]]},
    {kind:"propagation",values:[],forced:[[0,1]]}, {kind:"omit",values:[true]},
    {kind:"propagation",values:[],forced:[[2,3]]}
]);
check(branches.depth===0 && branches.combination===0.15, "同一必須辺は1回、両側の伝播は1合流");
check(linkedSteps.map(s=>s.draws[0].join("")).join()==="0110,1100,0011,0010", "方向別の確定本数");
check(linkedSteps.every(s=>s.reasons?.some(r=>r.kind==="diagonalLimit") && s.reasons.at(-1)?.kind==="add" &&
    s.checked.length===new Set(s.checked).size), "ABの根拠と連鎖の結論を記録");
check(!ratingSummary(input,0,{},"lookahead").history.some(s=>s.name.includes("AB原理")), "先読み優先では省略");

const other = "hashi/9/9/2g2i2g2o2g2i2g2o2i2g2g2q2k2o2g2g2g2g2";
const before = ratingSummary(other,0,{diagonalAB:false,routeContinuation:false}).history[4];
const after = ratingSummary(other,0,{routeContinuation:false}).history[4];
check(ratingSummary(other,0).history[4].code==="1G20", "#8455 標準設定では斜めABに先立ち使い切りを禁止");
check(before.code==="1C50" && after.code==="1C40" && after.targets[0]===9 && after.draws[0][2]===1 &&
    after.reasons?.map(r=>r.kind).join()==="diagonal,diagonalPair,diagonalAB,result", "#8455 E5から右に1本");
check(!ratingSummary(other,4,{},"lookahead").history.some(s=>s.reasons?.some(r=>r.kind==="diagonalAB")),
    "先読み優先では使わない");
