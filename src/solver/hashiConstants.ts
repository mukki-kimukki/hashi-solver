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
     export const resultDict =  new Map<string, string>([
        [hbc.resultCode.rc000,'変化なし'],
        [hbc.resultCode.rc001,'チェック済み'],
        [hbc.resultCode.rc002,'残り0本'],
        [hbc.resultCode.rc010,'正常終了'],
        [hbc.resultCode.rc020,'仮定成功'],
        [hbc.resultCode.rc091,'未解答（引き残り）'],
        [hbc.resultCode.rc092,'未解答（孤立）'],
        [hbc.resultCode.rc093,'複数解あり'],
        [hbc.resultCode.rc9H0,'矛盾・白ヒントを含む盤面に解がない'],
        [hbc.resultCode.rc1H00,'数字の残り本数から確定'],
        [hbc.resultCode.rc1H01,'交差する橋を禁止'],
        [hbc.resultCode.rc1H02,'全体をつなぐ唯一の経路'],
        [hbc.resultCode.rc1H04,'孤立する白丸間の橋を禁止'],
        [hbc.resultCode.rc1H03,'候補を比較して共通する本数を確定'],
        [hbc.resultCode.rc1I31,'奇数連鎖の行き止まり'],
        [hbc.resultCode.rc1I32,'偶数連鎖の孤立回避'],
        [hbc.resultCode.rc1I00,'島の出口限定'],
        [hbc.resultCode.rc1T01,'0本仮定'],
        [hbc.resultCode.rc1T02,'線引き仮定'],
        [hbc.resultCode.rc1T031,'引き切り行き止まり仮定残り1方向'],
        [hbc.resultCode.rc1T032,'引き切り行き止まり仮定'],
        [hbc.resultCode.rc1W00,'壁際はさみうち'],
        [hbc.resultCode.rc1M00,'最低本数チェイン'],
        [hbc.resultCode.rc1G00,'基本切断辺'],
        [hbc.resultCode.rc1G01,'拡張切断辺'],
        [hbc.resultCode.rc1G02,'入口の使い切りで行き止まり'],
        [hbc.resultCode.rc1G03,'2辺カットの偶奇で橋を追加'],
        [hbc.resultCode.rc1G04,'全域木の本数制限'],
        [hbc.resultCode.rc1G05,'1辺カットの偶奇で1本に確定'],
        [hbc.resultCode.rc1G07,'複数の出口を使い切る橋を禁止'],
        [hbc.resultCode.rc1G08,'交差による全域木の辺数制限'],
        [hbc.resultCode.rc1G09,'交差と閉路による全域木の辺数制限'],
        [hbc.resultCode.rc1G10,'接続経路の本数制限で橋を追加'],
        [hbc.resultCode.rc1G12,'単一出口領域の内部切断辺を確定'],
        [hbc.resultCode.rc1G14,'迂回経路の本数制限で橋を追加'],
        [hbc.resultCode.rc1G13,'単一出口領域で腕の使い切りを禁止'],
        [hbc.resultCode.rc1G11,'接続経路の本数制限で追加を禁止'],
        [hbc.resultCode.rc1G06,'1辺カットの偶奇で2本に確定'],
        [hbc.resultCode.rc1C00,'市松塗りで橋を追加'],
        [hbc.resultCode.rc1C01,'市松塗りで追加を禁止'],
        [hbc.resultCode.rc1C02,'市松塗りで上限を1本に限定'],
        [hbc.resultCode.rc1C10,'島の塗り分けで橋を追加'],
        [hbc.resultCode.rc1C11,'島の塗り分けで追加を禁止'],
        [hbc.resultCode.rc1C12,'島の塗り分けで上限を1本に限定'],
        [hbc.resultCode.rc1C20,'基本AB原理で橋を追加'],
        [hbc.resultCode.rc1C21,'基本AB原理で追加を禁止'],
        [hbc.resultCode.rc1C22,'基本AB原理で上限を1本に限定'],
        [hbc.resultCode.rc1C30,'拡張AB原理で橋を追加'],
        [hbc.resultCode.rc1C31,'拡張AB原理で追加を禁止'],
        [hbc.resultCode.rc1C32,'拡張AB原理で上限を1本に限定'],
        [hbc.resultCode.rc1C40,'局所AB原理で橋を追加'],
        [hbc.resultCode.rc1C41,'局所AB原理で追加を禁止'],
        [hbc.resultCode.rc1C42,'局所AB原理で上限を1本に限定'],
        [hbc.resultCode.rc1C50,'広域AB原理で橋を追加'],
        [hbc.resultCode.rc1C51,'広域AB原理で追加を禁止'],
        [hbc.resultCode.rc1C52,'広域AB原理で上限を1本に限定'],
        [hbc.resultCode.rc1C60,'AB原理の交差連鎖で橋を追加'],
        [hbc.resultCode.rc1C61,'AB原理の交差連鎖で追加を禁止'],
        [hbc.resultCode.rc1C62,'AB原理の交差連鎖で上限を1本に限定'],
        [hbc.resultCode.rc1X01,'使い切り'],
        [hbc.resultCode.rc1101,'1-壁*3'],
        [hbc.resultCode.rc1121,'1-孤立1*3'],
        [hbc.resultCode.rc1122,'1-壁*1+孤立1*2'],
        [hbc.resultCode.rc1123,'1-壁*2+孤立1*1'],
        [hbc.resultCode.rc1124,'1-壁*2+孤立1*1+1引き孤立1*1'],
        [hbc.resultCode.rc1211,'2-0*2+1隣接*1'],
        [hbc.resultCode.rc1221,'2-壁*1+孤立1*2'],
        [hbc.resultCode.rc1222,'2-壁*2+孤立2*1'],
        [hbc.resultCode.rc1223,'2-壁*2+孤立2*2'],
        [hbc.resultCode.rc1231,'2-壁*2+1隣接*1+孤立2*1'],
        [hbc.resultCode.rc1301,'3-壁*2'],
        [hbc.resultCode.rc1311,'3-0*1+1隣接*2'],
        [hbc.resultCode.rc1321,'3-壁*1+孤立1隣接*1+孤立2*1'],
        [hbc.resultCode.rc1322,'3-壁*1+孤立1隣接*1+孤立2*2'],
        [hbc.resultCode.rc1323,'3-孤立1*3'],
        [hbc.resultCode.rc1331,'3-壁*1+孤立1隣接*2+孤立2*1'],
        [hbc.resultCode.rc1411,'4-0*1+1隣接*1'],
        [hbc.resultCode.rc1412,'4-1隣接*3'],
        [hbc.resultCode.rc1421,'4-壁*1+孤立2*2'],
        [hbc.resultCode.rc1422,'4-壁*1+孤立2*3'],
        [hbc.resultCode.rc1423,'4-孤立1*2+孤立2*1'],
        [hbc.resultCode.rc1424,'4-孤立1*2+孤立2*2'],
        [hbc.resultCode.rc1431,'4-1隣接+1+孤立2*2'],
        [hbc.resultCode.rc1501,'5-0*1'],
        [hbc.resultCode.rc1511,'5-1隣接*2'],
        [hbc.resultCode.rc1521,'5-孤立1+孤立2*2'],
        [hbc.resultCode.rc1522,'5-孤立1+孤立2*3'],
        [hbc.resultCode.rc1531,'5-1隣接*1+孤立1隣接*1+孤立2*2'],
        [hbc.resultCode.rc1532,'5-孤立1隣接*2+孤立2*2'],
        [hbc.resultCode.rc1611,'6-1隣接*1'],
        [hbc.resultCode.rc1621,'6-孤立2*3'],
        [hbc.resultCode.rc1622,'6-孤立2*4'],
        [hbc.resultCode.rc1631,'6-1隣接*1+孤立2*3'],
        [hbc.resultCode.rc1701,'7-デフォルト'],
        [hbc.resultCode.rc901,'破綻（本数不正）'],
        [hbc.resultCode.rc902,'破綻（孤立）-引き未完了'],
        [hbc.resultCode.rc903,'破綻（孤立）-引き終了'],
        [hbc.resultCode.rc912,'破綻（孤立）-残り本数1手筋'],
        [hbc.resultCode.rc922,'破綻（孤立）-残り本数2手筋'],
        [hbc.resultCode.rc990,'合計本数不正'],
    ]);

}