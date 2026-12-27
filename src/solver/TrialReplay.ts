import { closesLoop, hasLoop } from "./NoLoop";
import { Directions, type N4way } from "../common/Types";
import { isFalseIsolation } from "./CutEdges";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import type { Island } from "./Island";
import type { Num } from "./Num";
import { BranchOutcome, type ResultLog } from "./ResultLog";
import { reduceSteps } from "./ProofReduction";
import { islandCost, localCost, nestedCounts, scoreProof, type ProofStep, type TrialProof } from "./ThinkingCost";

export interface TrialEvidence {
    conclusions: readonly ResultLog[];
    exitIsland?: number[];
    terminal?: string;
    closed?: number[][];
}

interface ReplayBoard {
    nums: Num[];
    islands: ReadonlyMap<number, Island>;
    drawOne(id: number, dir: number): void;
    drawAll(id: number, draw: N4way): void;
    checkPairs(): void;
    updateIslandPair(a: Num, b: Num, side: number): boolean;
}

// 縮約候補ごとに別の盤面を作る。内側の仮定は、その時点の外側の複製から開始する。
export type ReplayFactory = (before: readonly Num[], islands: ReadonlyMap<number, Island>) => ReplayBoard;

const rc = hbc.resultCode;
const d = hbc.rootDepth;

function replayIsland(copy: ReplayBoard, log: ResultLog) {
    const {nums} = copy;
    const code = log.getResultCode(), targets = log.getTargetNumIdList(), id = targets[0];
    const island = copy.islands.get(nums[log.getCheckedNumIdList()[0]].getParentIslandId())!;
    const active = island.getActiveNumList(d);
    const ids = island.getNumList(d);
    if(code === rc.rc1I21){
        if(ids.length < 3 || active.length !== 2 || !targets.every(t => active.includes(t))) return null;
        const a = nums[id], b = nums[targets[1]];
        const side = a.getSurNumId().indexOf(b.getId());
        if(side < 0 || !copy.updateIslandPair(a,b,side)) return null;
    }else{
        if(ids.length < 2 || active.length !== 1) return null;
        const exit = nums[active[0]];
        if(code === rc.rc1I11){
            if(active[0] !== id || !exit.setEnd()) return null;
        }else{
            if(active[0] !== log.getCheckedNumIdList()[0]) return null;
            for(const t of targets){
                const side = nums[t].getSurNumId().indexOf(active[0]);
                const n = exit.getRemainSelf();
                if(side < 0 || n > nums[t].getRemain4way()[side] || !nums[t].setIsEndDirTrue(side,n)) return null;
            }
        }
    }
    return ids;
}

function replayInner(createBoard: ReplayFactory, copy: ReplayBoard, log: ResultLog, index: number,
    innerPlans: Map<number,TrialProof>): ProofStep | null {
    const {nums} = copy;
    const code = log.getResultCode(), targets = log.getTargetNumIdList(), id = targets[0];
    const draw = log.getResult4wayList()[0];
    // 内側の仮定の結論は外側の盤面だけに反映する。
    const side = draw.findIndex(Boolean);
    if(side < 0 || nums[id].getRemain4way()[side] <= 0) return null;
    const other = nums[id].getSurNumId()[side];
    if(other === hbc.noNumId || nums[other].getRemain4way()[hbc.opposite[side]] <= 0) return null;
    if(code === rc.rc1T29 && nums[id].getHands4way()[side] !== 0) return null;
    const inner = explainTrial(createBoard,{conclusions:[log]},nums,copy.islands,innerPlans.get(index),true);
    const drawsBridge = code !== rc.rc1T29;
    if(!inner || inner.origin !== id ||
        inner.assumption !== (drawsBridge ? rc.rc1T1S : rc.rc1T2S) ||
        inner.direction[side] !== -draw[side]) return null;
    if(!innerPlans.has(index)) innerPlans.set(index,inner);
    const cost = inner.nestedScore;
    if(cost === undefined) return null;
    if(drawsBridge){
        copy.drawOne(id,side);
    }else{
        nums[id].setRemain1way(side,0);
        nums[other].setRemain1way(hbc.opposite[side],0);
    }
    return {index,code,targets,draw,inner,hints:[],adjusted:[],cost};
}

