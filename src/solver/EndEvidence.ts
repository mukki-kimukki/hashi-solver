import { Directions, type Direction } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { cutEdges, cutEnds } from "./CutEdges";
import { routeCapacity } from "./RouteCapacity";
import type { Num } from "./Num";
import type { ResultLog } from "./ResultLog";

export const endFactors = [1, 1.3, 1.5] as const;
type Entry = { score:number|null; endDependencies:readonly number[] };

// 履歴番号は0始まり。複数の経路で同じ通知を参照したら最も深い経路で一度だけ数える。
export function endComparison(history:readonly Entry[], index:number) {
    const depths = new Map<number,number>();
    function visit(i:number, depth:number) {
        if ((depths.get(i) ?? -1) >= depth) return;
        depths.set(i,depth);
        for (const parent of history[i].endDependencies) {
            if (parent < 0 || parent >= i) throw new Error("行き止まりの参照先が過去の手順ではありません");
            visit(parent,depth+1);
        }
    }
    visit(index,0);
    const sources = [...depths].sort(([a],[b]) => a-b).map(([step,depth]) =>
        ({step,depth,score:history[step].score}));
    const totals = endFactors.map(k => sources.some(s => s.score === null) ? null :
        sources.reduce((sum,s) => sum + s.score! * k ** s.depth,0));
    return {sources,totals};
}

// 1本追加後は「あと2本」が「あと1本」になる。通知時の合計本数をキーにする。
interface Notice { id:number; dir:Direction; total:number; source:number }
const rc = hbc.resultCode;
export class EndEvidence {
    private notices:Notice[] = [];
    private pairs: {from:number; to:number; dir:Direction; count:number; sources:(number|undefined)[]}[] = [];

    // 無手数の上限更新で通知が消える前に、両端の由来を保存する。
    pair(nums:Num[],from:number,to:number,dir:Direction,count:number) {
        const sources = [this.find(nums[from],dir,count),this.find(nums[to],hbc.opposite[dir],count)];
        if (sources.some(i => i !== undefined)) this.pairs.push({from,to,dir,count,sources});
    }

    private chains = new Map<number,number>();

    private find(n:Num, dir:Direction, add:number) {
        if (add < 0) return undefined;
        const total = n.getHands4way()[dir]+add;
        return this.notices.find(v => v.id === n.getId() && v.dir === dir && v.total === total)?.source;
    }

    // 合流・上限変更・全島接続で失効した通知を捨てる。最初からある①などは登録しない。
    private prune(nums:Num[]) {
        this.pairs = this.pairs.filter(({from,to,dir,count}) =>
            nums[from].getRemainSelf() === count && nums[to].getRemainSelf() === count &&
            nums[from].getRemain4way()[dir] === count-1 && nums[to].getRemain4way()[hbc.opposite[dir]] === count-1);
        this.notices = this.notices.filter(({id,dir,total}) => {
            const n = nums[id], add = total - n.getHands4way()[dir];
            return n.getRemainSelf() > 0 && n.getIsEndSur()[dir][add] &&
                (add > 0 ? n.getRemain4way()[dir] >= add : total > 0);
        });
    }

    private register(before:Num[], nums:Num[], log:ResultLog, source:number) {
        const code = log.getResultCode();
        const checked = log.getCheckedNumIdList();
        if (code === rc.rc1I31) this.chains.set(before[checked[0]].getParentIslandId(),source);
        if (code !== rc.rc1I11 && code !== rc.rc1I12 && code !== rc.rc1I21 &&
            code !== rc.rc1I31 && code !== rc.rc1G02 && code !== rc.rc1T41) return;
        for (const id of log.getTargetNumIdList()) {
            const n = nums[id];
            for (const dir of Directions) {
                if (!checked.includes(n.getSurNumId()[dir])) continue;
                for (const add of [0,1,2]) {
                    if ((add === 0) !== (code === rc.rc1I11)) continue;
                    if (before[id].getIsEndSur()[dir][add] || !n.getIsEndSur()[dir][add]) continue;
                    const total = add+n.getHands4way()[dir];
                    if (total && this.find(n,dir,add) === undefined) this.notices.push({id,dir,total,source});
                }
            }
        }
    }

