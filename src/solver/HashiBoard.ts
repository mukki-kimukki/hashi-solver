
//盤面の数字配置や島の情報を保持する
import {abBalance, abEnabled, type ABKind} from "./AB";
import {boardBalance, islandBalance, Move} from "./ColorBalance";
import {treeLimits} from "./SpanningTree";
import {parityPath} from "./ParityChain";
import {deadEndPairs, cutEdges, cutEnds, oneEdgeCut, twoEdgeCut, CutMode, firstCutDistance} from "./CutEdges";
import {BalanceOptions, CandidateQueue, Level, RatingOptions} from "./Difficulty";
import {hintCost, islandCost, localCost, nestedCounts, ProofStep, reduceSteps, scoreProof, TrialProof} from "./ThinkingCost";
import {Empty} from "./Empty";
import {Island} from "./Island";
import {Num} from "./Num";
import {CommonFunctions} from "../common/CommonFunctions";
import {BranchLabel, BranchLog, BranchOutcome, ResultLog} from "./ResultLog";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import {Address, Direction, Directions, N4way, NumResult} from "../common/Types";

export class HashiBoard {

	private height: number;
	private width: number;
	private boardAbst: number[][];	//数字配置
	private numIdMap: number[][];	//数字配置マスのid
	private boardEmpty: Empty[][];	//空白マス
	private numDict:Num[][];	//仮置き段階ごとに数字idと数字詳細を対応させる辞書
	private islands:Map<number,Island> = new Map<number,Island>();	//島と島に含まれる数字を対応させる辞書
	private numsToCheckStack: number[] = new Array();	//手筋チェック対象idのスタック
	private hasUnknown = false;
	private useCutEdges = true;
	private useParityChains = true;
	private balanceOptions:BalanceOptions = {};
	private currentId:number = 0;	//スタート地点を分散させるため、最後のチェック箇所を記録する。
	private numCount:number;	//数字の数
	private resultLogArr:ResultLog[][] = [[]];
	private answerList:Num[][] = new Array();	//発見した解答のリスト
	constructor(height:number,width:number)
	constructor(url:string)
	
	constructor(param1:any,param2?:number){
		if (param2 === undefined){
			const board = CommonFunctions.decodeBoard(param1, hbc.emptyCell, hbc.noNumId);
			this.width = board.width;
			this.height = board.height;
			this.boardAbst = board.cells;
			this.hasUnknown = board.cells.some(row => row.includes(hbc.unknownHint));
			this.numIdMap = board.ids;
			this.numCount = board.count;
			let id = 0;
			this.boardEmpty = new Array(this.height);
			this.numDict = new Array(1);
			this.numDict[hbc.rootDepth] = new Array(this.numCount);
			for(let y:number = 0; y < this.height; y++){
				this.boardEmpty[y] = new Array(this.width);
				for(let x = 0; x < this.width; x++){
					if(this.boardAbst[y][x] > hbc.emptyCell){
						this.numDict[hbc.rootDepth][id] = new Num(hbc.rootDepth,y,x,this.boardAbst,this.numIdMap,id);
						this.islands.set(id,new Island(id));
						this.numsToCheckStack.push(id);
						id += 1;
					}else{
						this.boardEmpty[y][x] = new Empty(y,x,this.numIdMap);
					}
				}
			}
		}else{
			//if board size is given
			this.height = param1;
			this.width = param2;
			this.numCount = 0;
			this.boardAbst = new Array(this.height);
			this.boardEmpty = new Array(this.height);
			this.numIdMap = new Array(this.height);
			this.numDict = new Array(1);
			for(let i:number = 0;i <this.height;i++){
				this.boardAbst[i] = new	Array(this.width);
				this.boardEmpty[i] = new Array(this.width);
				this.numIdMap = new Array(this.width);
			}
		}
	}

	public getHeight():number{
		return this.height;
	}

	public getWidth():number{
		return this.width;
	}

	public getBoardNum(depth:number):Num[][]{
		let boardNum:Num[][] = new Array(this.height);

		this.numIdMap.forEach((rowIds,row) =>{
			boardNum[row] = new Array(this.width);
			rowIds.forEach((id,col) =>{
				if(id > hbc.noNumId){
					boardNum[row][col] = this.numDict[depth][id];
				}
			});
		});
		return boardNum;
	}

	public getNumDict():Num[][]{
		return this.numDict;
	}

	public getBoardAbst():number[][]{
		return this.boardAbst;
	}

	private isFinished(result:string):boolean{
		return result === hbc.resultCode.rc010 || result.startsWith(hbc.resultKind.contradiction);
	}