function singleExitCost(copy: ReplayBoard, before: readonly Num[], origin: number,
    witness: readonly number[], conclusions: readonly ResultLog[]) {
    const {nums} = copy;
    const exit = nums[origin];
    const island = copy.islands.get(exit.getParentIslandId())!;
    const active = island.getActiveNumList(d);
    const members = island.getNumList(d);
    const remain = exit.getRemainSelf();
    if(active.length !== 1 || active[0] !== origin || remain !== before[origin].getRemainSelf() ||
        members.length !== witness.length || !witness.every(id => members.includes(id))) return null;
    for(const log of conclusions){
        const neighbor = log.getTargetNumIdList()[0];
        const side = exit.getSurNumId().indexOf(neighbor);
        if(log.getResultCode() !== rc.rc1T41 || log.getCheckedNumIdList()[0] !== origin ||
            side < 0 || before[neighbor].getSurNumId()[hbc.opposite[side]] !== origin ||
            before[origin].getHands4way()[side] !== 0 || before[origin].getRemain4way()[side] !== remain ||
            !before[neighbor].clone(d).setIsEndDirTrue(hbc.opposite[side],remain)) return null;
    }
    return islandCost(nums,members);
}

export function explainTrial(createBoard: ReplayFactory, evidence: TrialEvidence, before: readonly Num[],
    priorIslands: ReadonlyMap<number, Island>, fixed?: TrialProof, insideTrial = false): TrialProof | null {
    const {conclusions} = evidence;
    const conclusion = conclusions[0];
    if(!conclusion) return null;
    const singleExit = conclusion.getResultCode() === rc.rc1T41;
    const branch = conclusion.getBranches()[0];
    if(!branch || !branch.assumption) return null;
    const nested = conclusion.getResultCode() === rc.rc1T39;
    // 子孫の採用手順を固定し、親の縮約に伴って変わる盤面上で合法性と点数を再計算する。
    const innerPlans = new Map<number,TrialProof>();
    for(const step of fixed?.steps ?? []){
        if(step.inner) innerPlans.set(step.index,step.inner);
    }
    const [assumption,...logs] = branch.logs;
    const last = logs.at(-1);
    const numeric = last?.getResultCode().startsWith(hbc.resultKind.contradiction);
    if(numeric) logs.pop();
    const origin = singleExit ? assumption.getCheckedNumIdList()[0] : assumption.getTargetNumIdList()[0];
    const target = singleExit ? origin : numeric ? last!.getTargetNumIdList()[0] ?? null : null;
    const terminal = singleExit ? "singleExit" :
        numeric ? last!.getResultCode().split("-")[0] : branch.terminal ?? evidence.terminal;
    if(!terminal || (!singleExit && !terminal.startsWith(hbc.resultKind.contradiction))) return null;
    const direction = singleExit
        ? hbc.byDirection(dir => assumption.getTargetNumIdList().includes(before[origin].getSurNumId()[dir]) ? -1 : 0)
        : assumption.getResult4wayList()[0];
    if(!direction.some(Boolean)) return null;
    if(singleExit && (assumption.getResultCode() !== rc.rc1T4S || numeric ||
        branch.outcome !== BranchOutcome.continued || !direction.includes(-1))) return null;
    // 903 でも真部分集合の島が一つ閉じた時点で分断の証明になる。
    const witnesses = singleExit ? (evidence.exitIsland ? [evidence.exitIsland] : [])
        : numeric ? [[]] : branch.closed ?? evidence.closed ?? [];
    const replay = (indices:number[], witness:number[]) => {
        const copy = createBoard(before,priorIslands);
        const {nums} = copy;
        // 1T4S は複数方向を同時に禁止できる。1T1S の両端ログは先頭側から復元する。
        for(const dir of Directions){
            if(!direction[dir]) continue;
            if(assumption.getResultCode() === rc.rc1T2S){
                copy.drawOne(origin,dir);
            }else{
                const other = nums[origin].getSurNumId()[dir];
                nums[origin].setRemain1way(dir,0);
                nums[other].setRemain1way(hbc.opposite[dir],0);
            }
        }
        const proof:ProofStep[] = [];
        // 数字手筋の途中で先に上限を下げると、同じ手が使い切りに変わる。
        // 省いた手に付いた再判定も元の位置で、縮約後の盤面から計算し直す。
        let cursor = 0;
        const applyLimitsThrough = (end:number) => {
            while(cursor <= end){
                if(branch.logs[cursor++].checkDeadEndPairsAfter) copy.checkPairs();
            }
        };
        for(const index of indices){
            applyLimitsThrough(index);
            const log = logs[index];
            const code = log.getResultCode();
            const targets = log.getTargetNumIdList();
            const id = targets[0];
            const draw = log.getResult4wayList()[0];
            if(code === rc.rc1V01){
                const other = targets[1], side = nums[id].getSurNumId().indexOf(other);
                if(side < 2 || !closesLoop(nums,id,side)) return null;
                proof.push({index,code,targets,draw,...islandCost(nums,[id,other])});
                nums[id].setRemain1way(side,0);
                nums[other].setRemain1way(hbc.opposite[side],0);
            }else if(nested && (code === rc.rc1T19 || code === rc.rc1T29 || code === rc.rc1T39)){
                const step = replayInner(createBoard,copy,log,index,innerPlans);
                if(!step) return null;
                proof.push(step);
            }else if(code === rc.rc1I11 || code === rc.rc1I12 || code === rc.rc1I21){
                const ids = replayIsland(copy,log);
                if(!ids) return null;
                proof.push({index,code,targets,draw,...islandCost(nums,ids)});
            }else{
                const [[actual,reason]] = nums[id].previewLogics();
                if(reason !== code || actual.some((n,i) => n !== draw[i])) return null;
                proof.push({index,code,targets,draw,...localCost(nums,id,draw,code)});
                copy.drawAll(id,draw);
            }
        }
        applyLimitsThrough(logs.length);
        if(singleExit){
            const cost = singleExitCost(copy,before,origin,witness,conclusions);
            if(!cost) return null;
            // 出口の認識は省略対象の履歴と分離し、縮約後も必ず最後の一手として数える。
            proof.push({index:logs.length,code:terminal,targets:[origin],draw:hbc.default4way.all0,...cost});
        }else if(terminal === rc.rc9V0){
            if(!hasLoop(nums)) return null;
        }else if(target === null){
            const island = copy.islands.get(nums[witness[0]].getParentIslandId())!;
            const members = island.getNumList(d);
            if(island.getActiveNumList(d).length || members.length !== witness.length ||
                !witness.every(id => members.includes(id))) return null;
        }else if(nums[target].previewLogics()[0][1] !== terminal || isFalseIsolation(nums,target,terminal)) return null;
        return proof;
    };
    const fixedIndices = fixed?.steps.map(step => step.index);
    const alternatives = witnesses.flatMap(witness => {
        const reduced = reduceSteps(logs,indices => replay(indices,witness),fixedIndices);
        return reduced ? [{ witness,...reduced }] : [];
    });
    // 両方式に同じ証明を渡す。手数が同じなら島の登録順を維持する。
    const best = alternatives.sort((a,b) => a.steps.length - b.steps.length)[0];
    if(!best) return null;
    // 単独の先読みだけ手順加重する。多段仮定では末端も含め全段を単純加算する。
    const scores = nested || insideTrial ? {
        nestedScore:best.steps.reduce((sum,step) => sum+step.cost,0),
        counts:nestedCounts(logs,best.steps),
    } : scoreProof(best.steps);
    return { ...scores, assumption:assumption.getResultCode(), origin,
        hands:before.map(n => [...n.getHands4way()]),
        direction, terminal, target,
        ...(singleExit ? { notifications:conclusions.map(log => log.getTargetNumIdList()[0]), remain:before[origin].getRemainSelf() } : {}),
        ...best };
}
