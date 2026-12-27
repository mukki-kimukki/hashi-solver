import { Directions, type Direction, type N4way } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Num } from "./Num";
import type { Reason } from "./Reason";
import type { ResultLog } from "./ResultLog";
import { SolveHistory } from "./SolveHistory";

// 部分連鎖の外に残った出口から、島外へ追加できる範囲だけを参照する。
export function readPartialExits(log:ResultLog, nums:readonly Num[], exits:readonly number[]) {
    for (const id of exits) {
        const n = nums[id];
        for (const dir of Directions) {
            const other = nums[n.getSurNumId()[dir]];
            if (!other || other.getParentIslandId() === n.getParentIslandId()) continue;
            const max = Math.min(n.getRemain4way()[dir],other.getRemain4way()[hbc.opposite[dir]],
                n.getRemainSelf(),other.getRemainSelf());
            for (let add=1;add<=max;add++) log.readEnd(id,dir,add);
        }
    }
}

export interface MinimumChain {
    ids: number[];
    support?: Reason[];
}
export interface MinimumStep {
    id: number;
    draw: N4way;
    area: Direction;
    chain: MinimumChain;
}

// findMinChain が返す末端から起点の順で、確定前の方向別上限を保存する。
export function diagonalLog(nums:readonly Num[], chain:readonly number[], area:Direction, draw:N4way, support?:Reason[]) {
    const forward = [area,hbc.next[area]];
    const back = [hbc.opposite[area],hbc.previous[area]];
    const reasons:Reason[] = support?.slice() ?? [];
    // 履歴は起点から末端、根拠は末端から起点の順で表示する。
    const checked = new Set([...chain].reverse());
    for (const row of reasons) {
        for (const id of [...row.blue ?? [], ...row.orange ?? []]) checked.add(id);
        for (const [a,b] of [...row.candidates ?? [], ...row.blocked ?? []]) {
            checked.add(a);
            checked.add(b);
        }
    }
    const log = SolveHistory.diagonal([...checked],chain[chain.length-1],draw,reasons);
    for(const [i,id] of chain.entries()){
        const n = nums[id], remain = n.getRemainSelf(), limits = n.getRemain4way();
        const lines = (dirs:Direction[]) => dirs.filter(d => limits[d] || n.getHands4way()[d])
            .map(d => [id,n.getSurNumId()[d]] as const);
        const maximum = Math.max(...forward.map(d => limits[d]));
        if(i === 0 && !support){
            const drawn = back.some(d => !!n.getHands4way()[d]);
            const minimum = remain-limits[area]-limits[hbc.next[area]];
            if(!drawn && minimum <= 0){
                // 末端で後方の候補以外にある行き止まりを使って最低本数を保証する。
                for(const dir of Directions){
                    if(n.getSurNumId()[dir] === hbc.noNumId || (back.includes(dir) && limits[dir])) continue;
                    const add = n.getIsEndSur()[dir].findIndex(Boolean);
                    if(add >= 0) log.readEnd(id,dir,add);
                }
            }
            reasons.push({kind:"diagonal",values:[drawn,minimum],blue:[id],candidates:lines(back)});
        }else if(i < chain.length-1){
            reasons.push({kind:"relay",values:[remain,maximum],orange:[id],blocked:lines(forward),candidates:lines(back)});
        }else{
            reasons.push({kind:"diagonalLimit",values:[remain,maximum],blue:[id],candidates:lines(forward)});
            for(const d of back) if(draw[d]) reasons.push({kind:"add",values:[draw[d]],forced:[[id,n.getSurNumId()[d]]]});
        }
    }
    return log;
}
