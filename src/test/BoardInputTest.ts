import { BoardInputError, CommonFunctions } from "../common/CommonFunctions";
import { HashiBoard } from "../solver/HashiBoard";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

for (const url of [
    "hashi/3/1/101", "hashi/1/1/9", "hashi/1/1/a", "hashi/1/1/f", "hashi/1/1/?",
    "hashi/3/1/i", "hashi/3/1/11", "hashi/3/1/11h", "hashi/2/1/111", "hashi/2/1/11g",
    "hashi/0/1/1", "hashi/1/2x/11", "hashi/2.5/1/11", "hashi/2/1/", "hashi/2/1/11//",
    "hashi/257/1/1", "hashi/101/100/1", "hashi/1/9999999999999/1", "https://puzz.link/p?slither/2/1/11",
]) {
    try {
        new HashiBoard(url);
        throw new Error("不正な入力を受理 " + url);
    } catch (error) {
        if (!(error instanceof BoardInputError)) throw error;
    }
}
for (const prefix of ["", "hashi/", "https://puzz.link/p?hashi/", "https://pzprxs.vercel.app/p?hashi/",
    "https://puzz.link/p?hashi/v:/", "https://puzz.link/p?hashikake/"]) {
    const url = " " + prefix + "5/1/1g.g1/ ";
    const data = CommonFunctions.decodeBoard(url,0,-1);
    check(data.count === 3 && data.ids[0].join() === "0,-1,1,-1,2", "空白と白丸のID");
    check(CommonFunctions.decodeUrl(url)[0].join() === "1,-1,36,-1,1", "従来の空白表現");
}
check(CommonFunctions.decodeBoard("hashi/22/1/8z.",0).count === 2, "20マスの空白と白丸");
check(CommonFunctions.decodeBoard("100/100/1" + "z".repeat(499) + "y",0).count === 1, "面積上限");
check(new HashiBoard("hashi/3/1/.1.").solve(4) === "9H0", "形式が正しい解なしの問題も受理");

const p4018 = "hashi/13/13/1g3g3g3g3g4g2s3i3i2i3s3g4g3i1g2g2s2k6k2s2g2g1i3g4g3s2i2i2i3s3g3g2g3g3g2g1";
const board = new HashiBoard(p4018);
const nums = board.getNumDict()[0], logs = board.getResultLogArr();
// 3辺カットを省き、深度によって仮定履歴と未解答が切り替わる条件を維持する。
const legacy = {threeEdgeCut:false};
for (const depth of [4,0,1,4]) {
    const fresh = new HashiBoard(p4018);
    const result = board.solve(depth,legacy);
    check(result === fresh.solve(depth,legacy) && result === (depth ? "010" : "091"), "#4018 深度ごとの結果");
    check(nums === board.getNumDict()[0] && logs === board.getResultLogArr(), "画面の参照を維持");
    check(JSON.stringify(logs) === JSON.stringify(fresh.getResultLogArr()), "仮定の分岐を含む履歴を初期化");
    check(JSON.stringify(board.getNumDict()) === JSON.stringify(fresh.getNumDict()), "仮定盤面・行き止まりも再構築");
}
const white = new HashiBoard("hashi/3/1/.1.");
check(white.solve(4) === "9H0" && white.solve(4,{allowZeroWhite:true}) === "093" &&
    white.solve(4) === "9H0", "白丸の0本許可を切り替えて再求解");
console.log("board input and repeat solve checks passed");