	/** 難易度の測定は独立盤面で行い、通常の解答と履歴には影響させない。 */
	public static analyzeDifficulty(url:string, options:RatingOptions = {}){
		const board = new HashiBoard(url);
		board.balanceOptions = options;
		const depth = hbc.rootDepth;
		const nums = board.numDict[depth];
		const logs = board.resultLogArr[depth];
		const queue = new CandidateQueue(nums,options,id => board.preview(depth,id));
		const limit = options.maxTrialDepth ?? 4;
		if(!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("仮定深度は0以上の整数です");
		const max = Math.min(options.maxLevel ?? Level.nestedTrial,
			limit === 0 ? Level.spanningTree : limit === 1 ? Level.trial : Level.nestedTrial);
		type Proof = ReturnType<HashiBoard["explainTrial"]>;
		let before:Num[] = [];
		let priorIslands:Map<number,Island>;
		type ABInfo = { kind: ABKind; crossing: boolean };
		const steps: { ab?:ABInfo; checked:readonly number[]; cutScore?:number; wallNonStandard?:number; effort:ReturnType<typeof hintCost>|null; proof:Proof; proofIndex?:number; history?:BranchLog; level:Level; code:string; targets:readonly number[]; draws:readonly N4way[] }[] = [];
		const stages: { level:Level; remainingBridges:number; stepCount:number }[] = [];
		const counts:Record<string,number> = {};
		const remaining = () => nums.reduce((sum,n) => sum + n.getRemainSelf(), 0) / 2;
		const record = (level:Level, ab?:ABInfo) => {
			// 一回の仮定から複数の 1T41 が出ても、再現・縮約・採点は一度だけ。
			const first = steps.length;
			const proof = level >= Level.trial
				? board.explainTrial(url,logs.slice(first),before,priorIslands) : null;
			for(let i = first; i < logs.length; i++){
				const log = logs[i];
				const code = log.getResultCode();
				// 通常の探索スタックには、橋を受け取った数字や島の全変更が入るとは限らない。
				if(!board.hasUnknown && (level === Level.capacity || level === Level.local)){
					for(const id of log.getTargetNumIdList()){
						queue.invalidate([id, ...nums[id].getSurNumId().filter(n => n !== hbc.noNumId)]);
					}
					queue.invalidate(board.numsToCheckStack);
				}else{
					queue.invalidate(nums.map(n => n.getId()));
				}
				counts[code] = (counts[code] ?? 0) + 1;
				const id = log.getTargetNumIdList()[0];
				const checked = log.getCheckedNumIdList();
				const effort = level === Level.basicCutEdge || level === Level.cutEdge ? null : (level === Level.island || level === Level.parity)
					? islandCost(before,code === hbc.resultCode.rc1I12
						? board.islands.get(before[checked[0]].getParentIslandId())!.getNumList(depth)
						: checked)
					: level === Level.capacity || level === Level.local ? localCost(before,id,log.getResult4wayList()[0],code)
					: hintCost(before,[...checked,...log.getTargetNumIdList()]);
				const shared = {
					...(code === hbc.resultCode.rc1T41 ? {proofIndex:first} : {}),
					...(level >= Level.trial && i === first ? {history:log.getBranches()[0]} : {}),
				};
				const step = { checked,effort,proof,...shared,...(ab && {ab}),level, code, targets:log.getTargetNumIdList(), draws:log.getResult4wayList() };
				if(code === hbc.resultCode.rc1W00){
					// 4番目の数字は孤立確認の引き先で、はさみうちの形を作る3数字とは別に扱う。
					const wallNonStandard = checked.slice(0,3).filter(id => {
						const hint = before[id].getOriginalNumber();
						return hint !== 3 && hint !== 4;
					}).length;
					steps.push({...step, wallNonStandard});
				}else if(options.cutPreview === "C" && (level === Level.basicCutEdge || level === Level.cutEdge)){
					const basic = level === Level.basicCutEdge;
					const d = firstCutDistance(before,basic ? "basic" : "extended");
					steps.push({...step, cutScore:basic ? d : (d + 1) * 5});
				}else{
					steps.push(step);
				}
			}
		};
		let result:string = board.checkResult(depth);
		for(const stage of Object.values(Level)){
			if(stage > max || board.isFinished(result)) break;
			if(stage === Level.spanningTree && options.spanningTree === false) continue;
			if(stage === Level.boardBalance && options.boardBalance === false) continue;
			if(stage === Level.ab && !abEnabled(options)) continue;
			if(stage === Level.islandBalance && options.islandBalance === false) continue;
			if(stage === Level.oneEdgeCut && (options.cutEdges === false || options.oneEdgeCut === false)) continue;
			if(stage === Level.twoEdgeCut && (options.cutEdges === false || options.twoEdgeCut === false)) continue;
			if(stage === Level.cutEnd && (options.cutEdges === false || options.cutEnds === false)) continue;
			if(stage === Level.parity && options.parityChains === false) continue;
			if((stage === Level.basicCutEdge || stage === Level.cutEdge) && options.cutEdges === false) continue;
			while(!board.isFinished(result)){
				// 上位の手筋による変化の後も、毎回いちばん易しい手から探し直す。
				board.numsToCheckStack.length = 0;
				board.limitDeadEndPairs(depth);
				queue.invalidate(board.numsToCheckStack);
				before = nums.map(n => n.clone(depth));
				if(stage >= Level.trial) priorIslands = new Map([...board.islands].map(([id,i]) => [id,i.cloneRoot()]));
				const basic = options.cutEdges !== false && stage >= Level.basicCutEdge;
				let { next, error } = queue.take(basic ? Level.capacity : stage);
				const drewBasic = basic && !next && !error && board.checkCutEdge("basic");
				if(basic && !drewBasic && !next && !error && stage >= Level.local){
					({ next, error } = queue.take(stage));
				}
				if(error){
					result = error;
					break;
				}
				let ab:ABInfo|undefined;
				if(drewBasic){
					record(Level.basicCutEdge);
				}else if(next){
					const { id, draw, code, level } = next;
					if(!draw.some(n => n > 0)) throw new Error("Empty deduction: " + code);
					board.drawFrom4way(depth,id,draw);
					logs.push(new ResultLog([id],[id],[draw],code));
					record(level);
				}else if(stage >= Level.island && board.checkEndIslands(depth)){
					record(Level.island);
				}else if(stage >= Level.chain && board.checkMinHonsu(depth)){
					record(Level.chain);
				}else if(stage >= Level.wall && options.wallPinch !== false && board.checkWallPinch()){
					record(Level.wall);
				}else if(stage >= Level.cutEdge && options.cutEdges !== false && board.checkCutEdge("extended")){
					record(Level.cutEdge);
				}else if(stage >= Level.cutEnd && options.cutEdges !== false && options.cutEnds !== false && board.checkCutEnd()){
					record(Level.cutEnd);
				}else if(stage >= Level.parity && options.parityChains !== false && board.checkParityChain()){
					record(Level.parity);
				}else if(stage >= Level.twoEdgeCut && options.cutEdges !== false && options.twoEdgeCut !== false && board.checkTwoEdgeCut()){
					record(Level.twoEdgeCut);
				}else if(stage >= Level.oneEdgeCut && options.cutEdges !== false && options.oneEdgeCut !== false && board.checkOneEdgeCut()){
					record(Level.oneEdgeCut);
				}else if(stage >= Level.boardBalance && options.boardBalance !== false && board.checkBalance(Level.boardBalance)){
					record(Level.boardBalance);
				}else if(stage >= Level.islandBalance && options.islandBalance !== false && board.checkBalance(Level.islandBalance)){
					record(Level.islandBalance);
				}else if(stage >= Level.ab && (ab = board.checkAB(options))){
					record(Level.ab,ab);
				}else if(stage >= Level.spanningTree && options.spanningTree !== false && board.checkSpanningTree()){
					record(Level.spanningTree);
				}else if(stage >= Level.trial && (
					nums.some(num => board.trySetRemain0(hbc.firstTrialDepth,num.getId(),true)) ||
					board.trialSolve(hbc.firstTrialDepth,hbc.firstTrialDepth)
				)){
					record(Level.trial);
				}else if(stage >= Level.nestedTrial &&
					board.tryNestedTrials(limit)){
					record(Level.nestedTrial);
				}else{
					break;
				}
				result = board.checkResult(depth);
			}
			stages.push({ level:stage, remainingBridges:remaining(), stepCount:steps.length });
		}
		const solved = result === hbc.resultCode.rc010;
		const trials = steps.filter((s,i) => s.level >= Level.trial && (s.proofIndex === undefined || s.proofIndex === i));
		const hasCuts = !!(counts[hbc.resultCode.rc1G00] || counts[hbc.resultCode.rc1G01]);
		const complete = solved && (!hasCuts || options.cutPreview === "C") && trials.every(s => s.level === Level.nestedTrial
			? s.proof?.nestedScore !== undefined : s.proof?.weighted !== undefined);
		const hardest = Math.max(0,...steps.filter(s => s.level < Level.trial).map(s => s.cutScore ?? s.effort?.cost ?? 0));
		const singles = trials.filter(s => s.level === Level.trial);
		const nested = trials.filter(s => s.level === Level.nestedTrial).map(s => s.proof?.nestedScore ?? 0);
		const nestedMax = Math.max(0,...nested);
		const nestedTotal = nested.reduce((sum,n) => sum+n,0);
		const weighted = Math.max(0,...singles.map(s => s.proof?.weighted ?? 0));
		const comparison = complete ? {
			...(hasCuts ? {preview:"C" as const} : {}),
			tier:nested.length ? "nestedTrial" : trials.length ? "trial" : "normal",
			hardest,
			product:singles.reduce((max,s) => {
				const product = BigInt(s.proof?.product ?? "0");
				return product > max ? product : max;
			},0n).toString(),
			weighted,
			...(nested.length ? {nestedMax,nestedTotal} : {}),
			score:nested.length ? nestedMax : trials.length ? weighted : hardest,
		} : null;
		return { comparison, result, solved, solvedAt:solved ? stages.at(-1)?.level ?? null : null,
			stages, steps, counts };
	}


	// 1手進むたびに浅い仮定を優先する。深い仮定は浅い上限で進めない場合だけ試す。
	private tryNestedTrials(limit:number):boolean{
		for(let depth = hbc.firstTrialDepth + 1; depth <= limit; depth++){
			if(this.trialSolve(hbc.firstTrialDepth,depth)) return true;
		}
		return false;
	}

	// 各仮定の開始直前の盤面を複製し、本盤面・通常探索のスタックから隔離する。
	private explainTrial(url:string, conclusions:ResultLog[], before:Num[], priorIslands:Map<number,Island>, fixed?:TrialProof, insideTrial = false):TrialProof|null{
		const rc = hbc.resultCode;
		const conclusion = conclusions[0];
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
		const target = singleExit ? origin : numeric ? last!.getTargetNumIdList()[0] : null;
		const trialDepth = hbc.firstTrialDepth;
		const terminal = singleExit ? "singleExit" :
			numeric ? last!.getResultCode().split("-")[0] : branch.terminal ?? branch.replayTerminal ?? this.checkResult(trialDepth);
		if(!singleExit && !terminal.startsWith(hbc.resultKind.contradiction)) return null;
		const direction = singleExit
			? hbc.byDirection(dir => assumption.getTargetNumIdList().includes(before[origin].getSurNumId()[dir]) ? -1 : 0)
			: assumption.getResult4wayList()[0];
		const notifications = conclusions.map(log => log.getTargetNumIdList()[0]);
		if(singleExit && (assumption.getResultCode() !== rc.rc1T4S || numeric ||
			branch.outcome !== BranchOutcome.continued || !direction.includes(-1))) return null;
		const d = hbc.rootDepth;
		let witnesses:number[][];
		if(singleExit){
			const parent = this.numDict[trialDepth][origin].getParentIslandId();
			witnesses = this.hasUnknown && branch.closed ? branch.closed : [[...this.islands.get(parent)!.getNumList(trialDepth)]];
		}else if(numeric){
			witnesses = [[]];
		}else{
			// 903（全島が閉じた）でも、真部分集合の島が一つ閉じた時点で分断の証明になる。
			witnesses = branch.closed ?? [...this.islands.values()]
				.filter(i => !i.getActiveNumList(trialDepth).length)
				.map(i => [...i.getNumList(trialDepth)])
				.filter(ids => ids.length && ids.length < before.length);
		}
		const replay = (indices:number[], witness:number[]) => {
			const copy = new HashiBoard(url);
			copy.balanceOptions = this.balanceOptions;
			const nums = copy.numDict[d] = before.map(n => n.clone(d));
			for(const [id,island] of priorIslands) copy.islands.set(id,island.cloneRoot());
			// 1T4S は複数方向を同時に禁止できる。1T1S の両端ログは先頭側から復元する。
			if(!direction.some(Boolean)) return null;
			for(const dir of Directions){
				if(!direction[dir]) continue;
				if(assumption.getResultCode() === rc.rc1T2S){
					copy.drawFrom(d,origin,1,dir);
				}else{
					const other = nums[origin].getSurNumId()[dir];
					copy.setPair(d,origin,other,dir,0);
				}
			}
			const proof:ProofStep[] = [];
			for(const index of indices){
				copy.limitDeadEndPairs(d);
				const log = logs[index];
				const code = log.getResultCode();
				const targets = log.getTargetNumIdList();
				const id = targets[0];
				const draw = log.getResult4wayList()[0];
				if(nested && (code === rc.rc1T19 || code === rc.rc1T29 || code === rc.rc1T39)){
					// 内側の仮定の結論は外側の盤面だけに反映する。
					const side = draw.findIndex(Boolean);
					if(side < 0 || nums[id].getRemain4way()[side] <= 0) return null;
					const other = nums[id].getSurNumId()[side];
					if(other === hbc.noNumId || nums[other].getRemain4way()[hbc.opposite[side]] <= 0) return null;
					if(code === rc.rc1T29 && nums[id].getHands4way()[side] !== 0) return null;
					const inner = copy.explainTrial(url,[log],nums,copy.islands,innerPlans.get(index),true);
					const drawsBridge = code !== rc.rc1T29;
					if(!inner || inner.origin !== id ||
						inner.assumption !== (drawsBridge ? rc.rc1T1S : rc.rc1T2S) ||
						inner.direction[side] !== -draw[side]) return null;
					if(!innerPlans.has(index)) innerPlans.set(index,inner);
					const cost = inner.nestedScore;
					if(cost === undefined) return null;
					proof.push({index,code,targets,draw,inner,hints:[],adjusted:[],cost});
					if(drawsBridge){
						copy.drawFrom(d,id,1,side);
					}else{
						copy.setPair(d,id,other,side,0);
					}
				}else if(code === rc.rc1I11 || code === rc.rc1I12 || code === rc.rc1I21){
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
					proof.push({index,code,targets,draw,...islandCost(nums,ids)});
				}else{
					const [[actual,reason]] = copy.preview(d,id);
					if(reason !== code || actual.some((n,i) => n !== draw[i])) return null;
					proof.push({index,code,targets,draw,...localCost(nums,id,draw,code)});
					copy.drawFrom4way(d,id,draw);
				}
			}
			copy.limitDeadEndPairs(d);
			if(singleExit){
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
						side < 0 || log.getResult4wayList()[0][side] !== -1 ||
						before[origin].getHands4way()[side] !== 0 || before[origin].getRemain4way()[side] !== remain ||
						!before[neighbor].clone(d).setIsEndDirTrue(hbc.opposite[side],remain)) return null;
				}
				// 出口の認識は省略対象の履歴と分離し、縮約後も必ず最後の一手として数える。
				proof.push({index:logs.length,code:terminal,targets:[origin],draw:hbc.default4way.all0,
					...islandCost(nums,members)});
			}else if(target === null){
				const island = copy.islands.get(nums[witness[0]].getParentIslandId())!;
				const members = island.getNumList(d);
				if(island.getActiveNumList(d).length || members.length !== witness.length ||
					!witness.every(id => members.includes(id))) return null;
			}else if(copy.preview(d,target)[0][1] !== terminal) return null;
			return proof;
		};
		const alternatives = witnesses.flatMap(witness => {
			const reduced = reduceSteps(logs,indices => replay(indices,witness),fixed?.steps.map(step => step.index));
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
			direction, terminal, target, ...(singleExit ? { notifications, remain:before[origin].getRemainSelf() } : {}), ...best };
	}

