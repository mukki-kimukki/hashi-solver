import { displayStars } from "./Stars";
import { ratePuzzle, usageStats, type RatingMode } from "./PuzzleRating";
import { trialHistory, trialName } from "./TrialHistory";
import { BalanceOptions, Level } from "./Difficulty";
import { HashiBoard } from "./HashiBoard";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { techniqueLabel } from "./TechniqueLabel";
import { stages, skipLateTechniques } from "./TechniqueStages";
export { ratingModes, type RatingMode } from "./PuzzleRating";

// 仮定内の採用手は元の手番号（開始を0）で引けるようにする。
interface ProofHints {
    [step:number]: { hints:number; adjusted:number; children?:ProofHints };
}
function proofHintsFor(proof:import("./ThinkingCost").TrialProof):ProofHints {
    const result:ProofHints = {};
    for (const s of proof.steps) result[s.index+1] = {
        hints:s.hints.length, adjusted:s.adjusted.length,
        children:s.inner && proofHintsFor(s.inner),
    };
    return result;
}

function depthLabel(depth: number): string {
    return depth <= 1 ? "先読み" : trialName(depth, true);
}

export function ratingSummary(url: string, maxTrialDepth = 4, balance: BalanceOptions = {}, mode: RatingMode = "technique") {
    if (mode === "lookahead") balance = { ...balance, ...skipLateTechniques };
    const analysis = HashiBoard.analyzeDifficulty(url, { ...balance, cutPreview: "C", maxTrialDepth });
    const {hintCount,steps,solved,solvedAt,result,comparison:c,white} = analysis;
    const {scores,guarantee,rating,top} = ratePuzzle(analysis,mode);
    // Workerからは再生に必要な値だけを渡す。仮定の生ログや証明木は転送しない。
    // 表示用の集計材料だけを履歴と同順に渡す。証明の各手は既存の branch を参照する。
    const explanations = steps.map(({level,effort,ab,cutScore,cutRadius,passage,routeLoad,wallNonStandard,proof,history}) => ({
        proofHints:history && proof ? proofHintsFor(proof) : undefined,
        level, hints:effort?.hints.length, adjusted:effort?.adjusted.length, ab, cutScore, cutRadius, passage, routeLoad, wallNonStandard,
    }));
    const history = steps.map((step,i) => ({
        code:step.code, search:step.search, endDependencies:step.endDependencies, reasons:step.reasons,
        checked:step.checked, targets:step.targets, draws:step.draws,
        branch:step.history && trialHistory(step.history,step.proof),
        name:techniqueLabel(step.code,step.reasons) + (step.ab?.crossing ? "（交差考慮）" : ""),
        ...scores[i],
    }));
    const {levelCounts,totals,depths,hardest} = usageStats(steps,history);
    const counts = Object.values(Level).flatMap(level => {
        const n = levelCounts.get(level);
        return n ? [stages[level].name + " " + n + "回"] : [];
    });
    for (const d of depths) counts.push(depthLabel(d) + " " + totals.get(d)!.count + "回");
    const details: string[] = [];
    const contradiction = result.startsWith(hbc.resultKind.contradiction);
    let title = solved ? "採点保留" : contradiction ? "判定中に矛盾" : "未完";
    let summary = "判定 " + steps.length + "手";
    if (balance.noLoop) details.push("ループ禁止。二重橋は1経路として数えます。");
    if (white) details.push(balance.allowZeroWhite ? "0本の白丸を許可します。" : "すべての白丸をつなぎます。");
    if (c && solvedAt !== null) {
        const deepest = depths.at(-1);
        const stage = deepest ? depthLabel(deepest) : stages[solvedAt].name;
        title = (deepest ? stage : "通常手筋") + "　" + (rating?.score ?? c.score) + "点";
        summary += "　" + stage + "までで完解";
        if (top >= 0) {
            const step = history[top];
            details.push("最難手（同点時は最初）　判定 " + (top + 1) + "手目　" +
                step.name);
        }
        details.push("★の整数部分は難易度1〜5、小数部分はその中での難しさです。問題の基本評価は表示補正前の上位3手を60%・25%・15%で平均し、最難手からの低下を最大0.4に抑えます。各手の点数は、ヒントの読み取りや先読みに必要な思考負荷の目安です。");
        if (rating) {
            const {load,floor,adjustment,techniqueFloor} = rating;
            const {proofHints} = adjustment;
            const star = (v:number) => "★" + displayStars(v).toFixed(1);
            if (proofHints.length) {
                const signed = (adjustment.delta > 0 ? "+" : "") + adjustment.delta.toFixed(3);
                details.push("先読み " + proofHints.length + "回。盤面" + hintCount + "個＋証明で参照したヒント延べ" +
                    adjustment.total + "個。基本評価" + star(rating.baseStars) + "の内部値を" + signed +
                    "補正（証明ごとに重複を除外）。");
            }
            details.push("探索負荷 " + load + "点（下限" + star(floor) + "）。" +
                (proofHints.length ? "先読み補正後の評価" : "基本評価" + star(rating.baseStars)) +
                "と下限の高い方を採用します。問題全体の補正は最難手の点数には含めません。");
            if (guarantee) {
                details.push("判定 " + (guarantee.index + 1) + "手目（" + guarantee.reason +
                    "）により、問題全体の下限は" + star(techniqueFloor) + "です。");
            }
        }
        if (history.some(s => s.score !== s.baseScore)) {
            details.push("行き止まりの通知元は9点超を圧縮して依存1段ごとに×1.3。深さ2以上の手は★4.5以上です。履歴の点数を押すと継承元の手順へ移動できます。");
        }
        const scores = ["通常手筋の最高点 " + hardest];
        for (const d of depths) {
            const { max, sum } = totals.get(d)!;
            scores.push(depthLabel(d) + "の最高点 " + max + (d > 1 ? "（合計 " + sum + "）" : ""));
        }
        details.push(scores.join("　／　"));
    } else {
        summary += solved ? "　証明不足のため未採点" : "　" + techniqueLabel(result);
    }
    if (mode === "lookahead") {
        details.push("カットの偶奇、接続経路の本数制限、市松塗り・島の塗り分け、AB原理、交差連鎖、全域木の判定を省きます。");
    }
    if (counts.length) details.push(counts.join("　／　"));
    if (c?.preview) details.push("C方式の試算では末端の辺を距離1とし、基本切断辺は距離、拡張切断辺は（距離＋1）×5点です。");
    details.push("初期盤面から独立に判定します。仮定深度 " + maxTrialDepth + "（" +
        (maxTrialDepth === 0 ? "仮定なし" : maxTrialDepth === 1 ? "先読みのみ" : depthLabel(maxTrialDepth) + "まで") +
        "）。単独の先読みだけ手順加重し、多段仮定は最終段も含めすべて×1です。手数は通常の解答履歴と異なる場合があります。同じ仮定の通知はまとめて1回と数えます。");
    return { history, explanations, guarantee, top, rating, title, summary, details, warning: !c, preview: !!c?.preview };
}

export type RatingSummary = ReturnType<typeof ratingSummary>;
