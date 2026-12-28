import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";
import { displayStars } from "../solver/Stars";
import { threeEdgeCut } from "../solver/ThreeEdgeCut";
import { skipLateTechniques } from "../solver/TechniqueStages";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const url = "hashi/13/13/1g3g3g3g3g4g2s3i3i2i3s3g4g3i1g2g2s2k6k2s2g2g1i3g4g3s2i2i2i3s3g3g2g3g3g2g1";
const board = new HashiBoard(url);
check(board.solve(0,{threeEdgeCut:false}) === "091", "3辺カットの直前まで進める");
const move = threeEdgeCut(board.getNumDict()[0]);
check(move?.from === 17 && move.to === 18 && move.limit === 1, "A7–G7は1本まで");
check(board.solve(0) === "010" && board.getResultLogArr()[36].getResultCode() === "1G18",
    "#4018 通常解答も仮定なし");
const result = ratingSummary(url,0);
const step = result.history[36];
check(!!result.rating && result.history.length === 70 && !result.history.some(s => s.branch) &&
    step.code === "1G18" && displayStars(step.stars!) === 5 && step.draws.flat().every(v => v === 0) &&
    result.history[37].targets[0] === 18 && result.history[37].draws[0][2] === 1,
    "#4018 37手目の上限1には×を描かず、38手目は⑥から右に1本");
const region = step.reasons?.find(r => r.kind === "threeExits");
check(region?.blue?.join() === "20,21,26,30,31" && region.values.join() === "8,2" &&
    step.reasons?.find(r => r.kind === "exitFull")?.blocked?.join() === "17,20" &&
    step.reasons?.find(r => r.kind === "conflict")?.blocked?.join() === "12,21" &&
    step.reasons?.find(r => r.kind === "exitCapacity")?.values.join() === "2,1,2",
    "左下は最低2本。A7の消費とC列の交差で残る出口は最大1本");
check(!ratingSummary(url,0,skipLateTechniques).history.some(s => s.code === "1G18"), "先読み優先は対象外");
const small = new HashiBoard("hashi/3/2/221221").getNumDict()[0];
check(threeEdgeCut(small)?.limit === 1, "出口を共有する2数字の使い切りを避ける");
small[1].drawTo(0,1,small[0].drawFrom(2,1));
small[1].setParentIslandId(0);
check(threeEdgeCut(small)?.limit === 0, "既存の1本がある場合は追加だけを禁止");
check(!threeEdgeCut(new HashiBoard("hashi/3/2/22122.").getNumDict()[0]), "白丸を含む領域は偶奇判定しない");
