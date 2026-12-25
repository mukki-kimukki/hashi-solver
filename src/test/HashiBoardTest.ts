import { HashiBoard } from "../solver/HashiBoard";
import { Num } from "../solver/Num";

// 仮定の盤面は探索後に破棄されるので、橋を受け取る時点で上限を確認する。
const board = new HashiBoard("hashi/9/9/2i4i2s3s3g1g4g2g2s1s2i2i2");
const drawTo = Num.prototype.drawTo;
let trialDraws = 0;
try {
  Num.prototype.drawTo = function (dir, hon, fromRemain) {
    const available = Math.min(this.getRemainSelf(), this.getRemain4way()[dir]);
    if (hon < 0 || hon > available) {
      throw new Error(`id=${this.getId()} dir=${dir} 残り${available}本に${hon}本追加`);
    }
    if (this.getDepth() > 0 && hon > 0) trialDraws++;
    return drawTo.call(this, dir, hon, fromRemain);
  };
  board.solve(1);
  if (!trialDraws) throw new Error("仮定中の橋を検証できませんでした");
} finally {
  Num.prototype.drawTo = drawTo;
}
console.log(`checked trial draws = ${trialDraws}`);