	public solve(maxdepth:number, options:BalanceOptions & {cutEdges?:boolean; parityChains?:boolean} = {}):string{
		this.useCutEdges = options.cutEdges !== false;
		this.useParityChains = options.parityChains !== false;
		this.balanceOptions = options;
		let result = this.logicSolve(hbc.rootDepth,true);
		let usedDepth:number = maxdepth;
		if(this.isFinished(result)){
			//解答完了
			usedDepth = hbc.rootDepth;
		}else{
			if(maxdepth > hbc.rootDepth){
				let finishFlg:boolean=false;
				// console.log("@trial 1");
				// console.log("@trySetRemain0");
				for(let i:number = 0;i < this.numCount;i++){
					if(this.trySetRemain0(hbc.firstTrialDepth,i)){
						result = this.logicSolve(hbc.rootDepth,true);
						if(this.isFinished(result)){
							usedDepth = hbc.firstTrialDepth;
							finishFlg = true;
							break;
						}
					}
				}
				
				if(!finishFlg){
					//一段仮定(先読み)
					// console.log("@trialSolve");
					while(this.trialSolve(hbc.firstTrialDepth,hbc.firstTrialDepth)){
						result = this.logicSolve(hbc.rootDepth,false);
						if(this.isFinished(result)){
							usedDepth = hbc.firstTrialDepth;
							finishFlg = true;
							break;
						}
					}

					if(!finishFlg){
						//効率化多段仮定
						if(maxdepth > hbc.firstTrialDepth){
							// console.log("@trialSolve-2");
							while(this.trialSolve(hbc.firstTrialDepth,maxdepth)){
								result = this.logicSolve(hbc.rootDepth,false);
								if(this.isFinished(result)){
									usedDepth = maxdepth;
									finishFlg = true;
									break;
								}
							}	
						}
					}
				}
			}
		}
		this.resultLogArr[hbc.rootDepth].push(new ResultLog(hbc.noIds,hbc.noIds,hbc.logDraws.unchanged,ResultLog.withDepth(result, usedDepth)));
		return result;

	}
	
	// 行き止まりの通知から決まる上限は独立した手として加点しない。
	private limitDeadEndPairs(depth:number):void{
		if(this.balanceOptions.deadEndPairs === false) return;
		const nums = this.numDict[depth];
		const pairs = deadEndPairs(nums);
		for(const {from,to,dir} of this.hasUnknown ? [...pairs] : pairs){
			if(this.hasUnknown && (nums[from].getRemain4way()[dir] < hbc.maxBridges ||
				nums[to].getRemain4way()[hbc.opposite[dir]] < hbc.maxBridges)) continue;
			this.setPair(depth,from,to,dir,1);
			this.numsToCheckStack.push(from,to);
		}
	}

	private logicSolve(depth:number,useCountFlg:boolean):string{
		this.limitDeadEndPairs(depth);
		//手筋領域
		let numId:number|undefined = this.numsToCheckStack.pop();
		let fromNum:Num;
		let logicResult:NumResult;
		let islandCheckResult:boolean;
		do{
			//本数確定系ループ
			do{
				//島手筋ループ
				while(typeof numId === 'number'){
					//数字手筋ループ
					fromNum = this.getDepthNum(depth,numId);
					if(this.hasUnknown){
						if(fromNum.getIsLogicChecked()){
							numId = this.numsToCheckStack.pop();
							continue;
						}
						logicResult = this.preview(depth,numId);
						if(logicResult[0][1].startsWith(hbc.resultKind.unchanged)) fromNum.setIsLogicCheckedTrue();
					}else{
						logicResult = fromNum.checkLogics(true);
					}
					switch(logicResult[0][1].charAt(0)){
						case hbc.resultKind.contradiction:	//破綻またはエラー
							// console.log("depth=" + depth + " " + fromNum.getAddress() + " " + logicResult[0]);
							this.resultLogArr[depth].push(new ResultLog([numId],[numId],[logicResult[0][0]],ResultLog.withDepth(logicResult[0][1], depth)));

							return logicResult[0][1]
						case hbc.resultKind.unchanged:	//変化なし
							break;
						default:	//手筋実行あり(確定)
							// console.log("depth=" + depth + " " + fromNum.getAddress() + " " + logicResult[0]);
							//仮定でない場合、確定内容の履歴を作成
							this.resultLogArr[depth].push(new ResultLog([numId],[numId],[logicResult[0][0]],logicResult[0][1]));
							if(this.hasUnknown){
								this.drawMixed(depth,numId,logicResult[0][0]);
							}else{
								logicResult[0][0].forEach((hon:number,dir:number) => this.drawLine(depth,fromNum,logicResult[1],hon,dir));
								//残り本数が0の場合は島に伝える
								if(logicResult[1] == 0){
									(this.islands.get(fromNum.getParentIslandId()) as Island).inactivateNum(depth,numId);
								}
							}
							break;
					}
					numId = this.numsToCheckStack.pop();
				}
				//島手筋が全てチェックし終わるまでループ
				islandCheckResult = (depth === hbc.rootDepth && this.useCutEdges && this.checkCutEdge("basic"))
					|| this.checkEndIslands(depth);
				this.limitDeadEndPairs(depth);
				islandCheckResult ||= this.numsToCheckStack.length > 0;
				numId = this.numsToCheckStack.pop();
			}while(islandCheckResult)
			if(depth === hbc.rootDepth){
				const chain = useCountFlg && this.checkMinHonsu(depth);
				if(!chain || !this.numsToCheckStack.length){
					const changed = this.checkWallPinch() || (this.useCutEdges && this.checkCutEdge("extended"))
						|| (this.useCutEdges && this.balanceOptions.cutEnds !== false && this.checkCutEnd())
						|| (this.useParityChains && this.checkParityChain())
						|| (this.useCutEdges && this.balanceOptions.twoEdgeCut !== false && this.checkTwoEdgeCut())
						|| (this.useCutEdges && this.balanceOptions.oneEdgeCut !== false && this.checkOneEdgeCut())
						|| (this.balanceOptions.boardBalance !== false && this.checkBalance(Level.boardBalance))
						|| (this.balanceOptions.islandBalance !== false && this.checkBalance(Level.islandBalance))
						|| this.checkAB(this.balanceOptions);
					if(!changed && this.balanceOptions.spanningTree !== false) this.checkSpanningTree();
				}
			}
			if(this.numsToCheckStack.length) this.limitDeadEndPairs(depth);
			numId = this.numsToCheckStack.pop();
		}while(typeof numId === 'number')
		return this.checkResult(depth);
	}

