
//盤面の数字配置や島の情報を保持する
import {cutEdges, CutMode, firstCutDistance} from "./CutEdges";
import {CandidateQueue, Level, RatingOptions} from "./Difficulty";
import {hintCost, islandCost, localCost, nestedCounts, ProofStep, reduceSteps, scoreProof, TrialProof} from "./ThinkingCost";
import {Empty} from "./Empty";
import {Island} from "./Island";
import {Num} from "./Num";
import {CommonFunctions} from "../common/CommonFunctions";
import {BranchLabel, BranchLog, BranchOutcome, ResultLog} from "./ResultLog";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import {Directions, N4way, NumResult} from "../common/Types";

type MinChainResult = [typeof hbc.minBridge.required | typeof hbc.minBridge.none, number[]];

export class HashiBoard {

	private height: number;
	private width: number;
	private boardAbst: number[][];	//数字配置
	private numIdMap: number[][];	//数字配置マスのid
	private boardEmpty: Empty[][];	//空白マス
	private numDict:Num[][];	//仮置き段階ごとに数字idと数字詳細を対応させる辞書
	private islands:Map<number,Island> = new Map<number,Island>();	//島と島に含まれる数字を対応させる辞書
	private numsToCheckStack: number[] = new Array();	//手筋チェック対象idのスタック
	private useCutEdges = true;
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
		const depth = hbc.rootDepth;
		const nums = board.numDict[depth];
		const logs = board.resultLogArr[depth];
		const queue = new CandidateQueue(nums,options);
		const limit = options.maxTrialDepth ?? 4;
		if(!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("仮定深度は0以上の整数です");
		const max = Math.min(options.maxLevel ?? Level.nestedTrial,
			limit === 0 ? Level.cutEdge : limit === 1 ? Level.trial : Level.nestedTrial);
		type Proof = ReturnType<HashiBoard["explainTrial"]>;
		let before:Num[] = [];
		let priorIslands:Map<number,Island>;
		const steps: { checked:readonly number[]; cutScore?:number; effort:ReturnType<typeof hintCost>|null; proof:Proof; proofIndex?:number; history?:BranchLog; level:Level; code:string; targets:readonly number[]; draws:readonly N4way[] }[] = [];
		const stages: { level:Level; remainingBridges:number; stepCount:number }[] = [];
		const counts:Record<string,number> = {};
		const remaining = () => nums.reduce((sum,n) => sum + n.getRemainSelf(), 0) / 2;
		const record = (level:Level) => {
			// 一回の仮定から複数の 1T41 が出ても、再現・縮約・採点は一度だけ。
			const first = steps.length;
			const proof = level >= Level.trial
				? board.explainTrial(url,logs.slice(first),before,priorIslands) : null;
			for(let i = first; i < logs.length; i++){
				const log = logs[i];
				const code = log.getResultCode();
				// 通常の探索スタックには、橋を受け取った数字や島の全変更が入るとは限らない。
				if(level === Level.capacity || level === Level.local){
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
				const effort = level === Level.basicCutEdge || level === Level.cutEdge ? null : level === Level.island
					? islandCost(before,code === hbc.resultCode.rc1I12
						? board.islands.get(before[checked[0]].getParentIslandId())!.getNumList(depth)
						: checked)
					: level <= Level.local ? localCost(before,id,log.getResult4wayList()[0],code)
					: hintCost(before,[...checked,...log.getTargetNumIdList()]);
				const shared = {
					...(code === hbc.resultCode.rc1T41 ? {proofIndex:first} : {}),
					...(level >= Level.trial && i === first ? {history:log.getBranches()[0]} : {}),
				};
				const step = { checked,effort,proof,...shared,level, code, targets:log.getTargetNumIdList(), draws:log.getResult4wayList() };
				if(options.cutPreview === "C" && (level === Level.basicCutEdge || level === Level.cutEdge)){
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
			if((stage === Level.basicCutEdge || stage === Level.cutEdge) && options.cutEdges === false) continue;
			while(!board.isFinished(result)){
				// 上位の手筋による変化の後も、毎回いちばん易しい手から探し直す。
				board.numsToCheckStack.length = 0;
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
				}else if(stage >= Level.cutEdge && options.cutEdges !== false && board.checkCutEdge("extended")){
					record(Level.cutEdge);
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
			numeric ? last!.getResultCode().split("-")[0] : branch.terminal ?? this.checkResult(trialDepth);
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
			witnesses = [[...this.islands.get(parent)!.getNumList(trialDepth)]];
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
					nums[origin].setRemain1way(dir,0);
					nums[other].setRemain1way(hbc.opposite[dir],0);
				}
			}
			const proof:ProofStep[] = [];
			for(const index of indices){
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
						nums[id].setRemain1way(side,0);
						nums[other].setRemain1way(hbc.opposite[side],0);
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
					const [[actual,reason]] = nums[id].previewLogics();
					if(reason !== code || actual.some((n,i) => n !== draw[i])) return null;
					proof.push({index,code,targets,draw,...localCost(nums,id,draw,code)});
					copy.drawFrom4way(d,id,draw);
				}
			}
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
			}else if(nums[target].previewLogics()[0][1] !== terminal) return null;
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

	public solve(maxdepth:number, options:{cutEdges?:boolean} = {}):string{
		this.useCutEdges = options.cutEdges !== false;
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
	
	private logicSolve(depth:number,useCountFlg:boolean):string{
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
					logicResult = fromNum.checkLogics(true);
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
							logicResult[0][0].forEach((hon:number,dir:number) => this.drawLine(depth,fromNum,logicResult[1],hon,dir));
							//残り本数が0の場合は島に伝える
							if(logicResult[1] == 0){
								(this.islands.get(fromNum.getParentIslandId()) as Island).inactivateNum(depth,numId);
							}
							break;
					}
					numId = this.numsToCheckStack.pop();
				}
				//島手筋が全てチェックし終わるまでループ
				islandCheckResult = (depth === hbc.rootDepth && this.useCutEdges && this.checkCutEdge("basic"))
					|| this.checkEndIslands(depth);
				numId = this.numsToCheckStack.pop();
			}while(islandCheckResult)
			if(depth === hbc.rootDepth){
				const chain = useCountFlg && this.checkMinHonsu(depth);
				if(this.useCutEdges && (!chain || !this.numsToCheckStack.length)) this.checkCutEdge("extended");
			}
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
		if(resultCheck1[0][1].charAt(0) == hbc.resultKind.draw || resultCheck2[0][1].charAt(0) == hbc.resultKind.draw){
			let solveResultCode:string;
			//仮定初期化
			this.initDepth(depth);

			let tryTarget:Num = this.getDepthNum(depth,tryTargetId);
			let tryTarget2:Num = this.getDepthNum(depth,tryTargetId2);
			
			//引き本数0の仮定
			// console.log("try-remain0 starts id= " + tryTargetId + " dir= " + dir);
			if(tryTarget.setRemain1way(dir,0)){
				this.numsToCheckStack.push(tryTargetId);
			}
			if(tryTarget2.setRemain1way(hbc.opposite[dir],0)){
				this.numsToCheckStack.push(tryTargetId2);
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
				let nextTarget = this.getDepthNum(depth - 1,tryTargetId);
				let nextTarget2 = this.getDepthNum(depth - 1,tryTargetId2);
				this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[tryTargetId,tryTargetId2],hbc.logDraws.blocked[dir],hbc.resultCode.rc1T29,[this.contradictionBranch(depth,BranchLabel.draw,solveResultCode)]));
				// console.log("try draw succeeded id= " + tryTargetId + "id2 = " + tryTargetId2);
				nextTarget.setRemain1way(dir,0);
				nextTarget2.setRemain1way(hbc.opposite[dir],0);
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
		if(targetRemain > hbc.maxBridges || targetRemain == 0 || (this.islands.get(targetNum0.getParentIslandId()) as Island).getActiveNumList(depth-1).length == 1){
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
					this.getDepthNum(depth,tryTargetId).setRemain1way(dir,0);
					this.getDepthNum(depth,set0Id).setRemain1way(hbc.opposite[dir],0);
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
					this.resultLogArr[depth - 1].push(new ResultLog([tryTargetId],[tryTargetId],hbc.logDraws.plus1[handsRemainDir],hbc.resultCode.rc1T49,changesOnly ? [ResultLog.branch(BranchLabel.remain0,this.resultLogArr[depth],BranchOutcome.contradiction)] : undefined));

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
						let changed = !changesOnly;
						let targetIsland:Island = this.islands.get(tryTarget.getParentIslandId()) as Island
						//島で残っている数字が調査対象のみの場合(引ききりで行き止まりとなる場合)
						if((targetIsland.getActiveNumList(depth).length - Number(tryTarget.getRemainSelf() > 0)) == 0){
							const branches = changesOnly
								? [ResultLog.branch(BranchLabel.remain0,this.resultLogArr[depth],BranchOutcome.continued)]
								: undefined;
							targetNum0.getSurNumId().forEach((id:number,dir:number) =>{
								//条件2の対偶:線を引ききる可能性のある方向(条件2自体はset0の対象外を外すためにremain>0を加えている)
								if(hands4way[dir] == 0 && remain4way[dir] == targetRemain){
									// console.log("setRem0 Id=" + id + " dir= " + hbc.opposite[dir]);
									const updated = this.numDict[depth - 1][id].setIsEndDirTrue(hbc.opposite[dir],targetRemain);
									if(changesOnly && !updated) return;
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
								if(surNumId > hbc.noNumId && remainSelf <= hbc.maxBridges){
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

	private checkMinHonsu(depth:number):boolean{
		let target:Num;
		let remain1:number
		let remain2:number
		for(let i:number  = 0; i < this.numCount; i ++){
			for(const area of Directions){
				remain1 = this.numDict[depth][this.currentId].getRemain4way()[hbc.opposite[area]];
				remain2 = this.numDict[depth][this.currentId].getRemain4way()[hbc.previous[area]];
				if(remain1 > 0 || remain2 >0){
					if(this.numDict[depth][this.currentId].checkMin1(area) === hbc.minBridge.required){
						const checkMinResult = this.checkMinHonsuSub(depth,this.currentId,area);
						if(checkMinResult[0] === hbc.minBridge.required){
							target = this.getDepthNum(depth,this.currentId);
							const result4way = target.getExecMin1result(area);
							if(!result4way.some(n => n > 0)) continue;
							this.drawFrom4way(depth,this.currentId,result4way);
							checkMinResult[1].push(this.currentId)
							this.resultLogArr[depth].push(new ResultLog(checkMinResult[1],[this.currentId],[result4way],hbc.resultCode.rc1M00));
							//残りの数字のチェックは必要な時に再度実行でよいので手筋チェック成功時点で一旦打ち切り
							this.currentId = (this.currentId +1) % this.numCount;
							return true;
						}
					}
				}
			}
			this.currentId = (this.currentId +1) % this.numCount;
		}
		return false;
	}
	/**
	 * 
	 * @param depth 
	 * @param id 
	 * @param area 
	 * @returns [結果コード,チェック対象リスト]
	 */
	private checkMinHonsuSub(depth:number,id:number,area:number):MinChainResult{
		let xinc = hbc.dirX[area];
		let yinc = hbc.dirY[area];
		let x = xinc;
		let y = yinc;
		let targetDict:number[] =[];
		let fromAddress = this.numDict[depth][id].getAddress();
		//呼び出し元で両方向引けることを確かめてundefinedは発生しないようにしておく(checkMin1が1または2なら可)
		while(this.boardAbst[fromAddress.y + y][fromAddress.x + x] === hbc.emptyCell){
			let idToAdd:number = this.boardEmpty[fromAddress.y + y][fromAddress.x + x].getSurNumId()[hbc.next[area]];
			if(idToAdd > hbc.noNumId){
				targetDict.push(idToAdd);
			}
			x += xinc;
			y += yinc;
		}
		
		const nextArea = hbc.next[area];
		xinc = hbc.dirX[nextArea];
		yinc = hbc.dirY[nextArea];
		x = xinc;
		y = yinc;
		
		while(this.boardAbst[fromAddress.y + y][fromAddress.x + x] === hbc.emptyCell){
			let nextId = this.boardEmpty[fromAddress.y + y][fromAddress.x + x].getSurNumId()[area];
			if(targetDict.includes(nextId)){
				switch(this.numDict[depth][nextId].checkMin1(hbc.opposite[area])){
					case hbc.minBridge.drawn:
					case hbc.minBridge.required:
						return [hbc.minBridge.required,[]];
					case hbc.minBridge.chain:
						const subResult = this.checkMinHonsuSub(depth,nextId,area);
						if(subResult[0] === hbc.minBridge.required){
							subResult[1].push(id);
							return subResult;
						}
						break;
				}
			};
			x += xinc;
			y += yinc;
		}

		return [hbc.minBridge.none,[]];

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



