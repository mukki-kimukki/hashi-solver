import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import { DefResult, NumResult } from "../common/Types";
export namespace HashiConstants{
    export namespace DefaultNumLogics {
        export const logic7:DefResult = [hbc.default4way.all1,hbc.resultCode.rc1701];
        export const logic0:DefResult = [hbc.default4way.all0,hbc.resultCode.rc0000];
        export const rc1622:DefResult = [hbc.default4way.all1, hbc.resultCode.rc1622];
        export const rc1631:DefResult = [hbc.default4way.all1, hbc.resultCode.rc1631];
        export const rc9121:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9121];
        export const rc9123:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9123];
        export const rc9124:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9124];
        export const rc9221:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9221];
        export const rc9222:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9222];
        export const rc9321:DefResult = [hbc.default4way.all0, hbc.resultCode.rc9321];
        export const result000 = {
            rc00011:[hbc.default4way.all0,hbc.resultCode.rc00011] as DefResult,
            rc00012:[hbc.default4way.all0,hbc.resultCode.rc00012] as DefResult,
            rc00013:[hbc.default4way.all0,hbc.resultCode.rc00013] as DefResult,
            rc00014:[hbc.default4way.all0,hbc.resultCode.rc00014] as DefResult,
            rc00015:[hbc.default4way.all0,hbc.resultCode.rc00015] as DefResult,
            rc00016:[hbc.default4way.all0,hbc.resultCode.rc00016] as DefResult,
            rc00017:[hbc.default4way.all0,hbc.resultCode.rc00017] as DefResult,
            rc00018:[hbc.default4way.all0,hbc.resultCode.rc00018] as DefResult,
            rc00019:[hbc.default4way.all0,hbc.resultCode.rc00019] as DefResult,
            rc000110:[hbc.default4way.all0,hbc.resultCode.rc000110] as DefResult,
            rc000111:[hbc.default4way.all0,hbc.resultCode.rc000111] as DefResult,
            rc00021:[hbc.default4way.all0,hbc.resultCode.rc00021] as DefResult,
            rc00022:[hbc.default4way.all0,hbc.resultCode.rc00022] as DefResult,
            rc00023:[hbc.default4way.all0,hbc.resultCode.rc00023] as DefResult,
            rc00024:[hbc.default4way.all0,hbc.resultCode.rc00024] as DefResult,
            rc00025:[hbc.default4way.all0,hbc.resultCode.rc00025] as DefResult,
            rc00026:[hbc.default4way.all0,hbc.resultCode.rc00026] as DefResult,
            rc00027:[hbc.default4way.all0,hbc.resultCode.rc00027] as DefResult,
            rc00028:[hbc.default4way.all0,hbc.resultCode.rc00028] as DefResult,
            rc00029:[hbc.default4way.all0,hbc.resultCode.rc00029] as DefResult,
            rc00031:[hbc.default4way.all0,hbc.resultCode.rc00031] as DefResult,
            rc00032:[hbc.default4way.all0,hbc.resultCode.rc00032] as DefResult,
            rc00033:[hbc.default4way.all0,hbc.resultCode.rc00033] as DefResult,
            rc00034:[hbc.default4way.all0,hbc.resultCode.rc00034] as DefResult,
            rc00035:[hbc.default4way.all0,hbc.resultCode.rc00035] as DefResult,
            rc00036:[hbc.default4way.all0,hbc.resultCode.rc00036] as DefResult,
            rc00041:[hbc.default4way.all0,hbc.resultCode.rc00041] as DefResult,
            rc00042:[hbc.default4way.all0,hbc.resultCode.rc00042] as DefResult,
            rc00043:[hbc.default4way.all0,hbc.resultCode.rc00043] as DefResult,
            rc00044:[hbc.default4way.all0,hbc.resultCode.rc00044] as DefResult,
            rc00045:[hbc.default4way.all0,hbc.resultCode.rc00045] as DefResult,
            rc00046:[hbc.default4way.all0,hbc.resultCode.rc00046] as DefResult,
            rc00051:[hbc.default4way.all0,hbc.resultCode.rc00051] as DefResult,
            rc00052:[hbc.default4way.all0,hbc.resultCode.rc00052] as DefResult,
            rc00053:[hbc.default4way.all0,hbc.resultCode.rc00053] as DefResult,
            rc00061:[hbc.default4way.all0,hbc.resultCode.rc00061] as DefResult,
        }
    }
    export const defaultNumResults ={
        checked:[[hbc.default4way.all0,hbc.resultCode.rc001],8] as NumResult,
        remain0:[[hbc.default4way.all0,hbc.resultCode.rc002],0] as NumResult,
        lack:[[hbc.default4way.all0,hbc.resultCode.rc901],0] as NumResult,
    }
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
        [hbc.resultCode.rc1I00,'島の出口限定'],
        [hbc.resultCode.rc1T01,'0本仮定'],
        [hbc.resultCode.rc1T02,'線引き仮定'],
        [hbc.resultCode.rc1T031,'引き切り行き止まり仮定残り1方向'],
        [hbc.resultCode.rc1T032,'引き切り行き止まり仮定'],
        [hbc.resultCode.rc1M00,'最低本数チェイン'],
        [hbc.resultCode.rc1C00,'塗分け本数'],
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