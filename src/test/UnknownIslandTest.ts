import { Direction, Directions } from "../common/Types";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";
import { HashiBoard } from "../solver/HashiBoard";
import { ratingSummary } from "../solver/RatingSummary";

function check(ok: boolean, message: string) {
	if (!ok) throw new Error(message);
}

// 自作の唯一解の盤面。橋は数字ID順、右・下方向の [引き元, 引き先, 本数]。
const cases: [string, number[][]][] = [
	["hashi/5/5/2j3t.21h", [[0,1,2],[1,2,1],[2,3,1],[3,4,1]]],
	["hashi/5/5/2.x21i", [[0,1,1],[0,2,1],[2,3,1]]],
	["hashi/5/5/g2.k1i23m4g41", [[0,5,2],[1,3,1],[2,4,1],[3,4,1],[4,6,1],[5,6,2],[6,7,1]]],
	["hashi/5/5/j224h3q.h1", [[0,3,2],[1,2,2],[2,3,1],[2,4,1],[4,5,1]]],
	["hashi/5/5/.3g3l34l1h21h", [[0,3,1],[1,2,2],[1,4,1],[2,5,1],[3,4,2],[4,6,1],[6,7,1]]],
	["hashi/10/10/g2h4h3h2h2g.q2r2h.g1i2p3h4g3g4g4p1h2h1h1j1h2h", [
		[0,1,2],[1,2,2],[2,6,1],[3,4,1],[3,7,1],[4,5,1],[6,14,1],[7,11,1],[8,12,1],[9,13,1],
		[10,15,2],[11,12,1],[11,16,1],[12,13,1],[12,17,1],[13,14,1],[14,15,1],[14,21,1],[15,19,1],[17,18,1],[20,21,1],
	]],
	["hashi/10/10/3g2j.k1g3l2l12v2g3i3g.j3g3p1g2g1g32q3h4i2", [
		[0,1,1],[0,7,2],[1,5,1],[2,8,1],[3,4,1],[4,11,2],[5,13,1],[6,9,1],[8,9,1],[9,17,1],
		[10,11,2],[10,14,1],[11,15,1],[12,13,1],[12,18,2],[13,19,1],[15,20,1],[16,17,1],[17,21,1],[19,20,2],[20,21,1],
	]],
];
const disabled = /^(1C|1I3|1G0[3-6]|1M00|1W00)/;
let usedUnknown = false;
for (const [url, expected] of cases) {
	const board = new HashiBoard(url);
	const nums = board.getNumDict()[hbc.rootDepth];
	check(nums.filter(n => n.isUnknown()).length === url.split(".").length - 1, "数字なしの島の読み込み");
	const rating = ratingSummary(url);
	check(!rating.warning, "難易度判定 " + url);
	check(rating.history.every(s => !disabled.test(s.code)), "数字の合計・偶奇を使う手筋 " + url);
	for (const step of rating.history.filter(s => s.code === hbc.resultCode.rc1U01)) {
		check(step.score === 1 && step.stars === 1, "数字なしの島の採点");
		usedUnknown = true;
	}
	const hands = nums.map(() => [0,0,0,0]);
	for (const step of rating.history) {
		step.draws.forEach((draw, i) => {
			const from = step.targets[i];
			for (const dir of Directions) {
				if (draw[dir] <= 0) continue;
				const to = nums[from].getSurNumId()[dir];
				hands[from][dir] += draw[dir];
				hands[to][hbc.opposite[dir]] += draw[dir];
			}
		});
	}
	const bridges = (counts: readonly (readonly number[])[]) => nums.flatMap((n, id) =>
		[Direction.right, Direction.down].filter(dir => counts[id][dir] > 0)
			.map(dir => [id,n.getSurNumId()[dir],counts[id][dir]]));
	check(JSON.stringify(bridges(hands)) === JSON.stringify(expected), "難易度判定の橋 " + url);
	check(board.solve(4) === hbc.resultCode.rc010, "完解 " + url);
	check(JSON.stringify(bridges(nums.map(n => n.getHands4way()))) === JSON.stringify(expected), "解答の橋 " + url);
	check(board.getResultLogArr().every(log => !disabled.test(log.getResultCode())), "通常解答の手筋 " + url);
}
check(usedUnknown, "数字なしの島の手筋");
console.log("UnknownIslandTest passed");
