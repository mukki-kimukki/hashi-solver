import { logNames } from "./TechniqueRegistry";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import { DefResult, N4way, NumResult } from "../common/Types";
export namespace HashiConstants{
    export namespace DefaultNumLogics {
        const fullDraws = hbc.draws.map((draw): DefResult => Object.freeze([draw, hbc.resultCode.rc1X01]));

        export function useAll(limits: N4way): DefResult {
            const index = hbc.drawIndex(limits);
            if (index < 0) throw new RangeError(`Invalid bridge limits: ${limits}`);
            return fullDraws[index];
        }

        /** 同じ手筋・方向の結果は使い回し、探索中に書き換えない。 */
        function directionalResults(draws: readonly N4way[], code: string): readonly DefResult[] {
            return hbc.byDirection(dir => Object.freeze([draws[dir], code] as const));
        }

        export const rc1101 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1101);
        export const rc1121 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1121);
        export const rc1123 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1123);
        export const rc12111 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc12111);
        export const rc12112 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc12112);
        export const rc1221 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1221);
        export const rc1222 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1222);
        export const rc1226 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1226);
        export const rc13111 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc13111);
        export const rc13112 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc13112);
        export const rc1321 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1321);
        export const rc1323 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1323);
        export const rc1332 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1332);
        export const rc1422 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1422);
        export const rc1423 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1423);
        export const rc1431 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1431);
        export const rc1501 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1501);
        export const rc1521 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1521);
        export const rc1522 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1522);
        export const rc1611 = directionalResults(hbc.default4way.one0, hbc.resultCode.rc1611);
        export const rc1621 = directionalResults(hbc.default4way.plus1, hbc.resultCode.rc1621);

        export const logic7:DefResult = Object.freeze([hbc.default4way.all1, hbc.resultCode.rc1701]);
        export const logic0:DefResult = noDraw(hbc.resultCode.rc0000);
        export const rc1622:DefResult = Object.freeze([hbc.default4way.all1, hbc.resultCode.rc1622]);
        export const rc1631:DefResult = Object.freeze([hbc.default4way.all1, hbc.resultCode.rc1631]);
        export const rc9121:DefResult = noDraw(hbc.resultCode.rc9121);
        export const rc9123:DefResult = noDraw(hbc.resultCode.rc9123);
        export const rc9124:DefResult = noDraw(hbc.resultCode.rc9124);
        export const rc9221:DefResult = noDraw(hbc.resultCode.rc9221);
        export const rc9222:DefResult = noDraw(hbc.resultCode.rc9222);
        export const rc9321:DefResult = noDraw(hbc.resultCode.rc9321);
        function noDraw(code: string): DefResult {
            return Object.freeze([hbc.default4way.all0, code]);
        }

        export const result000 = {
            rc00011: noDraw(hbc.resultCode.rc00011),
            rc00012: noDraw(hbc.resultCode.rc00012),
            rc00013: noDraw(hbc.resultCode.rc00013),
            rc00014: noDraw(hbc.resultCode.rc00014),
            rc00015: noDraw(hbc.resultCode.rc00015),
            rc00016: noDraw(hbc.resultCode.rc00016),
            rc00017: noDraw(hbc.resultCode.rc00017),
            rc00018: noDraw(hbc.resultCode.rc00018),
            rc00019: noDraw(hbc.resultCode.rc00019),
            rc000110: noDraw(hbc.resultCode.rc000110),
            rc000111: noDraw(hbc.resultCode.rc000111),
            rc00021: noDraw(hbc.resultCode.rc00021),
            rc00022: noDraw(hbc.resultCode.rc00022),
            rc00023: noDraw(hbc.resultCode.rc00023),
            rc00024: noDraw(hbc.resultCode.rc00024),
            rc00025: noDraw(hbc.resultCode.rc00025),
            rc00026: noDraw(hbc.resultCode.rc00026),
            rc00027: noDraw(hbc.resultCode.rc00027),
            rc00028: noDraw(hbc.resultCode.rc00028),
            rc00029: noDraw(hbc.resultCode.rc00029),
            rc00031: noDraw(hbc.resultCode.rc00031),
            rc00032: noDraw(hbc.resultCode.rc00032),
            rc00033: noDraw(hbc.resultCode.rc00033),
            rc00034: noDraw(hbc.resultCode.rc00034),
            rc00035: noDraw(hbc.resultCode.rc00035),
            rc00036: noDraw(hbc.resultCode.rc00036),
            rc00041: noDraw(hbc.resultCode.rc00041),
            rc00042: noDraw(hbc.resultCode.rc00042),
            rc00043: noDraw(hbc.resultCode.rc00043),
            rc00044: noDraw(hbc.resultCode.rc00044),
            rc00045: noDraw(hbc.resultCode.rc00045),
            rc00046: noDraw(hbc.resultCode.rc00046),
            rc00051: noDraw(hbc.resultCode.rc00051),
            rc00052: noDraw(hbc.resultCode.rc00052),
            rc00053: noDraw(hbc.resultCode.rc00053),
            rc00061: noDraw(hbc.resultCode.rc00061),
        }
    }
    export const defaultNumResults = {
        checked: [[hbc.default4way.all0, hbc.resultCode.rc001], hbc.maxHint],
        remain0: [[hbc.default4way.all0, hbc.resultCode.rc002], 0],
        lack: [[hbc.default4way.all0, hbc.resultCode.rc901], 0],
    } as const satisfies Record<string, NumResult>;
    /** 
     * 1桁目:0は変化なし、1は確定あり、9は破綻
     * 2桁目:確定内容
     * Xは数字共通
     * Iは島手筋
     * 1~8は数字手筋
     * 3桁目以降は枝番
     * 全桁共通で9は破綻やソルバー設計エラー
     */ 
    export const resultDict = logNames;

}