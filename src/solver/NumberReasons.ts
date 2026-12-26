import { Directions, type Direction, type N4way } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import type { Pair, Reason } from "./Reason";
import { ResultLog } from "./ResultLog";

// 通常求解は drawSelf の直前、難易度判定はキューから採用した直後の同じ状態で記録する。
export function numberLog(n:Num, draw:N4way, code:string):ResultLog {
    const id = n.getId();
    const log = new ResultLog([id],[id],[draw],code);
    if (code === hbc.resultCode.rc1X01) return log;
    const remaining = n.getRemainSelf();
    const limits = [...n.getRemain4way()];
    const total = limits.reduce((sum,x) => sum+x,0);
    const pair = (d:Direction):Pair => [id,n.getSurNumId()[d]];
    const active = Directions.filter(d => limits[d] > 0);
    const required = Directions.filter(d => draw[d] > 0);
    const reasons:Reason[] = [
        {kind:"hint",values:[n.getOriginalNumber(),remaining],blue:[id],
            candidates:Directions.filter(d => n.getHands4way()[d] > 0).map(pair)},
        {kind:"limits",values:[limits,total],blue:[id],candidates:active.map(pair)},
    ];
    // 上限だけで決まる方向は、不足本数が同じものをまとめる。
    for (const max of [1,2]) {
        const dirs = required.filter(d => limits[d] === max && total-max < remaining);
        if (dirs.length) reasons.push({kind:"minimum",values:[dirs,total-max,remaining],
            blue:[id],candidates:dirs.map(pair)});
    }
    for (const omitted of required) {
        const available = total-limits[omitted];
        if (available < remaining) continue;
        // この方向を省いたとき、残りを配分できる各方向の本数を調べる。
        // 0本でも既存橋が出口になり得るので、未接続の0本と区別する。
        const bounds:number[][] = [];
        const blocked:Pair[] = [];
        let escape = false;
        for (const d of Directions) {
            const min = d === omitted ? 0 : Math.max(0,remaining-(available-limits[d]));
            const max = d === omitted ? 0 : Math.min(remaining,limits[d]);
            const counts:number[] = [];
            for (let add = min; add <= max; add++) {
                if (n.isExitAfter(d,add)) escape = true;
                else if (add || n.getHands4way()[d]) counts.push(add);
            }
            bounds.push(counts);
            if (counts.length) blocked.push(pair(d));
        }
        // 全配分が行き止まりの場合だけ、使った通知を継承する。
        if (!escape) {
            for (const d of Directions) for (const add of bounds[d]) log.readEnd(id,d,add);
        }
        reasons.push({kind:escape ? "localFlags" : "noExit",values:[omitted,bounds],
            blue:[id],candidates:[pair(omitted)],blocked});
    }
    reasons.push({kind:"digitResult",values:[draw],blue:[id],forced:required.map(pair)});
    return log.withReasons(reasons);
}