	private initDepth(depth:number):void{
		this.islands.forEach((isl) => isl.makeNextDepth(depth));
		this.numDict[depth] = this.numDict[depth - 1].concat();
		this.resultLogArr.splice(depth);
		this.resultLogArr.push([]);
	}

	private trialSolve(depth:number,maxDepth:number):boolean{
		let result:boolean;
		let currentTrialId:number=this.currentId;
		for(let i:number = 0; i < this.numCount; i++){
			if(this.numDict[depth-1][currentTrialId].getRemainSelf()>0){
				//左と上向き仮定
				for(const j of hbc.trialDirections){
					if(this.numDict[depth-1][currentTrialId].getRemain4way()[j] > 0){
						result = this.tryDir(depth,maxDepth,currentTrialId,j);
						if(result){
							return result;
						};
					}
				}
			}
			currentTrialId = (currentTrialId + 1) % this.numCount;
		};
		return false;
	}

	private contradictionBranch(depth:number,label:string,terminal:string):BranchLog{
		const branch = ResultLog.branch(label,this.resultLogArr[depth],BranchOutcome.contradiction);
		const rc = hbc.resultCode;
		if(terminal !== rc.rc902 && terminal !== rc.rc903) return {...branch,terminal};
		const closed = [...this.islands.values()]
			.filter(i => !i.getActiveNumList(depth).length)
			.map(i => [...i.getNumList(depth)])
			.filter(ids => ids.length && ids.length < this.numCount);
		return {...branch,terminal,closed};
	}

