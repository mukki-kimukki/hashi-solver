import { cutEdges } from "../solver/CutEdges";
import { HashiBoard } from "../solver/HashiBoard";
import { Level } from "../solver/Difficulty";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}
const nums = (input: string) => new HashiBoard(input).getNumDict()[0];
const square = nums("hashi/3/3/2g2i2g2");
check(!cutEdges(square).length, "環には切断辺がない");
// 上下それぞれを同じ島に縮約。左右の縦辺を並行辺として区別する。
square[1].setParentIslandId(0);
square[3].setParentIslandId(2);
check(!cutEdges(square).length, "並行辺は互いの迂回路");
square[3].setRemain1way(1,0);
const only = cutEdges(square);
check(only.length === 1 && only[0].from === 0 && only[0].to === 2, "逆端の禁止を反映");
const chain = nums("hashi/7/1/2g1g2g2");
check(!cutEdges(chain).length, "数字1を通過・飛び越しできず分断");
chain[1].setParentIslandId(0);
check(cutEdges(chain).length === 2, "数字単体の残り1本でも島の残りが2本以上なら候補");

const input = "hashi/13/13/3g2g1g3g1g2g3s3g1g3g5g4g1g3s3g4g3g1g3g4g3s2g1g4g2g1g3g1s1g2g5g1g2g1g2s3g1g4g3g5g4g3s3g3g3g1g2g1g2";
const board = new HashiBoard(input);
check(cutEdges(board.getNumDict()[0]).length === 34, "初期盤面の35頂点・34辺");
const old = HashiBoard.analyzeDifficulty(input, { cutEdges:false });
check(old.steps.filter(s => s.level >= Level.trial).length === 18, "導入前の仮定18回");
const report = HashiBoard.analyzeDifficulty(input, { maxLevel:Level.cutEdge });
check(report.solved && report.solvedAt === Level.basicCutEdge && report.comparison === null, "仮定なしで完解、採点保留");
const cuts = report.steps.filter(s => s.code === hbc.resultCode.rc1G00);
check(cuts.length === 13 && cuts.every(s => s.effort === null &&
    s.draws[0].reduce((sum,n) => sum+n,0) === 1), "切断辺は1回1本、認識負荷は未設定");
check(board.solve(0) === hbc.resultCode.rc010, "通常求解も仮定なしで完解");
// 同じ四角形でも一つの②の残りが1になると、拡張だけが迂回路を除外する。
const loop = nums("hashi/3/5/1k2g2i2g2");
loop[0].execLogic([0,0,0,1]);
loop[1].drawTo(1,1,0);
loop[0].setParentIslandId(1);
check(!cutEdges(loop,"basic").length && cutEdges(loop,"extended").length === 2, "非1の残り1本は拡張だけで除外");
const easy = "hashi/9/9/1g1g1g1g1o2g4g3g3g3o1g1g1g1g3o3g3g4g3g3o1g1g1g1g1";
const path = HashiBoard.analyzeDifficulty(easy);
const normal = new HashiBoard(easy);
check(normal.solve(0) === "010" && normal.getResultLogArr().some(l => l.getResultCode() === "1G00"), "通常求解の基本切断辺");
const disabled = new HashiBoard(easy);
check(disabled.solve(0,{cutEdges:false}) === "010" &&
    !disabled.getResultLogArr().some(l => l.getResultCode().startsWith("1G")), "通常求解で両段階を無効化");
check(path.solvedAt === Level.local && path.counts["1G00"] === 9 && path.steps.length === 24, "#5784 の一本道");
const prefix = HashiBoard.analyzeDifficulty(easy, {maxLevel:Level.basicCutEdge});
check(!prefix.solved && prefix.steps.length === 10 &&
    JSON.stringify(prefix.steps) === JSON.stringify(path.steps.slice(0,10)), "基本段階までの手順一致");
const mixed = "hashi/9/9/3g3h3h2g2h3h2g3o3g2g2h24i2l2h7g2g3k2g3g1g2g3i2g2g1g2g2";
const both = HashiBoard.analyzeDifficulty(mixed);
check(both.solvedAt === Level.cutEdge && both.counts["1G00"] === 1 && both.counts["1G01"] === 1, "#4365 両段階を使う");
check(!HashiBoard.analyzeDifficulty(mixed,{maxLevel:Level.chain}).solved, "連鎖段階では拡張を使わない");
const plain = HashiBoard.analyzeDifficulty(mixed,{cutEdges:false});
check(!plain.counts["1G00"] && !plain.counts["1G01"], "両段階を無効化");
console.log("cut edge checks passed");
