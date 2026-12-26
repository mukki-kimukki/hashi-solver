import { compareScores, ratePuzzle } from "../solver/PuzzleRating";
import type { AnalysisStep } from "../solver/StepEffort";
import { Level } from "../solver/TechniqueStages";
import { scoreTechniques } from "../solver/TechniqueScoring";
import { HashiBaseConstants as hbc } from "../solver/HashiBaseConstants";

function check(ok: boolean, message: string) {
    if (!ok) throw new Error(message);
}

const basic: AnalysisStep = {
    code:"1X01", level:Level.capacity, checked:[0], targets:[0], draws:hbc.logDraws.plus1[2],
    endDependencies:[], effort:{hints:[0],adjusted:[],cost:1}, proof:null, search:undefined,
};
function analysis(steps: AnalysisStep[]) {
    return {steps,hintCount:20,comparison:compareScores(steps,true)};
}

// 問題の下限は個々の星と順位を変更しない。
const many = {...basic,search:{points:64,candidates:1,already:false}};
const loaded = ratePuzzle(analysis([many,basic]),"technique");
check(loaded.rating?.stars === 3.1 && loaded.scores[0].stars === 1 && loaded.top === 0, "探索負荷と順位");
const wide: AnalysisStep = {...basic,code:"1C50",level:Level.ab,ab:{kind:"wideAB",crossing:false}};
check(!ratePuzzle(analysis([wide]),"technique").guarantee, "小規模な広域ABが1回");
const repeated = ratePuzzle(analysis([wide,wide,basic]),"technique");
check(repeated.guarantee?.index === 0 && repeated.rating?.techniqueFloor === 4.5 &&
    repeated.rating.baseStars < repeated.rating.stars, "広域ABの反復による最低保証");

// 深さ2の使い切りは下限を優先。中間の継承点は二重に足さない。
const gate = {...basic,code:"1G02",level:Level.cutEnd,effort:{hints:[0],adjusted:[],cost:18}};
const original = [gate,{...gate,endDependencies:[0]},{...basic,endDependencies:[1]}];
const scored = scoreTechniques(original).scores;
check(scored[2].baseScore === 1 && scored[2].score === 33.89 && scored[2].stars === 4,
    "素点1 + 圧縮後11×1.3 + 圧縮後11×1.3²");
check(scored[2].endComparison?.sources[1].score === 18, "継承前の素点を使う");

const notice: AnalysisStep = {...basic,code:"1T41",level:Level.trial,proofIndex:0,
    proof:{assumption:"1T4S",origin:0,terminal:"singleExit",target:0,direction:hbc.default4way.minus1[0],
        hands:[],witness:[0],removed:[],weighted:3,product:"3",
        steps:[{index:0,code:"singleExit",targets:[0],draw:hbc.default4way.all0,hints:[0,1],adjusted:[0],cost:3}]}};
const input = analysis([notice,notice]);
const normal = ratePuzzle(input,"technique");
const lookahead = ratePuzzle(input,"lookahead");
check(lookahead.scores[1].sharedWith === 0 && lookahead.scores[1].score === 0 &&
    lookahead.scores[1].stars === null && lookahead.rating?.leaders.length === 1, "同じ証明の重複除外");
check(normal.rating?.adjustment.delta === 0 && lookahead.rating?.adjustment.total === 2 &&
    lookahead.rating.adjustment.delta === -0.078 && normal.scores[0].stars === lookahead.scores[0].stars,
    "同じ履歴で先読み補正だけを変更");
check(compareScores([{...notice,proof:null}],true) === null &&
    compareScores([{...basic,code:"1G00",level:Level.basicCutEdge,effort:null}],true) === null &&
    compareScores([basic],false) === null, "未採点と未完");