	private tryDir(depth:number,maxDepth:number,tryTargetId:number,dir:number):boolean{
		//仮定するまえに手筋適用可能な有意仮定かで実行の足切り
		let prevTarget:Num = this.numDict[depth-1][tryTargetId];
		let tryTargetId2:number = prevTarget.getSurNumId()[dir];
		let prevTarget2:Num = this.numDict[depth-1][tryTargetId2];
		let resultCheck1:NumResult = prevTarget.trySetRemain1way(dir,0);
		let resultCheck2:NumResult = prevTarget2.trySetRemain1way(hbc.opposite[dir],0);
		//このresultCheckは破綻にならない（破綻する場合通常手筋の適用範囲内）
		
		//有効な仮定の場合
		if(resultCheck1[0][1].charAt(0) == hbc.resultKind.draw || resultCheck2[0][1].charAt(0) == hbc.resultKind.draw ||
			(this.hasUnknown && (resultCheck1[0][1].startsWith(hbc.resultKind.contradiction) ||
				resultCheck2[0][1].startsWith(hbc.resultKind.contradiction) ||
				(prevTarget.isUnknown() && prevTarget.getRemainSelf() === prevTarget.getRemain4way()[dir]) ||
				(prevTarget2.isUnknown() && prevTarget2.getRemainSelf() === prevTarget2.getRemain4way()[hbc.opposite[dir]])))){
			let solveResultCode:string;
			//仮定初期化
			this.initDepth(depth);

			let tryTarget:Num = this.getDepthNum(depth,tryTargetId);
			let tryTarget2:Num = this.getDepthNum(depth,tryTargetId2);
			
			//引き本数0の仮定
			// console.log("try-remain0 starts id= " + tryTargetId + " dir= " + dir);
			if(this.hasUnknown){
				this.setPair(depth,tryTargetId,tryTargetId2,dir,0);
			}else{
				if(tryTarget.setRemain1way(dir,0)){
					this.numsToCheckStack.push(tryTargetId);
				}
				if(tryTarget2.setRemain1way(hbc.opposite[dir],0)){
					this.numsToCheckStack.push(tryTargetId2);
				}
			}
			this.resultLogArr[depth].push(new ResultLog(hbc.noIds,[tryTargetId,tryTargetId2],hbc.logDraws.blocked[dir],hbc.resultCode.rc1T1S));
			solveResultCode = this.logicSolve(depth,false);
			if(solveResultCode.startsWith(hbc.resultKind.contradiction)){
				this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[tryTargetId],hbc.logDraws.plus1[dir],hbc.resultCode.rc1T19,[this.contradictionBranch(depth,BranchLabel.remain0,solveResultCode)]));
				// console.log("try-remain0 succeeded drawLine Id=" + tryTargetId + " dir= " + dir);
				this.drawFrom(depth - 1,tryTargetId,1,dir);
				return true;
			}else if(solveResultCode === hbc.resultCode.rc010){
				//解答を見つけた場合、リストに加えてそれ以外の場合を継続して探索
				this.addAnswer(depth);
				//TODO解発見パターン
				return false;
			}else if(depth < maxDepth){
				//次の深さの仮定を実行する
				while(this.trialSolve(depth + 1,maxDepth)){
					solveResultCode = this.logicSolve(depth,false);
					if(solveResultCode.startsWith(hbc.resultKind.contradiction)){
						this.resultLogArr[depth - 1].push(new ResultLog(hbc.noIds,[tryTargetId],hbc.logDraws.plus1[dir],hbc.resultCode.rc1T39,[this.contradictionBranch(depth,BranchLabel.nestedRemain0,solveResultCode)]));
						this.drawFrom(depth - 1,tryTargetId,1,dir);
						return true;
					}else if(solveResultCode === hbc.resultCode.rc010){
						//解答を見つけた場合、リストに加えてそれ以外の場合を継続して探索
						this.addAnswer(depth);
						//TODO解発見パターン
						return false;
					}
				}
			}
		}
		//全探索の場合ここに分岐を追加する

		//線引き仮定：効率化のため次の深さの探索は行わない：ここを省いても全探索は保証できる
		if(prevTarget.getHands4way()[dir] == 0){
			// console.log("try draw starts id= " + tryTargetId + " dir= " + dir);
			//仮定初期化
			this.initDepth(depth);

			this.drawFrom(depth,tryTargetId,1,dir);
			this.resultLogArr[depth].push(new ResultLog(hbc.noIds,[tryTargetId],hbc.logDraws.plus1[dir],hbc.resultCode.rc1T2S));
			let solveResultCode:string = this.logicSolve(depth,false);
			if(solveResultCode.startsWith(hbc.resultKind.contradiction)){
				this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[tryTargetId,tryTargetId2],hbc.logDraws.blocked[dir],hbc.resultCode.rc1T29,[this.contradictionBranch(depth,BranchLabel.draw,solveResultCode)]));
				// console.log("try draw succeeded id= " + tryTargetId + "id2 = " + tryTargetId2);
				this.setPair(depth - 1,tryTargetId,tryTargetId2,dir,0);
				this.numsToCheckStack.push(tryTargetId);
				this.numsToCheckStack.push(tryTargetId2);
				return true;
			}
			//TODO解発見パターン
		}
		//ここに到達する場合、未探索の枝がある
		return false;
	}

	/**
	 * 周囲の数字から対象の残り本数分引ききられた場合を仮定する
	 * @param depth 
	 * @param tryTargetId 
	 * @returns 
	 */
	private trySetRemain0(depth:number,tryTargetId:number,changesOnly = false):boolean{
		let targetNum0:Num = this.numDict[depth-1][tryTargetId];
		let targetRemain:number = targetNum0.getRemainSelf();
		if(targetNum0.isUnknown() || targetRemain > hbc.maxBridges || targetRemain == 0 || (this.islands.get(targetNum0.getParentIslandId()) as Island).getActiveNumList(depth-1).length == 1){
			return false;
		}else{
			//残り本数と同じ残り引き本数の数字がない場合無意味なのでスキップ...条件1
			if(targetNum0.getRemain4way().findIndex((val: number) => val == targetRemain) < 0){
				return false;
			}
			// console.log("try-deadend id=" + tryTargetId);
			//仮定初期化
			this.initDepth(depth);
			let hands4way:N4way = targetNum0.getHands4way();
			let remain4way:N4way = targetNum0.getRemain4way();
			let handsRemainDir:number = 0;
			let targetList:number[]=[];
			const tempResultList:N4way[] = [];
			targetNum0.getSurNumId().forEach((set0Id: number,dir: number) => {
				// console.log("dir=" + dir);
				//条件1の方向は含めない...条件2
				if(remain4way[dir] > 0 && (hands4way[dir] > 0 || remain4way[dir] != targetRemain)){
					// 追加の橋を禁止する仮定は、両端の数字に同時に反映する。
					this.setPair(depth,tryTargetId,set0Id,dir,0);
					this.numsToCheckStack.push(set0Id);
					targetList.push(set0Id);
					tempResultList.push(hbc.default4way.minus1[hbc.opposite[dir]]);
					handsRemainDir= dir;
				}
			});
			if(targetList.length==0){
				return false;
			}
			this.numsToCheckStack.push(tryTargetId);
			this.resultLogArr[depth].push(new ResultLog([tryTargetId],targetList,tempResultList,hbc.resultCode.rc1T4S));
			
			let solveResult:string = this.logicSolve(depth,false);
			//破綻した場合
			if(solveResult.startsWith(hbc.resultKind.contradiction)){
				if( targetList.length == 1){
					// console.log("drawLine Id=" + tryTargetId + " dir= " + handsRemainDir);
					this.drawFrom(depth - 1, tryTargetId, 1, handsRemainDir);
					const branch = this.hasUnknown
						? {...this.contradictionBranch(depth,BranchLabel.remain0,solveResult),terminal:undefined,replayTerminal:solveResult}
						: ResultLog.branch(BranchLabel.remain0,this.resultLogArr[depth],BranchOutcome.contradiction);
					this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[tryTargetId],hbc.logDraws.plus1[handsRemainDir],hbc.resultCode.rc1T49,changesOnly ? [branch] : undefined));

					return true;
				}
			}else{
				let tryTarget:Num = this.numDict[depth][tryTargetId];
		
				//調査対象に0本指定した数字以外から線を引いていた場合無効
				let drawDir:number = -1;
				let drawCount:number = tryTarget.getHands4way().reduce((prev:number,hon:number,dir:number) => {
					let tempFlg:boolean = hon > hands4way[dir];
					if(tempFlg){
						drawDir = dir;
					}
					return prev + Number(tempFlg);
				},0);
	
				//
				switch(drawCount){
					case 0:
						let changed = !changesOnly && !this.hasUnknown;
						let targetIsland:Island = this.islands.get(tryTarget.getParentIslandId()) as Island
						//島で残っている数字が調査対象のみの場合(引ききりで行き止まりとなる場合)
						if((targetIsland.getActiveNumList(depth).length - Number(tryTarget.getRemainSelf() > 0)) == 0){
							const branches = changesOnly
								? [{...ResultLog.branch(BranchLabel.remain0,this.resultLogArr[depth],BranchOutcome.continued),
									...(this.hasUnknown ? {closed:[targetIsland.getNumList(depth).concat()]} : {})}]
								: undefined;
							targetNum0.getSurNumId().forEach((id:number,dir:number) =>{
								//条件2の対偶:線を引ききる可能性のある方向(条件2自体はset0の対象外を外すためにremain>0を加えている)
								if(hands4way[dir] == 0 && remain4way[dir] == targetRemain){
									// console.log("setRem0 Id=" + id + " dir= " + hbc.opposite[dir]);
									const updated = this.numDict[depth - 1][id].setIsEndDirTrue(hbc.opposite[dir],targetRemain);
									if((changesOnly || this.hasUnknown) && !updated) return;
									changed = true;
									this.numsToCheckStack.push(id);
									this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[id],hbc.logDraws.minus1[dir],hbc.resultCode.rc1T41,branches));
								}
							});
							return changed;
						}/*else{
							//実際の引きなしで残り0を仮定して効果がない場合は引きまで試す。
							//到達するまでの実行結果を流用するために2段目の仮定盤面を使用する。
						}
						*/
						break;
						/*
					case 1:
						if(this.trySetRemain0Sub(depth,tryTargetId,drawDir)){

						}else{
							return false;
						}
						break;
						*/
					default:
						break;
				}
			}
			return false;
		}
	}
	/*
	private trySetRemain0Sub(currentDepth:number,tryRootId:number,dir:number):boolean{
		this.initDepth(currentDepth + 1);
		let rootNum0:Num = this.numDict[currentDepth][tryRootId];
		let toNum:Num = this.getDepthNum(currentDepth + 1, rootNum0.getSurNumId()[dir]);
		this.drawFrom(currentDepth + 1,tryRootId,rootNum0.getRemainSelf(),dir);
		let result:string = this.logicSolve(currentDepth + 1,false);
		let rootParentIdAfter:number = this.numDict[currentDepth + 1][tryRootId].getParentIslandId();

		if(result ==hbc.resultCode.rc902){
			if((this.islands.get(rootParentIdAfter) as Island).getActiveNumList(currentDepth + 1).length == 0){
				return true;
			}else{
				return false;
			}
		}else{
			if(result.charAt(0) ==hbc.resultKind.contradiction){
				return false;
			}else{
				return false;
			}
		}
	}
	*/
	private checkResult(depth:number):string{
		if(this.hasUnknown && this.numDict[depth].some(n => n.isUnknown()
			? n.getRemainSelf() === 0 && !n.getHands4way().some(Boolean)
			: n.getRemainSelf() > n.getRemain4way().reduce((a,b) => a+b,0))){
			return hbc.resultCode.rc901;
		}
		let islandsCount:number = 0;
		let activeIslandsCount:number = 0;
		let inactiveIsland:Island|null = null;
		for(let island of this.islands.values()){
			islandsCount += Number(island.getNumList(depth).length > 0);
			if(island.getActiveNumList(depth).length > 0){
				activeIslandsCount += 1;
			}else{
				inactiveIsland = island;
			}
		}
		if(activeIslandsCount > 0){
			if(activeIslandsCount < islandsCount){
				//孤立島あり
				if(depth === hbc.rootDepth){
					this.resultLogArr[depth].push(new ResultLog(hbc.noIds,(inactiveIsland as Island).getNumList(depth),hbc.logDraws.unchanged,ResultLog.withDepth(hbc.resultCode.rc902, depth)));
				}
				return hbc.resultCode.rc902
			}else{
				return hbc.resultCode.rc091
			}
		}else{
			if(islandsCount > 1){
				if(depth === hbc.rootDepth){
					this.resultLogArr[depth].push(new ResultLog(hbc.noIds,(inactiveIsland as Island).getNumList(depth),hbc.logDraws.unchanged,ResultLog.withDepth(hbc.resultCode.rc903, depth)));
				}
				return hbc.resultCode.rc903
			}else{
				return hbc.resultCode.rc010;
			}
		}
	}

	private getDepthNum(depth:number,id:number):Num{
		let tempNum = this.numDict[depth][id];
		if(tempNum.getDepth() == depth){
			return tempNum;
		}else{
			return this.numDict[depth][id] = tempNum.clone(depth);
		}
	}
	/**
	 * 根元の数字から線引き処理をする
	 * @param depth 仮定の深度
	 * @param fromNum 引き元の数字
	 * @param hon 引き本数
	 * @param dir 引き方向
	 * @param notifyFlg 線引き後に周囲の数字に本数減を通知するか
	 * @returns 残り本数減で周囲の数字にチェック対象が出たか
	 */
	private drawFrom(depth:number,fromNumId:number,hon:number,dir:number){
		if(this.hasUnknown){
			this.drawMixed(depth,fromNumId,hbc.byDirection(d => d === dir ? hon : 0));
			return;
		}
		let fromNum:Num = this.getDepthNum(depth,fromNumId);
		let fromRemain:number = fromNum.drawFrom(dir,hon);

		//線と引き先
		this.drawLine(depth,fromNum,fromRemain,hon,dir);
		//0になった場合非活性化する
		if(fromRemain == 0){
			(this.islands.get(fromNum.getParentIslandId()) as Island).inactivateNum(depth,fromNum.getId());
		}
		if(fromRemain <= hbc.maxBridges){
			this.notify4way(depth,fromNumId,fromRemain);
		}
	}
	
	/**
	 * 線と引き先のみの線引き処理
	 * @param depth 
	 * @param fromNum 
	 * @param fromRemain 引いた後の残り本数
	 * @param hon 
	 * @param dir 
	 */
	private drawLine(depth:number,fromNum:Num,fromRemain:number,hon:number,dir:number){
		if(hon > 0){	//線引き
			const toId = fromNum.getSurNumId()[dir];
			const toNum = this.getDepthNum(depth,toId);
			// 橋が通る空白マスごとに、交差する方向の上限を0にする。
			const from = fromNum.getAddress();
			const dx = hbc.dirX[dir], dy = hbc.dirY[dir];
			const crossing = dx === 0 ? hbc.horizontal : hbc.vertical;
			let x = from.x + dx, y = from.y + dy;
			while(this.boardAbst[y][x] === hbc.emptyCell){
				const ids = this.boardEmpty[y][x].getSurNumId();
				for(const side of crossing){
					const id = ids[side];
					if(id <= hbc.noNumId) continue;
					const target = this.getDepthNum(depth,id);
					if(target.getRemainSelf() > 0 && target.setRemain1way(hbc.opposite[side],0)){
						this.numsToCheckStack.push(id);
					}
				}
				x += dx;
				y += dy;
			}

			//数字引き
			const toRemain = toNum.drawTo(hbc.opposite[dir],hon,fromRemain);
			if(toRemain < hbc.maxBridges){
				this.notify4way(depth,toId,toRemain);
				//引き先が0になった場合非活性化する
				if(toRemain == 0){
					(this.islands.get(toNum.getParentIslandId()) as Island).inactivateNum(depth,toNum.getId());
				}
			}

			//島のマージ
			let fromParentId = fromNum.getParentIslandId();
			let toParentId = toNum.getParentIslandId();
			//引き元と引き先の島Idが異なる場合は島をマージする
			if(fromParentId != toParentId){
				this.mergeIslands(depth,fromParentId,toParentId);
			};
		}else if(fromRemain < hbc.maxBridges){	//残り引き本数減:0本方向に通知して手筋チェック対象に加える
			let nextId:number = fromNum.getSurNumId()[dir];
			if(nextId > hbc.noNumId){
				if(this.numDict[depth][nextId].getRemainSelf() > 0){
					const nextTarget = this.getDepthNum(depth,nextId);
					if(nextTarget.setRemain1way(hbc.opposite[dir],fromRemain)){
						this.numsToCheckStack.push(nextTarget.getId());
					}
				}
			}
		}
	}

	// 数字なしの島は上限の減少だけでも残り0本になりうる。
	private reduceMixedLimit(depth:number,id:number,dir:number,max:number):void{
		const num = this.getDepthNum(depth,id);
		const wasOpen = num.getRemainSelf() > 0;
		if(num.setRemain1way(dir,max)){
			this.numsToCheckStack.push(id);
			if(wasOpen && num.getRemainSelf() === 0){
				this.islands.get(num.getParentIslandId())!.inactivateNum(depth,id);
			}
		}
	}

	private setPair(depth:number,from:number,to:number,dir:number,max:number):void{
		if(this.hasUnknown){
			this.reduceMixedLimit(depth,from,dir,max);
			this.reduceMixedLimit(depth,to,hbc.opposite[dir],max);
		}else{
			this.getDepthNum(depth,from).setRemain1way(dir,max);
			this.getDepthNum(depth,to).setRemain1way(hbc.opposite[dir],max);
		}
	}

	// 数字なしの島を含む盤面では、常に辺の両端の上限をそろえる。
	private drawMixed(depth:number,id:number,draw:N4way):void{
		const from = this.getDepthNum(depth,id);
		if(draw.some((h,d) => h < 0 || h > from.getRemain4way()[d]) ||
			draw.reduce((a,b) => a+b,0) > from.getRemainSelf()){
			throw new RangeError("引き本数不正");
		}
		const changed = [id];
		for(const dir of Directions){
			const hon = draw[dir];
			if(!hon) continue;
			const to = from.getSurNumId()[dir];
			const other = this.getDepthNum(depth,to);
			from.drawFrom(dir,hon);
			other.drawFrom(hbc.opposite[dir],hon);
			if(from.getParentIslandId() !== other.getParentIslandId()) this.mergeIslands(depth,from.getParentIslandId(),other.getParentIslandId());
			changed.push(to);
			const across = dir % 2 === 0 ? hbc.vertical : hbc.horizontal;
			const dx = hbc.dirX[dir], dy = hbc.dirY[dir];
			let x = from.getAddress().x + dx, y = from.getAddress().y + dy;
			while(this.boardAbst[y][x] === hbc.emptyCell){
				const ids = this.boardEmpty[y][x].getSurNumId();
				for(const side of across){
					const target = ids[side];
					if(target === hbc.noNumId) continue;
					const back = hbc.opposite[side];
					const next = this.numDict[depth][target].getSurNumId()[back];
					if(next !== hbc.noNumId) this.setPair(depth,target,next,back,0);
				}
				x += dx;
				y += dy;
			}
		}
		for(const n of changed){
			const num = this.getDepthNum(depth,n);
			const island = this.islands.get(num.getParentIslandId())!;
			if(num.getRemainSelf() === 0 && island.getActiveNumList(depth).includes(n)){
				island.inactivateNum(depth,n);
			}
			for(const dir of Directions){
				const to = num.getSurNumId()[dir];
				if(to === hbc.noNumId) continue;
				const other = this.numDict[depth][to];
				const max = Math.min(num.getRemainSelf(),other.getRemainSelf(),
					num.getRemain4way()[dir],other.getRemain4way()[hbc.opposite[dir]]);
				this.setPair(depth,n,to,dir,max);
			}
		}
		this.numsToCheckStack.push(...changed);
	}

	// 島の合併前の行き止まり通知だけで矛盾や確定にならないか、現在の盤面で確認する。
	private preview(depth:number,id:number):NumResult{
		const num = this.numDict[depth][id];
		const proposed = num.previewLogics();
		if(!this.hasUnknown || num.isUnknown() || num.getRemainSelf() === 0) return proposed;
		const [[draw,code]] = proposed;
		if(!code.startsWith(hbc.resultKind.draw) && !code.startsWith(hbc.resultKind.contradiction)) return proposed;
		const limits = num.getRemain4way(), remain = num.getRemainSelf();
		const slack = limits.reduce((a,b) => a+b,0) - remain;
		if(slack < 0) return [[hbc.default4way.all0,hbc.resultCode.rc901],0];
		const minimum = hbc.byDirection(d => Math.max(0,limits[d]-slack));
		if(code.startsWith(hbc.resultKind.draw) && draw.every((h,d) => h <= minimum[d])) return proposed;
		for(let a = 0; a <= limits[0]; a++){
			for(let b = 0; b <= limits[1]; b++){
				for(let c = 0; c <= limits[2]; c++){
					const d = remain - a - b - c;
					if(d < 0 || d > limits[3]) continue;
					const assignment:N4way = [a,b,c,d];
					if(code.startsWith(hbc.resultKind.draw) && assignment.every((h,i) => h >= draw[i])) continue;
					const copy = this.snapshot(depth);
					copy.drawMixed(hbc.rootDepth,id,assignment);
					if(!copy.checkResult(hbc.rootDepth).startsWith(hbc.resultKind.contradiction) && copy.possiblyConnected()){
						return minimum.some(Boolean)
							? [[minimum,hbc.resultCode.rc1B00],remain-minimum.reduce((x,y) => x+y,0)]
							: [[hbc.default4way.all0,hbc.resultCode.rc000],remain];
					}
				}
			}
		}
		return proposed;
	}

	private snapshot(depth:number):HashiBoard{
		// 盤面の配置は共通、探索中に変化する数字・島・履歴は複製する。
		const copy = new HashiBoard(this.height,this.width);
		copy.boardAbst = this.boardAbst;
		copy.boardEmpty = this.boardEmpty;
		copy.numIdMap = this.numIdMap;
		copy.numCount = this.numCount;
		copy.hasUnknown = this.hasUnknown;
		copy.numDict = [this.numDict[depth].map(n => n.clone(hbc.rootDepth))];
		copy.islands = new Map([...this.islands].map(([id,i]) => [id,i.cloneRoot(depth)]));
		return copy;
	}

	private possiblyConnected():boolean{
		const nums = this.numDict[hbc.rootDepth];
		if(!nums.length) return true;
		const reached = new Set([0]);
		for(const id of reached){
			const n = nums[id];
			for(const dir of Directions){
				const to = n.getSurNumId()[dir];
				if(to !== hbc.noNumId && (n.getHands4way()[dir] || n.getRemain4way()[dir])) reached.add(to);
			}
		}
		return reached.size === nums.length;
	}

	private notify4way(depth:number,rootId:number,remain:number):boolean{
		let result:boolean = false;
		this.numDict[depth][rootId].getSurNumId().forEach((targetId:number,dir:number)=>{
			if(targetId > hbc.noNumId){
				let targetNum:Num = this.getDepthNum(depth,targetId);
				if(targetNum.getRemainSelf() > 0){
					let tempResult = targetNum.setRemain1way(hbc.opposite[dir],remain);
					if(tempResult){
						this.numsToCheckStack.push(targetId);
					}
					result = result || tempResult;
				}
			}
		});
		return result;
	}

	private drawFrom4way(depth:number,fromId:number,draw4way:N4way):void{
		if(this.hasUnknown){
			this.drawMixed(depth,fromId,draw4way);
			return;
		}
		let targetNum = this.getDepthNum(depth,fromId);
		let remain:number = targetNum.execLogic(draw4way);
		this.drawTo4way(depth,targetNum,draw4way,remain);
		if(remain == 0){
			(this.islands.get(targetNum.getParentIslandId()) as Island).inactivateNum(depth,fromId);
		}
		
	}

	private drawTo4way(depth:number,fromNum:Num,draw4way:N4way,remain:number){
		draw4way.forEach((hon:number,dir:number) => this.drawLine(depth,fromNum,remain,hon,dir));
	}

	private mergeIslands(depth:number,rootIslandId:number,mergeIslandId:number):void{
		let mergeIsland:Island =this.islands.get(mergeIslandId) as Island;
		mergeIsland.getNumList(depth).forEach((id)=>{
			this.getDepthNum(depth,id).setParentIslandId(rootIslandId);
		});
		(this.islands.get(rootIslandId) as Island).mergeIsland(depth,mergeIsland);
	}


	private updateIslandPair(a:Num,b:Num,dir:number):boolean{
		if(a.isUnknown() || b.isUnknown()) return false;
		// 一方が外で完成しても、もう一方から島の外へ出られる。
		// setEnd() は出口が一つのときだけ使い、ここでは二つの出口間だけを更新する。
		const back = hbc.opposite[dir];
		const limit = Math.min(a.getRemain4way()[dir], b.getRemain4way()[back]);
		const fromA = b.getRemainSelf() <= limit && a.setIsEndDirTrue(dir,b.getRemainSelf());
		const fromB = a.getRemainSelf() <= limit && b.setIsEndDirTrue(back,a.getRemainSelf());
		return fromA || fromB;
	}

	private checkEndIslands(depth:number):boolean{
		let result:boolean =false;

		this.islands.forEach((isl) => {
			// 全数字がつながった島は行き止まりにならない。
			if(this.hasUnknown && isl.getNumList(depth).length === this.numCount){
				isl.setIsIslandEndChecked(depth,true);
				return;
			}
			//島ごとに出口が一つだけになっているか調べる
			switch(isl.getActiveNumList(depth).length){
				case 1:
					if(isl.getNumList(depth).length > 1 && !isl.getIsIslandEndChecked(depth)){
						let nextTarget:Num
						//出口が一つの島なら行き止まりを設定できる可能性がある。
						isl.getActiveNumList(depth).forEach((numId) => {
							nextTarget = this.getDepthNum(depth,numId);
							let remainSelf:number = nextTarget.getRemainSelf();
							let tempResult:boolean = nextTarget.setEnd();
							result =result||tempResult;
							if(tempResult){
								this.resultLogArr[depth].push(new ResultLog(isl.getNumList(depth).concat(),[numId],hbc.logDraws.unchanged,hbc.resultCode.rc1I11));
							}
							this.numsToCheckStack.push(nextTarget.getId());
							let statusChangeIdList:number[]=[];
							nextTarget.getSurNumId().forEach((surNumId:number,dir:number) => {
								//出口の残り本数を1方向に引き切れるか確認する
								if(surNumId > hbc.noNumId && !nextTarget.isUnknown() && remainSelf <= hbc.maxBridges){
									//自身の残り本数が、受け取った行き止まり手筋用残り本数より多い場合に成功する
									if(remainSelf <= this.numDict[depth][surNumId].getRemain4way()[hbc.opposite[dir]]){
										tempResult = this.getDepthNum(depth,surNumId).setIsEndDirTrue(hbc.opposite[dir],remainSelf);
										if(tempResult){
											statusChangeIdList.push(surNumId);
										}
										result= result || tempResult;
									}
								}
							});
							
							if(statusChangeIdList.length > 0){
								this.resultLogArr[depth].push(new ResultLog([numId],statusChangeIdList,hbc.logDraws.unchanged,hbc.resultCode.rc1I12));
							}
						});
					}
					break;
				case 2:
					if(isl.getNumList(depth).length > 2 && !isl.getIsIslandEndChecked(depth)){
						let numIds:number[] = isl.getActiveNumList(depth);
						let num0:Num = this.numDict[depth][numIds[0]];
						//出口の数字が二つでその数字が隣接している場合、二つの出口間の行き止まりを調べる
						num0.getSurNumId().forEach((id:number,dir:number) =>{
							//idが一致するのは高々1回なのでforeach中に操作してよい
							if(id == numIds[1]){
								let tempResult:boolean = false;
								let nextTarget0:Num = this.getDepthNum(depth,numIds[0]);
								let nextTarget1:Num = this.getDepthNum(depth,id);
								tempResult = this.updateIslandPair(nextTarget0,nextTarget1,dir);
								if(tempResult){
									this.numsToCheckStack.push(numIds[0]);
									this.numsToCheckStack.push(numIds[1]);
									this.resultLogArr[depth].push(new ResultLog(isl.getNumList(depth).concat(),numIds.concat(),hbc.logDraws.unchanged,hbc.resultCode.rc1I21));
								}
								result = result || tempResult;
							}
						});
					}
					break;
				case 3:
					break;
				default:
					break;
			}
			isl.setIsIslandEndChecked(depth,true);
		});
		return result;
	}

	/** 色別の収支で確定した一辺だけを反映し、両端から数字手筋を再開する。 */
	private checkBalance(level:typeof Level.boardBalance | typeof Level.islandBalance):boolean{
		if(this.hasUnknown) return false;
		const nums = this.numDict[hbc.rootDepth], rc = hbc.resultCode;
		return level === Level.boardBalance
			? this.applyBalance(boardBalance(nums), [rc.rc1C00, rc.rc1C01, rc.rc1C02])
			: this.applyBalance(islandBalance(nums), [rc.rc1C10, rc.rc1C11, rc.rc1C12]);
	}

	private checkAB(options:BalanceOptions){
		if(this.hasUnknown) return;
		const step = abBalance(this.numDict[hbc.rootDepth],options);
		if(!step) return;
		const rc = hbc.resultCode;
		const codes = {
			basicAB: [rc.rc1C20, rc.rc1C21, rc.rc1C22],
			extendedAB: [rc.rc1C30, rc.rc1C31, rc.rc1C32],
			localAB: [rc.rc1C40, rc.rc1C41, rc.rc1C42],
			wideAB: [rc.rc1C50, rc.rc1C51, rc.rc1C52],
			crossingChain: [rc.rc1C60, rc.rc1C61, rc.rc1C62],
		} as const;
		this.applyBalance(step,codes[step.kind]);
		return { kind: step.kind, crossing: step.crossing === true };
	}

	private applyBalance(step:Move|undefined,codes:readonly [string,string,string]):boolean{
		if(!step) return false;
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const {from,to,dir,checked} = step;
		let log:ResultLog;
		if(step.min > 0){
			const draw = hbc.byDirection(d => d === dir ? step.min : 0);
			this.drawFrom4way(depth,from,draw);
			log = new ResultLog(checked,[from],[draw],codes[0]);
		}else{
			nums[from].setRemain1way(dir,step.max);
			nums[to].setRemain1way(hbc.opposite[dir],step.max);
			// まだ1本引ける辺には×を描かず、上限変更の対象となる両端を示す。
			const blocked = step.max === 0;
			const code = codes[blocked ? 1 : 2];
			log = new ResultLog(checked,[from,to],blocked ? hbc.logDraws.blocked[dir] : hbc.logDraws.unchanged,code);
		}
		for(const id of [from,to]){
			nums[id].setIsLogicCheckedFalse();
			this.numsToCheckStack.push(id);
		}
		this.resultLogArr[depth].push(log);
		return true;
	}

	/** 内部の1本で残りが2減るので、島外へ出る本数の偶奇は経路の長さで決まる。 */
	private checkParityChain():boolean{
		if(this.hasUnknown) return false;
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const logs = this.resultLogArr[depth];
		for(const island of this.islands.values()){
			if(island.getNumList(depth).length === this.numCount) continue;
			const path = parityPath(nums,island.getActiveNumList(depth));
			if(!path) continue;

			if(path.length % 2 === 1){
				// 島外へは合計1本。どちらの端から入っても通り抜けられない。
				const targets = new Set<number>();
				for(const id of [path[0],path[path.length - 1]]){
					const end = nums[id];
					for(const dir of Directions){
						if(!end.getRemain4way()[dir]) continue;
						const other = nums[end.getSurNumId()[dir]];
						if(other.getParentIslandId() === end.getParentIslandId()) continue;
						if(other.setIsEndDirTrue(hbc.opposite[dir],1)) targets.add(other.getId());
					}
				}
				if(!targets.size) continue;
				const ids = [...targets];
				this.numsToCheckStack.push(...ids);
				logs.push(new ResultLog(path,ids,ids.map(() => hbc.default4way.all0),hbc.resultCode.rc1I31));
			}else{
				// 島外へ0本だと孤立する。両端が外へ出るため、その一つ内側から2本目が必要。
				const from = path[1], to = path[2];
				const dir = nums[from].getSurNumId().indexOf(to);
				const draw = hbc.logDraws.plus1[dir];
				this.drawFrom4way(depth,from,draw[0]);
				this.numsToCheckStack.push(from,to);
				logs.push(new ResultLog(path,[from],draw,hbc.resultCode.rc1I32));
			}
			return true;
		}
		return false;
	}

	// 本盤面で1本ずつ確定し、次の候補を使う前に数字手筋から再判定する。
	private checkCutEdge(mode:CutMode):boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const edge = cutEdges(nums,mode)[0];
		if(!edge) return false;
		const {from,to,dir} = edge;
		const draw = hbc.logDraws.plus1[dir];
		this.drawFrom4way(depth,from,draw[0]);
		for(const id of [from,to]){
			nums[id].setIsLogicCheckedFalse();
			this.numsToCheckStack.push(id);
		}
		this.resultLogArr[depth].push(new ResultLog([from,to],[from],draw,mode === "basic" ? hbc.resultCode.rc1G00 : hbc.resultCode.rc1G01));
		return true;
	}

	// 上限の変更は1辺につき両端を一組として、同じ盤面の分を一手にまとめる。
	private checkSpanningTree():boolean{
		if(this.hasUnknown) return false;
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const changes = treeLimits(nums);
		if(!changes.length) return false;
		const targets:number[] = [];
		const draws:N4way[] = [];
		for(const {from,to,dir,max} of changes){
			nums[from].setRemain1way(dir,max);
			nums[to].setRemain1way(hbc.opposite[dir],max);
			targets.push(from,to);
			// 1本までの制限では×を描かない。島内への追加禁止だけを×で示す。
			if(max === 0) draws.push(...hbc.logDraws.blocked[dir]);
			else draws.push(hbc.default4way.all0,hbc.default4way.all0);
		}
		this.numsToCheckStack.push(...new Set(targets));
		const checked = nums.filter(n => n.getRemainSelf() > 0).map(n => n.getId());
		this.resultLogArr[depth].push(new ResultLog(checked,targets,draws,hbc.resultCode.rc1G04));
		return true;
	}

	private checkOneEdgeCut():boolean{
		if(this.hasUnknown) return false;
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const cut = oneEdgeCut(nums);
		if(!cut) return false;
		const {from,to,dir,checked,add,total} = cut;
		const code = total === 1 ? hbc.resultCode.rc1G05 : hbc.resultCode.rc1G06;
		if(add){
			const draw = hbc.byDirection(d => d === dir ? add : 0);
			this.drawFrom4way(depth,from,draw);
			this.resultLogArr[depth].push(new ResultLog(checked,[from],[draw],code));
		}else{
			this.resultLogArr[depth].push(new ResultLog(checked,[from,to],hbc.logDraws.blocked[dir],code));
		}
		nums[from].setRemain1way(dir,0);
		nums[to].setRemain1way(hbc.opposite[dir],0);
		this.numsToCheckStack.push(from,to);
		return true;
	}

	private checkTwoEdgeCut():boolean{
		if(this.hasUnknown) return false;
		const depth = hbc.rootDepth;
		const cut = twoEdgeCut(this.numDict[depth]);
		if(!cut) return false;
		const {from, to, dir, checked} = cut;
		const draw = hbc.logDraws.plus1[dir];
		this.drawFrom4way(depth,from,draw[0]);
		this.numsToCheckStack.push(from,to);
		this.resultLogArr[depth].push(new ResultLog(checked,[from],draw,hbc.resultCode.rc1G03));
		return true;
	}

	private checkCutEnd():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const end = cutEnds(nums);
		if(!end) return false;
		const targets:number[] = [];
		for(const {id,dir} of end.targets){
			if(nums[id].setIsEndDirTrue(dir,end.count)) targets.push(id);
		}
		if(!targets.length) return false;
		this.numsToCheckStack.push(...targets);
		this.resultLogArr[depth].push(new ResultLog(end.checked,targets,
			targets.map(() => hbc.default4way.all0),hbc.resultCode.rc1G02));
		return true;
	}

	/** 斜めの連鎖で確定する最初の一手を適用し、次回は次の数字から調べる。 */
	private checkMinHonsu(depth:number):boolean{
		if(this.hasUnknown) return false;
		const nums = this.numDict[depth];
		for(let i = 0; i < this.numCount; i++){
			const id = this.currentId;
			this.currentId = (id + 1) % this.numCount;
			const start = nums[id];
			const limits = start.getRemain4way();
			for(const area of Directions){
				// 斜め側の2方向が同時に使えないとき、反対側に確定する橋を探す。
				if(!limits[hbc.opposite[area]] && !limits[hbc.previous[area]]) continue;
				if(start.checkMin1(area) !== hbc.minBridge.required) continue;
				const draw = start.getExecMin1result(area);
				if(!draw.some(n => n > 0)) continue;

				const chain = this.findMinChain(nums,id,area);
				if(chain === undefined) continue;
				this.drawFrom4way(depth,id,draw);
				chain.reverse(); // 再帰から戻る順に集めた全数字を、起点から末端の順に記録する。
				this.resultLogArr[depth].push(new ResultLog(chain,[id],[draw],hbc.resultCode.rc1M00));
				return true;
			}
		}
		return false;
	}

	/** 両端から同じ側へ伸びる橋が、間の数字の相対する2方向を同時に塞ぐ。 */
	private checkWallPinch():boolean{
		if(this.hasUnknown) return false;
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		for(const left of nums){
			if(!left.getRemainSelf()) continue;
			// 各辺を一度ずつ調べ、壁の向きは両側を試す。
			for(const along of [Direction.right, Direction.down] as const){
				if(!left.getRemain4way()[along]) continue;
				const right = nums[left.getSurNumId()[along]];
				const back = hbc.opposite[along];
				if(!right.getRemain4way()[back]) continue;
				for(const side of [hbc.next[along],hbc.previous[along]]){
					// この辺を使わない場合、side 以外の2方向だけでは両端とも不足するか。
					const across = hbc.opposite[side];
					const a = left.getRemain4way(), b = right.getRemain4way();
					if(!a[side] || !b[side] || left.getRemainSelf() <= a[back] + a[across] ||
						right.getRemainSelf() <= b[along] + b[across]) continue;

					const first = new Set(this.crossingIds(left.getAddress(),side,along));
					if(!first.size) continue;
					for(const id of this.crossingIds(right.getAddress(),side,back)){
						if(!first.has(id)) continue;
						const reason = this.pinchConflict(nums[id],along,side);
						if(!reason) continue;
						const from = left.getId(), to = right.getId();
						const draw = hbc.logDraws.plus1[along];
						this.drawFrom4way(depth,from,draw[0]);
						for(const end of [left,right]){
							end.setIsLogicCheckedFalse();
							this.numsToCheckStack.push(end.getId());
						}
						this.resultLogArr[depth].push(new ResultLog([from,to,...reason],[from],draw,hbc.resultCode.rc1W00));
						return true;
					}
				}
			}
		}
		return false;
	}

	/** 残る2方向で必要本数を満たせるか。引き先が一つなら、孤立する場合も調べる。 */
	private pinchConflict(middle:Num, along:Direction, side:Direction):number[] | undefined{
		const limits = middle.getRemain4way();
		const need = middle.getRemainSelf();
		if(!need || !limits[along] || !limits[hbc.opposite[along]]) return;
		const across = hbc.opposite[side];
		if(limits[side] + limits[across] < need) return [middle.getId()];
		if(limits[side] && limits[across]) return;

		const depth = hbc.rootDepth;
		const dir = limits[side] ? side : across;
		const other = this.numDict[depth][middle.getSurNumId()[dir]];
		if(other.getRemainSelf() !== need) return;
		const a = this.islands.get(middle.getParentIslandId())!;
		const b = this.islands.get(other.getParentIslandId())!;
		if(a === b || a.getActiveNumList(depth).length !== 1 || b.getActiveNumList(depth).length !== 1) return;
		if(a.getNumList(depth).length + b.getNumList(depth).length === this.numCount) return;
		return [middle.getId(),other.getId()];
	}

	/** 橋の途中の各空白マスから、直交方向に見える数字を近い交点順に返す。 */
	private *crossingIds(from:Address, along:Direction, across:Direction):Generator<number>{
		const dx = hbc.dirX[along], dy = hbc.dirY[along];
		let x = from.x + dx, y = from.y + dy;
		while(this.boardAbst[y][x] === hbc.emptyCell){
			const id = this.boardEmpty[y][x].getSurNumId()[across];
			if(id !== hbc.noNumId) yield id;
			x += dx;
			y += dy;
		}
	}

	/** 起点の2本の候補とそれぞれ交差できる、斜め向かいの数字だけを調べる。
	 * 向かい側も最低1本必要なら、起点の2方向を同時には使えない。
	 * 未確定なら同じ斜め方向へ進み、成立した経路だけを履歴用に逆順で返す。
	 */
	private findMinChain(nums:Num[], id:number, area:Direction):number[] | undefined{
		const from = nums[id].getAddress();
		const next = hbc.next[area];
		const candidates = new Set(this.crossingIds(from,area,next));
		if(!candidates.size) return undefined;
		for(const other of this.crossingIds(from,next,area)){
			if(!candidates.has(other)) continue;
			switch(nums[other].checkMin1(hbc.opposite[area])){
				case hbc.minBridge.drawn:
				case hbc.minBridge.required:
					return [other,id];
				case hbc.minBridge.chain:{
					const chain = this.findMinChain(nums,other,area);
					if(chain === undefined) continue;
					chain.push(id);
					return chain;
				}
			}
		}
		return undefined;
	}

	private addAnswer(depth:number):void{
		let newAns:Num[] = new Array(this.numCount);
		this.numDict[depth].forEach((currentNum,i) => {
			newAns[i] = currentNum.clone(depth);
		});
		this.answerList.push(newAns);
	}

	public getResultLogArr():ResultLog[]{
		return this.resultLogArr[hbc.rootDepth];
	}
	
}