    // 使える奇数連鎖だけを対象に、同じ入口・通知先または同じ必須辺が残る限り外す。
    private chainSources(nums:Num[], log:ResultLog, active:ReadonlySet<number>, allowZero:boolean) {
        const needed = new Set(active);
        const code = log.getResultCode();
        const checked = log.getCheckedNumIdList(), targets = log.getTargetNumIdList();
        for (const island of active) {
            needed.delete(island);
            if (code === rc.rc1G01) {
                const same = cutEdges(nums,"extended",allowZero,needed)
                    .some(e => e.from === checked[0] && e.to === checked[1]);
                if (!same) needed.add(island);
            } else if (code === rc.rc1G14) {
                const from = targets[0];
                const dir = log.getResult4wayList()[0].findIndex(n => n > 0);
                const to = nums[from].getSurNumId()[dir];
                if (!routeCapacity(nums,needed,true,[from,to])) needed.add(island);
            } else {
                const gate = cutEnds(nums,needed);
                if (!gate || gate.checked[0] !== checked[0] ||
                    !targets.every(id => gate.targets.some(t => t.id === id))) needed.add(island);
            }
        }
        return [...needed].flatMap(id => this.chains.has(id) ? [this.chains.get(id)!] : []);
    }

    // 1T41の通知自体が過去の通知を必要とするときは、縮約済みの同じ証明で確認する。
    proofSources(before:Num[], replay:(nums:Num[])=>boolean) {
        this.prune(before);
        const removed = new Set<number>();
        const required:number[] = [];
        for (const i of new Set(this.notices.map(v => v.source))) {
            removed.add(i);
            const copy = before.map(n => n.clone(hbc.rootDepth));
            for (const {id,dir,total,source} of this.notices) {
                if (!removed.has(source)) continue;
                const n = copy[id];
                n.getIsEndSur()[dir][total-n.getHands4way()[dir]] = false;
            }
            if (!replay(copy)) {
                required.push(i);
                removed.delete(i);
            }
        }
        return required;
    }

    record(before:Num[], after:Num[], log:ResultLog, source:number, active?:ReadonlySet<number>, allowZero=false) {
        this.prune(before);
        const deps = new Set<number>();
        const read = (n:Num,d:Direction,count:number) => {
            const index = this.find(n,d,count);
            if (index !== undefined) deps.add(index);
        };
        if (active?.size) for (const i of this.chainSources(before,log,active,allowZero)) deps.add(i);
        const ids = log.getCheckedNumIdList();
        // 上限を戻すと、全ての残りを相手に渡す配分だけが増える。
        // その配分で引かない方向の確定に限り、上限更新の情報を必要とする。
        const code = log.getResultCode();
        if (/^1([1-7]|B00|X01)/.test(code)) {
            const n = before[ids[0]], draw = log.getResult4wayList()[0];
            for (const {from,to,dir,sources} of this.pairs) {
                if (from !== ids[0] && to !== ids[0]) continue;
                const side = from === ids[0] ? dir : hbc.opposite[dir];
                if (!draw.some((count,d) => count && d !== side)) continue;
                const own = sources[from === ids[0] ? 0 : 1];
                // 他に既存の出口がなければ自分側の行き止まりだけでも禁止できる。
                const both = Directions.some(d => d !== side && n.isExitAfter(d,0));
                for (const i of both ? sources : [own]) if (i !== undefined) deps.add(i);
            }
        }
        for (const row of log.reasons ?? []) {
            if (row.kind === "noExit") {
                const n = before[ids[0]];
                for (const dir of Directions) for (const count of row.values[1][dir]) read(n,dir,count);
            }
            if (row.kind === "partial") {
                for (const id of row.orange ?? []) {
                    const n = before[id];
                    for (const dir of Directions) {
                        const other = before[n.getSurNumId()[dir]];
                        if (!other || other.getParentIslandId() === n.getParentIslandId()) continue;
                        const max = Math.min(n.getRemain4way()[dir],other.getRemain4way()[hbc.opposite[dir]],
                            n.getRemainSelf(),other.getRemainSelf());
                        for (let add=1;add<=max;add++) read(n,dir,add);
                    }
                }
            }
            if (row.kind === "diagonal" && !row.values[0] && row.values[1] <= 0) {
                const n = before[ids[ids.length-1]];
                for (const d of Directions) if (!row.candidates?.some(([,to]) => to === n.getSurNumId()[d])) {
                    read(n,d,n.getIsEndSur()[d].findIndex(Boolean));
                }
            }
        }
        this.register(before,after,log,source);
        return [...deps].sort((a,b) => a-b);
    }
}

// 通常手筋の★が頭打ちになる9点を境に、通知元の素点が倍増するごとに2点を加える。
export function inheritedCost(score:number) {
    return score <= 9 ? score : 9 + 2 * Math.log2(score / 9);
}

export function endRating(comparison:ReturnType<typeof endComparison>) {
    let depth = 0, sum = 0;
    for (const source of comparison.sources) {
        if (source.score === null) return null;
        depth = Math.max(depth,source.depth);
        sum += source.depth === 0 ? source.score : inheritedCost(source.score) * 1.3 ** source.depth;
    }
    return {depth, score:Math.round(sum * 100) / 100};
}
