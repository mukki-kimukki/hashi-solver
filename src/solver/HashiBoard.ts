import { hasLoop, loopLimits, loopReason } from "./NoLoop";
import { orderTrials, type TrialEdge } from "./TrialOrder";
import { diagonalLog, readPartialExits, type MinimumChain, type MinimumStep } from "./ChainReasons";
import { SolveHistory, edgeLog, type EdgeChange, type StepDetails } from "./SolveHistory";
import { technique, balanceCodes } from "./TechniqueRegistry";
import { enabledStages, followEnabled } from "./TechniqueStages";

//盤面の数字配置や島の情報を保持する
import {explainTrial, type TrialEvidence, type ReplayFactory} from "./TrialReplay";
import {solveWhite, whiteTrial} from "./WhiteHints";
import {diagonalAB} from "./DiagonalAB";
import {abBalance, abAdjacency} from "./AB";
import {boardBalance, islandBalance, edge, Move, type ExitConflict} from "./ColorBalance";
import type {Reason} from "./Reason";
import {loopCapacity, routeCapacity, routeDirections, type RouteFollow} from "./RouteCapacity";
import {threeEdgeCut} from "./ThreeEdgeCut";
import {treePlan, crossingTree} from "./SpanningTree";
import {parityPath, partialOddPath} from "./ParityChain";
import {singleGate, exitPairs, externalCapacity, islandBudgets, deadEndPairs, firstCut, cutEnds, isFalseIsolation, oneEdgeCut, twoEdgeCut, CutMode} from "./CutEdges";
import {BalanceOptions, byCapacity, type Candidate, CandidateQueue, Level, RatingOptions, SearchLoad} from "./Difficulty";
import { compareScores } from "./PuzzleRating";
import { measureEffort, type AnalysisStep, type ABInfo } from "./StepEffort";
import type { TrialProof } from "./ThinkingCost";
import {Empty} from "./Empty";
import {Island} from "./Island";
import {Num} from "./Num";
import {EndEvidence} from "./EndEvidence";
import {numberLog} from "./NumberReasons";
import {CommonFunctions} from "../common/CommonFunctions";
import {BranchLabel, BranchLog, BranchOutcome, type ResultLog} from "./ResultLog";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import {Address, DefResult, Direction, Directions, N4way, NumResult} from "../common/Types";

const defaultStages = enabledStages({});
type Recheck = "none" | "queue" | "invalidate" | "unique";
type OuterLevel = Exclude<Level, typeof Level.capacity | typeof Level.basicCutEdge | typeof Level.local |
	typeof Level.island | typeof Level.chain | typeof Level.trial | typeof Level.nestedTrial>;

// 斜め連鎖の後から仮定の直前まで。順序は難易度の段階と共有する。
const outerLevels = Object.values(Level).filter((level): level is OuterLevel =>
	level > Level.chain && level < Level.trial);

interface OuterTechnique {
	apply: (board: HashiBoard) => boolean | ABInfo | undefined;
	// 白丸専用の本数判定を挟む位置。省略した手筋は数字盤面のみ。
	white?: "before" | "after" | "last";
	needsOpenIsland?: boolean;
}

export class HashiBoard {

	private height: number;
	private width: number;
	private boardAbst: number[][];	//数字配置
	private numIdMap: number[][];	//数字配置マスのid
	private boardEmpty: Empty[][];	//空白マス
	private numDict:Num[][];	//仮置き段階ごとに数字idと数字詳細を対応させる辞書
	private islands:Map<number,Island> = new Map<number,Island>();	//島と島に含まれる数字を対応させる辞書
	private hasSolvedBefore = false;
	private gateOrder = 0;	//入口の使い切り(1G02)の通知の順番
	private numsToCheckStack: number[] = new Array();	//手筋チェック対象idのスタック
	private normalStages: ReadonlySet<Level> = defaultStages;
	private balanceOptions:BalanceOptions = {};
	private readonly previousTrial: (TrialEdge | undefined)[] = [];
	private currentId:number = 0;	//スタート地点を分散させるため、最後のチェック箇所を記録する。
	private numCount:number;	//数字の数
	private readonly history = new SolveHistory();
	private pendingRoutes: RouteFollow[] = [];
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
			this.boardEmpty = new Array(this.height);
			this.numDict = new Array(1);
			this.numDict[hbc.rootDepth] = new Array(this.numCount);
			for(let y:number = 0; y < this.height; y++){
				this.boardEmpty[y] = new Array(this.width);
				for(let x = 0; x < this.width; x++){
					if(this.boardAbst[y][x] === hbc.emptyCell){
						this.boardEmpty[y][x] = new Empty(y,x,this.numIdMap);
					}
				}
			}
			this.initializeNumbers();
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

	private initializeNumbers():void{
		const d = hbc.rootDepth;
		for(const [y,row] of this.numIdMap.entries()){
			for(const [x,id] of row.entries()){
				if(id === hbc.noNumId) continue;
				this.numDict[d][id] = new Num(d,y,x,this.boardAbst,this.numIdMap,id);
				this.islands.set(id,new Island(id));
				this.numsToCheckStack.push(id);
			}
		}
	}

	// 空きマスの見通しは不変。描画側が保持する本盤面と履歴の配列は作り直さない。
	private resetForSolve():void{
		this.numDict.length = hbc.rootDepth + 1;
		this.history.reset();
		this.pendingRoutes = [];
		this.previousTrial.length = 0;
		this.answerList.length = 0;
		this.numsToCheckStack.length = 0;
		this.islands.clear();
		this.oddChains.length = 0;
		this.currentId = 0;
		this.gateOrder = 0;
		this.endEvidence = undefined;
		this.initializeNumbers();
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
		const logs = board.history.main;
		const queue = new CandidateQueue(nums,options);
		const limit = options.maxTrialDepth ?? 4;
		if(!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("仮定深度は0以上の整数です");
		const max = Math.min(options.maxLevel ?? Level.nestedTrial,
			limit === 0 ? Level.threeEdgeCut : limit === 1 ? Level.trial : Level.nestedTrial);
		const replay = HashiBoard.replayFactory(url,options);
		let before:Num[] = [];
		let priorIslands:Map<number,Island>;
		const evidence = board.endEvidence = new EndEvidence();
		const steps: AnalysisStep[] = [];
		const stages: { level:Level; remainingBridges:number; stepCount:number }[] = [];
		const counts:Record<string,number> = {};
		const white = nums.some(n => n.isWhite());
		const searchLoad = new SearchLoad(options,white);
		const remaining = () => nums.reduce((sum,n) => sum + n.getRemainSelf(), 0) / 2;
		const record = (level:Level, ab?:ABInfo, whiteProof?:TrialProof) => {
			// 一回の仮定から複数の 1T41 が出ても、再現・縮約・採点は一度だけ。
			const first = steps.length;
			const trial = !white && level >= Level.trial ? board.trialEvidence(logs.slice(first)) : undefined;
			const proof = trial ? explainTrial(replay,trial,before,priorIslands) : whiteProof ?? null;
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
				const chain = technique(code)?.chain;
				const active = chain && board.chainEnds(before,chain);
				const endDependencies = evidence.record(before,nums,log,code === hbc.resultCode.rc1T41 ? first : i,
					active,white && options.allowZeroWhite);
				const {effort,...extra} = measureEffort(log,level,endDependencies.length > 0,{
					before,islands:board.islands,chainEnds:active,allowZero:white && options.allowZeroWhite,cutPreview:options.cutPreview,
				});
				const shared = {
					...(code === hbc.resultCode.rc1T41 ? {proofIndex:first} : {}),
					...(level >= Level.trial && i === first ? {history:log.getBranches()[0]} : {}),
				};
				if(code === hbc.resultCode.rc1T41 && i === first && proof && trial){
					// singleExit は末尾に毎回生成するため、元の手順インデックスには含めない。
					const fixed = {...proof,steps:proof.steps.filter(s => s.code !== "singleExit")};
					endDependencies.push(...evidence.proofSources(before,copy =>
						!!explainTrial(replay,trial,copy,priorIslands,fixed)));
				}
				const search = searchLoad.record(before,level,id,log.getResult4wayList()[0],code);
				steps.push({
					search,checked,effort,proof,endDependencies,reasons:log.reasons,...shared,...(ab && {ab}),
					level,code,targets:log.getTargetNumIdList(),draws:log.getResult4wayList(),...extra,
				});
			}
		};
		let result:string = white ? board.solveWhiteBoard(max < Level.trial ? 0 : max === Level.trial ? 1 : limit,
			options, (level,snapshot,proof,ab) => {
				before = snapshot;
				record(level,ab,proof);
				// 白丸の未確定本数は合計できない。未確定の辺ごとの追加可能本数を上界にする。
				const remainingBridges = nums.reduce((total,n) => total + [Direction.right,Direction.down].reduce((sum:number,k) => {
					const other = nums[n.getSurNumId()[k]];
					return !other ? sum : sum + Math.min(n.getRemainSelf(),other.getRemainSelf(),
						n.getRemain4way()[k],other.getRemain4way()[hbc.opposite[k]]);
				},0),0);
				const last = stages.at(-1);
				if(last && last.level >= level) Object.assign(last,{remainingBridges,stepCount:steps.length});
				else stages.push({level,remainingBridges,stepCount:steps.length});
			}) : board.checkResult(depth);
		const enabled = enabledStages(options);
		for(const stage of white ? [] : Object.values(Level)){
			if(stage > max || board.isFinished(result)) break;
			// 壁際を無効にしても従来どおり段階の記録は残す。
			if(stage !== Level.wall && !enabled.has(stage)) continue;
			while(!board.isFinished(result)){
				// 上位の手筋による変化の後も、毎回いちばん易しい手から探し直す。
				board.numsToCheckStack.length = 0;
				board.limitDeadEndPairs(depth);
				queue.invalidate(board.numsToCheckStack);
				before = nums.map(n => n.clone(depth));
				if(stage >= Level.trial) priorIslands = new Map([...board.islands].map(([id,i]) => [id,i.cloneRoot()]));
				const basic = enabled.has(Level.basicCutEdge) && stage >= Level.basicCutEdge;
				let { next, error } = queue.take(basic ? Level.capacity : stage);
				const drewBasic = basic && !next && !error && board.checkCutEdge("basic");
				if(basic && !drewBasic && !next && !error && stage >= Level.local){
					({ next, error } = queue.take(stage));
				}
				if(error){
					result = error;
					break;
				}
				let applied: ReturnType<HashiBoard["runOuterTechniques"]>;
				if(drewBasic){
					record(Level.basicCutEdge);
				}else if(next){
					if(!next.draw.some(n => n > 0)) throw new Error("Empty deduction: " + next.code);
					board.applyCandidate(next);
					record(next.level);
				}else if(stage >= Level.island && (board.blockLoop(depth) || board.checkEndIslands(depth))){
					record(Level.island);
				}else if(stage >= Level.chain && board.checkMinHonsu(depth)){
					record(Level.chain);
				}else if((applied = board.runOuterTechniques(enabled,stage))){
					record(applied.level,applied.ab);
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
		const comparison = compareScores(steps,solved);
		return { hintCount:nums.length, ...(white && {white}), comparison, result, solved, solvedAt:solved ? stages.at(-1)?.level ?? null : null,
			stages, steps, counts };
	}


	// 1手進むたびに浅い仮定を優先する。深い仮定は浅い上限で進めない場合だけ試す。
	private tryNestedTrials(limit:number):boolean{
		for(let depth = hbc.firstTrialDepth + 1; depth <= limit; depth++){
			if(this.trialSolve(hbc.firstTrialDepth,depth)) return true;
		}
		return false;
	}

	// 仮定を次の分岐で上書きする前に、履歴だけでは復元できない終端情報を保存。
	private trialEvidence(conclusions: ResultLog[]): TrialEvidence {
		const depth = hbc.firstTrialDepth;
		const first = conclusions[0], branch = first.getBranches()[0];
		if(first.getResultCode() === hbc.resultCode.rc1T41 && branch?.assumption){
			const origin = branch.assumption.getCheckedNumIdList()[0];
			const parent = this.numDict[depth][origin].getParentIslandId();
			return {conclusions, exitIsland:[...this.islands.get(parent)!.getNumList(depth)]};
		}
		// 1T49 の分岐では島の破綻は末尾の数字ログに現れない。
		if(branch && !branch.terminal && !branch.logs.at(-1)?.getResultCode().startsWith(hbc.resultKind.contradiction)){
			return {conclusions, terminal:this.checkResult(depth), closed:this.closedIslands(depth)};
		}
		return {conclusions};
	}

	// 再現用に許可するのは複製盤面への更新だけ。探索・履歴の追加は行わない。
	private static replayFactory(url:string, options:BalanceOptions): ReplayFactory {
		return (before,islands) => {
			const copy = new HashiBoard(url), depth = hbc.rootDepth;
			copy.balanceOptions = options;
			const nums = copy.numDict[depth] = before.map(n => n.clone(depth));
			for(const [id,island] of islands) copy.islands.set(id,island.cloneRoot());
			return {
				nums, islands:copy.islands,
				drawOne:(id,dir) => copy.drawFrom(depth,id,1,dir),
				drawAll:(id,draw) => copy.drawFrom4way(depth,id,draw),
				checkPairs:() => copy.limitDeadEndPairs(depth),
				updateIslandPair:(a,b,side) => copy.updateIslandPair(a,b,side),
			};
		};
	}

	public solve(maxdepth:number, options:BalanceOptions & {cutEdges?:boolean; parityChains?:boolean} = {}):string{
		if(!Number.isSafeInteger(maxdepth) || maxdepth < 0) throw new RangeError("仮定深度は0以上の整数です");
		if(this.hasSolvedBefore) this.resetForSolve();
		this.hasSolvedBefore = true;
		if(this.numDict[hbc.rootDepth].some(n => n.isWhite())) return this.solveWhiteBoard(maxdepth,options);
		// 通常求解では壁際を常に使う。wallPinch は難易度判定専用。
		this.normalStages = enabledStages({...options,wallPinch:true});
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
		return this.history.finish(result,usedDepth);

	}
	
	// 本線の辺変更だけを適用する。仮定中の単方向描画は別途4方向への通知が必要。
	private applyEdges(changes: readonly EdgeChange[], recheck: Recheck): void {
		const depth = hbc.rootDepth, nums = this.numDict[depth];
		const unique = recheck === "unique" ? new Set<number>() : undefined;
		for(const {from,to,dir,draw,limit} of changes){
			if(draw) this.drawFrom4way(depth,from,draw);
			if(limit !== undefined){
				nums[from].setRemain1way(dir,limit);
				nums[to].setRemain1way(hbc.opposite[dir],limit);
			}
			// 交差全域木は辺ごと、本数上限の一括変更は全辺の反映後に重複を除いて積む。
			if(unique) unique.add(from).add(to);
			else if(recheck !== "none"){
				if(recheck === "invalidate"){
					nums[from].setIsLogicCheckedFalse();
					nums[to].setIsLogicCheckedFalse();
				}
				this.numsToCheckStack.push(from,to);
			}
		}
		if(unique) this.numsToCheckStack.push(...unique);
	}

	private commitEdges(changes: readonly EdgeChange[], details: StepDetails, recheck: Recheck): boolean {
		this.applyEdges(changes,recheck);
		this.history.append(hbc.rootDepth,edgeLog(changes,details));
		return true;
	}

	// 判定時の残り本数から根拠を作り、描画に成功してから履歴に積む。
	private applyCandidate({id,draw,code}: Candidate): void {
		const depth = hbc.rootDepth;
		const log = numberLog(this.numDict[depth][id],draw,code);
		this.commitDraw(depth,id,draw,log);
	}

	private commitDraw(depth:number,id:number,draw:N4way,log:ResultLog): void {
		this.drawFrom4way(depth,id,draw);
		this.history.append(depth,log);
	}

	private static readonly outerTechniques: Record<OuterLevel, OuterTechnique> = {
		[Level.routeFollow]: { apply: b => b.followRoute(), white: "before", needsOpenIsland: true },
		[Level.wall]: { apply: b => b.checkWallPinch() },
		[Level.cutEdge]: { apply: b => b.checkCutEdge("extended"), white: "before" },
		[Level.cutEnd]: { apply: b => b.checkCutEnd(), white: "before", needsOpenIsland: true },
		[Level.parity]: { apply: b => b.checkParityChain(), white: "before", needsOpenIsland: true },
		[Level.exitPair]: { apply: b => b.checkExitPair(), white: "before" },
		[Level.singleGate]: { apply: b => b.checkSingleGate(), white: "before" },
		[Level.abChain]: { apply: b => b.checkABChain(), white: "last" },
		[Level.twoEdgeCut]: { apply: b => b.checkTwoEdgeCut() },
		[Level.oneEdgeCut]: { apply: b => b.checkOneEdgeCut() },
		[Level.routeCapacity]: { apply: b => b.checkRouteCapacity(), white: "after" },
		[Level.boardBalance]: { apply: b => b.checkBalance(Level.boardBalance) },
		[Level.islandBalance]: { apply: b => b.checkBalance(Level.islandBalance) },
		[Level.ab]: { apply: b => b.checkAB(b.balanceOptions), white: "last" },
		[Level.loopCapacity]: { apply: b => b.checkLoopCapacity() },
		[Level.spanningTree]: { apply: b => b.checkSpanningTree() },
		[Level.crossingTree]: { apply: b => b.checkCrossingTree(), white: "after" },
		[Level.threeEdgeCut]: { apply: b => b.checkThreeEdgeCut() },
	};

	// 小数の段階値から実行関数を引くのは初回だけ。白丸では対象外の手筋を最初から省く。
	private static readonly outerOrder = outerLevels.map(level => ({level, ...HashiBoard.outerTechniques[level]}));
	private static readonly whiteBefore = HashiBoard.outerOrder.filter(rule => rule.white === "before");
	private static readonly whiteAfter = HashiBoard.outerOrder.filter(rule => rule.white === "after");
	// 白丸では従来の交差全域木までで止まったときだけABを使う。
	private static readonly whiteLast = HashiBoard.outerOrder.filter(rule => rule.white === "last");

	// 1手成立したら呼び出し元へ戻す。数字・島の再検査と仮定への移行は各ループが制御する。
	private runOuterTechniques(enabled: ReadonlySet<Level>, max: Level,
		order = HashiBoard.outerOrder, capacityOnly = false) {
		for(const rule of order){
			const level = rule.level;
			if(level > max) break;
			if((capacityOnly && rule.needsOpenIsland) || !enabled.has(level)) continue;
			const result = rule.apply(this);
			if(result) return {level, ab: result === true ? undefined : result};
		}
	}

	private solveWhiteBoard(depth:number,options:RatingOptions,
		record?:(level:Level,before:Num[],proof?:TrialProof,ab?:ABInfo)=>void):string{
		this.balanceOptions = options;
		const allowZero = options.allowZeroWhite === true;
		const maxLevel = options.maxLevel ?? Level.nestedTrial;
		const enabled = enabledStages(options);
		const cuts = enabled.has(Level.basicCutEdge) && maxLevel >= Level.basicCutEdge;
		const d = hbc.rootDepth, nums = this.numDict[d];
		const rc = hbc.resultCode;
		let usedDepth = 0;
		const finish = (result:string) => this.history.finish(result,usedDepth);
		const snapshot = () => record ? nums.map(n => n.clone(d)) : [];
		// 数字手筋で矛盾盤面を進める前に、初期の本数制約と交差を確認する。
		if(solveWhite(nums,0,allowZero,{connectivity:cuts,noLoop:options.noLoop}).result === rc.rc9H0) return finish(rc.rc9H0);
		while(true){
			this.numsToCheckStack.length = 0;
			if(this.loopConflict(d)) return finish(rc.rc9V0);
			if(!allowZero) this.limitDeadEndPairs(d);
			const before = snapshot();
			// 任意の白丸を含む場合は、孤立を理由に数字の引き方を絞らない。
			const capacityOnly = allowZero || nums.every(n => n.getParentIslandId() === nums[0].getParentIslandId());
			const queue = new CandidateQueue(nums,options);
			const {next} = queue.take(capacityOnly || maxLevel < Level.local ? Level.capacity : Level.local);
			if(next && (!capacityOnly || byCapacity(nums[next.id],next.draw))){
				this.applyCandidate(next);
				record?.(next.level,before);
				continue;
			}
			if(maxLevel >= Level.island && this.blockLoop(d)){
				record?.(Level.island,before);
				continue;
			}
			if(!capacityOnly && maxLevel >= Level.island){
				// 閉じた白丸を出口から外すだけで、隣へ行き止まり本数は通知しない。
				for(const n of nums){
					if(!n.isWhite() || externalCapacity(nums,n)) continue;
					const island = this.islands.get(n.getParentIslandId())!;
					if(island.getActiveNumList(d).includes(n.getId())) island.inactivateNum(d,n.getId());
				}
				if(this.checkEndIslands(d)){
					record?.(Level.island,before);
					continue;
				}
			}
			if(cuts && this.checkCutEdge("basic")){
				record?.(Level.basicCutEdge,before);
				continue;
			}
			if(!capacityOnly && maxLevel >= Level.chain && this.checkMinHonsu(d)){
				record?.(Level.chain,before);
				continue;
			}
			const early = this.runOuterTechniques(enabled,maxLevel,HashiBoard.whiteBefore,capacityOnly);
			if(early){
				record?.(early.level,before);
				continue;
			}
			let state = solveWhite(nums,0,allowZero,{connectivity:cuts,noLoop:options.noLoop});
			if(!state.changes.length && state.result === rc.rc091 && !allowZero){
				const late = this.runOuterTechniques(enabled,maxLevel,HashiBoard.whiteAfter)
					?? (options.whiteAB !== false && this.runOuterTechniques(enabled,maxLevel,HashiBoard.whiteLast));
				if(late){
					record?.(late.level,before,undefined,late.ab);
					continue;
				}
			}
			if(!state.changes.length && state.result === rc.rc091 && depth){
				const trial = whiteTrial(nums,allowZero,state,!!record,cuts,this.previousTrial[d],options.trialPriority);
				if(trial){
					const {a,b,dir,draw,conclusion,proof} = trial;
					this.previousTrial[d] = !draw && !nums[a].getHands4way()[dir] ? {a,b,dir} : undefined;
					const change = draw ? {from:a,to:b,dir,limit:0} : {from:a,to:b,dir,draw:hbc.default4way.plus1[dir]};
					this.applyEdges([change],"none");
					this.history.append(d,conclusion);
					usedDepth = 1;
					record?.(Level.trial,before,proof);
					continue;
				}
				state = solveWhite(nums,depth,allowZero,{connectivity:cuts,noLoop:options.noLoop});
				usedDepth = Math.max(usedDepth,state.usedDepth);
			}
			for(const {edge:{a,b,dir},add,max,code,checked,reasons} of state.changes){
				const prior = snapshot();
				const draw = add ? hbc.byDirection(k => k === dir ? add : 0) : undefined;
				const limit = max - nums[a].getHands4way()[dir] - add;
				this.commitEdges([{from:a,to:b,dir,draw,limit}], {
					checked, reasons, code: !add && max && code === rc.rc1H00 ? rc.rc1H05 : code,
					mark: max ? "none" : undefined,
				},"none");
				record?.(code === rc.rc1V01 ? Level.island : code === rc.rc1H03 ? (state.usedDepth > 1 ? Level.nestedTrial : Level.trial)
					: code === rc.rc1H02 ? Level.basicCutEdge : Level.capacity,prior);
			}
			if(state.result !== rc.rc091 || !state.changes.length || state.usedDepth) return finish(state.result);
		}
	}

	private endEvidence?:EndEvidence;
	// 行き止まりの通知から決まる上限は独立した手として加点しない。
	private limitDeadEndPairs(depth:number):void{
		if(this.balanceOptions.deadEndPairs === false) return;
		this.history.markPairCheck(depth);
		for(const {from,to,dir,limit} of deadEndPairs(this.numDict[depth],this.balanceOptions.singleEndPairs)){
			if(depth === hbc.rootDepth) this.endEvidence?.pair(this.numDict[depth],from,to,dir,limit+1);
			this.getDepthNum(depth,from).setRemain1way(dir,limit);
			this.getDepthNum(depth,to).setRemain1way(hbc.opposite[dir],limit);
			this.numsToCheckStack.push(from,to);
		}
	}

	// 本線では1辺ずつ再検査する。仮定内は次の数字を処理する前に全辺を制限する。
	private blockLoop(depth:number):boolean{
		if(!this.balanceOptions.noLoop) return false;
		const nums = this.numDict[depth];
		let changed = false;
		for(const change of loopLimits(nums)){
			const {from,to,dir} = change;
			const details = {checked:[from,to],code:hbc.resultCode.rc1V01,reasons:[loopReason(nums,from,to)]};
			if(depth === hbc.rootDepth) return this.commitEdges([change],details,"unique");
			this.getDepthNum(depth,from).setRemain1way(dir,0);
			this.getDepthNum(depth,to).setRemain1way(hbc.opposite[dir],0);
			this.numsToCheckStack.push(from,to);
			this.history.append(depth,edgeLog([change],details));
			changed = true;
		}
		return changed;
	}

	private loopConflict(depth:number):boolean{
		if(!this.balanceOptions.noLoop) return false;
		if(hasLoop(this.numDict[depth])){
			this.history.contradiction(depth,hbc.resultCode.rc9V0,[]);
			return true;
		}
		if(depth !== hbc.rootDepth) this.blockLoop(depth);
		return false;
	}

	private logicSolve(depth:number,useCountFlg:boolean):string{
		if(this.loopConflict(depth)) return hbc.resultCode.rc9V0;
		this.limitDeadEndPairs(depth);
		//手筋領域
		let numId:number|undefined = this.numsToCheckStack.pop();
		let fromNum:Num;
		let logicResult:NumResult;
		let islandCheckResult:boolean;
		// 自分の本数更新前に根拠を確保し、相手側と島への反映後に記録する。
		let pending: ResultLog | undefined;
		const prepareNumber = (n:Num,[draw,code]:DefResult) => {
			pending = numberLog(n,draw,code);
		};
		do{
			//本数確定系ループ
			do{
				//島手筋ループ
				while(typeof numId === 'number'){
					//数字手筋ループ
					fromNum = this.getDepthNum(depth,numId);
					logicResult = fromNum.checkLogics(true,prepareNumber);
					// 全ての島を一度につなげる数字は孤立しないので、矛盾としない。
					switch(isFalseIsolation(this.numDict[depth],numId,logicResult[0][1]) ? hbc.resultKind.unchanged : logicResult[0][1].charAt(0)){
						case hbc.resultKind.contradiction:	//破綻またはエラー
							// console.log("depth=" + depth + " " + fromNum.getAddress() + " " + logicResult[0]);
							this.history.contradiction(depth,logicResult[0][1],[numId],logicResult[0][0]);

							return logicResult[0][1]
						case hbc.resultKind.unchanged:	//変化なし
							break;
						default:	//手筋実行あり(確定)
							// console.log("depth=" + depth + " " + fromNum.getAddress() + " " + logicResult[0]);
							this.drawTo4way(depth,fromNum,logicResult[0][0],logicResult[1]);
							if(logicResult[1] === 0){
								this.islands.get(fromNum.getParentIslandId())!.inactivateNum(depth,numId);
							}
							if(pending){
								this.history.append(depth,pending);
								pending = undefined;
							}
							if(this.loopConflict(depth)) return hbc.resultCode.rc9V0;
							break;
					}
					numId = this.numsToCheckStack.pop();
				}
				//島手筋が全てチェックし終わるまでループ
				islandCheckResult = (depth === hbc.rootDepth && this.normalStages.has(Level.basicCutEdge) && this.checkCutEdge("basic"))
					|| (depth === hbc.rootDepth && this.blockLoop(depth)) || this.checkEndIslands(depth);
				if(islandCheckResult && this.loopConflict(depth)) return hbc.resultCode.rc9V0;
				this.limitDeadEndPairs(depth);
				islandCheckResult ||= this.numsToCheckStack.length > 0;
				numId = this.numsToCheckStack.pop();
			}while(islandCheckResult)
			if(depth === hbc.rootDepth){
				const chain = useCountFlg && this.checkMinHonsu(depth);
				if(!chain || !this.numsToCheckStack.length){
					this.runOuterTechniques(this.normalStages,Level.threeEdgeCut);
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
		this.history.beginTrial(depth);
		this.previousTrial[depth] = undefined;
	}

	private trialSolve(depth:number,maxDepth:number):boolean{
		const parent = depth - 1, nums = this.numDict[parent];
		const candidates:TrialEdge[] = [];
		for(let i = 0; i < this.numCount; i++){
			const a = (this.currentId + i) % this.numCount;
			if(nums[a].getRemainSelf() <= 0) continue;
			for(const dir of hbc.trialDirections){
				if(nums[a].getRemain4way()[dir] > 0) candidates.push({a,b:nums[a].getSurNumId()[dir],dir});
			}
		}
		const ordered = orderTrials(nums,candidates,this.previousTrial[parent],this.balanceOptions.trialPriority);
		for(const {candidate:edge,explain} of ordered){
			const {a,dir} = edge;
			const before = nums[a].getHands4way()[dir];
			if(this.tryDir(depth,maxDepth,a,dir,explain)){
				this.previousTrial[parent] = before === 0 && nums[a].getHands4way()[dir] === 1 ? edge : undefined;
				return true;
			}
		}
		return false;
	}

	private contradictionBranch(depth:number,label:string,terminal:string,explain?:()=>Reason[]):BranchLog{
		const branch = this.history.branch(depth,label,BranchOutcome.contradiction);
		if(explain && branch.assumption) branch.assumption.reasons = explain();
		const rc = hbc.resultCode;
		if(terminal !== rc.rc902 && terminal !== rc.rc903) return {...branch,terminal};
		return {...branch,terminal,closed:this.closedIslands(depth)};
	}

	private closedIslands(depth:number): number[][] {
		return [...this.islands.values()]
			.filter(i => !i.getActiveNumList(depth).length)
			.map(i => [...i.getNumList(depth)])
			.filter(ids => ids.length && ids.length < this.numCount);
	}

	private tryDir(depth:number,maxDepth:number,tryTargetId:number,dir:number,explain?:()=>Reason[]):boolean{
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
			this.history.trialBlock(depth,tryTargetId,tryTargetId2,dir);
			solveResultCode = this.logicSolve(depth,false);
			if(solveResultCode.startsWith(hbc.resultKind.contradiction)){
				const proof = this.contradictionBranch(depth,BranchLabel.remain0,solveResultCode,explain);
				this.drawFrom(depth - 1,tryTargetId,1,dir);
				this.history.trialDraw(depth - 1,tryTargetId,dir,hbc.resultCode.rc1T19,proof);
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
						const proof = this.contradictionBranch(depth,BranchLabel.nestedRemain0,solveResultCode,explain);
						this.drawFrom(depth - 1,tryTargetId,1,dir);
						this.history.trialDraw(depth - 1,tryTargetId,dir,hbc.resultCode.rc1T39,proof);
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
			this.history.trialDraw(depth,tryTargetId,dir,hbc.resultCode.rc1T2S);
			let solveResultCode:string = this.logicSolve(depth,false);
			if(solveResultCode.startsWith(hbc.resultKind.contradiction)){
				let nextTarget = this.getDepthNum(depth - 1,tryTargetId);
				let nextTarget2 = this.getDepthNum(depth - 1,tryTargetId2);
				const proof = this.contradictionBranch(depth,BranchLabel.draw,solveResultCode,explain);
				// console.log("try draw succeeded id= " + tryTargetId + "id2 = " + tryTargetId2);
				nextTarget.setRemain1way(dir,0);
				nextTarget2.setRemain1way(hbc.opposite[dir],0);
				this.numsToCheckStack.push(tryTargetId);
				this.numsToCheckStack.push(tryTargetId2);
				this.history.trialBlock(depth - 1,tryTargetId,tryTargetId2,dir,proof);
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
			const restricted:number[] = [];
			targetNum0.getSurNumId().forEach((set0Id: number,dir: number) => {
				// console.log("dir=" + dir);
				//条件1の方向は含めない...条件2
				if(remain4way[dir] > 0 && (hands4way[dir] > 0 || remain4way[dir] != targetRemain)){
					// 追加の橋を禁止する仮定は、両端の数字に同時に反映する。
					this.getDepthNum(depth,tryTargetId).setRemain1way(dir,0);
					this.getDepthNum(depth,set0Id).setRemain1way(hbc.opposite[dir],0);
					this.numsToCheckStack.push(set0Id);
					targetList.push(set0Id);
					restricted.push(dir);
					handsRemainDir= dir;
				}
			});
			if(targetList.length==0){
				return false;
			}
			this.numsToCheckStack.push(tryTargetId);
			this.history.trialRestrictions(depth,tryTargetId,targetList,restricted);
			
			let solveResult:string = this.logicSolve(depth,false);
			//破綻した場合
			if(solveResult.startsWith(hbc.resultKind.contradiction)){
				if( targetList.length == 1){
					// console.log("drawLine Id=" + tryTargetId + " dir= " + handsRemainDir);
					this.drawFrom(depth - 1, tryTargetId, 1, handsRemainDir);
					this.history.trialDraw(depth - 1,tryTargetId,handsRemainDir,hbc.resultCode.rc1T49,
						changesOnly ? this.history.branch(depth,BranchLabel.remain0,BranchOutcome.contradiction) : undefined);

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
								? [this.history.branch(depth,BranchLabel.remain0,BranchOutcome.continued)]
								: undefined;
							targetNum0.getSurNumId().forEach((id:number,dir:number) =>{
								//条件2の対偶:線を引ききる可能性のある方向(条件2自体はset0の対象外を外すためにremain>0を加えている)
								if(hands4way[dir] == 0 && remain4way[dir] == targetRemain
									&& !this.coversBoard(depth,tryTarget,this.numDict[depth][id])){
									// console.log("setRem0 Id=" + id + " dir= " + hbc.opposite[dir]);
									const updated = this.numDict[depth - 1][id].setIsEndDirTrue(hbc.opposite[dir],targetRemain);
									if(changesOnly && !updated) return;
									changed = true;
									this.numsToCheckStack.push(id);
									// 行き止まりの通知は橋の禁止ではない。方向は通知元と通知先から復元する。
									this.history.notice(depth - 1,[tryTargetId],[id],hbc.resultCode.rc1T41,[
										{kind:"notifyEnd",values:[targetRemain],blue:[id],orange:[tryTargetId],candidates:[[id,tryTargetId]]},
									],branches);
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
		if(this.balanceOptions.noLoop && hasLoop(this.numDict[depth])) return hbc.resultCode.rc9V0;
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
					this.history.contradiction(depth,hbc.resultCode.rc902,(inactiveIsland as Island).getNumList(depth));
				}
				return hbc.resultCode.rc902
			}else{
				return hbc.resultCode.rc091
			}
		}else{
			if(islandsCount > 1){
				if(depth === hbc.rootDepth){
					this.history.contradiction(depth,hbc.resultCode.rc903,(inactiveIsland as Island).getNumList(depth));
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
		this.clearLastDeadEnds(depth);
		this.clearCoveringGates(depth,rootIslandId);
	}

	/** 入口の使い切り(1G02)の通知は、通知先の島・入口・その奥で盤面全体になったら取り消す。 */
	private clearCoveringGates(depth:number,islandId:number):void{
		const members = this.islands.get(islandId)!.getNumList(depth);
		const notices = members.flatMap(id => this.numDict[depth][id].getGateNotices().map(notice => ({id,notice})))
			.sort((a,b) => a.notice.order - b.notice.order);
		for(const {id,notice} of notices){
			const outside = notice.closed.filter(c => this.numDict[depth][c].getParentIslandId() !== islandId).length;
			if(members.length + outside < this.numCount) continue;
			const num = this.getDepthNum(depth,id);
			num.removeGateNotice(notice);
			const flags = num.getIsEndSur()[notice.dir];
			const entered = num.getHands4way()[notice.dir] > 0 && flags[0];
			if(!entered && !flags.some((end,add) => end && add > 0)) continue;
			num.clearDeadEnd(notice.dir);
			if(entered) num.clearEnteredDeadEnd(notice.dir);
			this.numsToCheckStack.push(id);
		}
	}

	/** 二つの数字の島を合わせると全ての数字になるか。その場合、行き止まりに入っても孤立せず盤面全体がつながる。 */
	private coversBoard(depth:number,a:Num,b:Num):boolean{
		const islandA = this.islands.get(a.getParentIslandId())!;
		const islandB = this.islands.get(b.getParentIslandId())!;
		return islandA.getNumList(depth).length + (islandA === islandB ? 0 : islandB.getNumList(depth).length) === this.numCount;
	}

	/** 島が二つだけになったら、相手の島への行き止まり通知は孤立を意味しないので取り消す。 */
	private clearLastDeadEnds(depth:number):void{
		let islandCount = 0;
		for(const island of this.islands.values()){
			if(island.getNumList(depth).length && ++islandCount > 2) return;
		}
		const nums = this.numDict[depth];
		for(const num of nums){
			for(const dir of Directions){
				const id = num.getSurNumId()[dir];
				if(id === hbc.noNumId || nums[id].getParentIslandId() === num.getParentIslandId()) continue;
				if(!num.getIsEndSur()[dir].some((end,add) => end && add > 0)) continue;
				this.getDepthNum(depth,num.getId()).clearDeadEnd(dir);
				this.numsToCheckStack.push(num.getId());
			}
		}
	}


	private updateIslandPair(a:Num,b:Num,dir:number,reasons?:Reason[]):boolean{
		// 一方が外で完成しても、もう一方から島の外へ出られる。
		// setEnd() は出口が一つのときだけ使い、ここでは二つの出口間だけを更新する。
		const back = hbc.opposite[dir];
		const limit = Math.min(a.getRemain4way()[dir], b.getRemain4way()[back]);
		const fromA = b.getRemainSelf() <= limit && a.setIsEndDirTrue(dir,b.getRemainSelf());
		const fromB = a.getRemainSelf() <= limit && b.setIsEndDirTrue(back,a.getRemainSelf());
		if(fromA) reasons?.push({kind:"pairEnd",values:[b.getRemainSelf()],blue:[a.getId()],orange:[b.getId()],candidates:[[a.getId(),b.getId()]]});
		if(fromB) reasons?.push({kind:"pairEnd",values:[a.getRemainSelf()],blue:[b.getId()],orange:[a.getId()],candidates:[[a.getId(),b.getId()]]});
		return fromA || fromB;
	}

	private checkEndIslands(depth:number):boolean{
		let result:boolean =false;

		this.islands.forEach((isl) => {
			const record = (checked:number[], targets:number[], code:string, explain:() => Reason[]) => {
				let reasons:Reason[] | undefined;
				if(depth === hbc.rootDepth){
					const orange = isl.getActiveNumList(depth).slice();
					const blue = isl.getNumList(depth).filter(id => !orange.includes(id));
					reasons = [{kind:"activeHints",values:[orange.length],blue,orange}, ...explain()];
				}
				this.history.notice(depth,checked,targets,code,reasons);
			};
			//島ごとに出口が一つだけになっているか調べる
			switch(isl.getActiveNumList(depth).length){
				case 1:
					if(isl.getNumList(depth).length > 1 && !isl.getIsIslandEndChecked(depth)){
						let nextTarget:Num
						//出口が一つの島なら行き止まりを設定できる可能性がある。
						isl.getActiveNumList(depth).forEach((numId) => {
							nextTarget = this.getDepthNum(depth,numId);
							if(nextTarget.isWhite()) return;
							let remainSelf:number = nextTarget.getRemainSelf();
							let tempResult:boolean = nextTarget.setEnd();
							result =result||tempResult;
							if(tempResult){
								record(isl.getNumList(depth).concat(),[numId],hbc.resultCode.rc1I11,
									() => [{kind:"onlyExit",values:[remainSelf],orange:[numId]}]);
							}
							this.numsToCheckStack.push(nextTarget.getId());
							let statusChangeIdList:number[]=[];
							nextTarget.getSurNumId().forEach((surNumId:number,dir:number) => {
								//出口の残り本数を1方向に引き切れるか確認する
								if(surNumId > hbc.noNumId && remainSelf <= hbc.maxBridges
									&& !this.coversBoard(depth,nextTarget,this.numDict[depth][surNumId])){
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
								record([numId],statusChangeIdList,hbc.resultCode.rc1I12,
									() => [{kind:"notifyEnd",values:[remainSelf],orange:[numId],blue:statusChangeIdList,
										candidates:statusChangeIdList.map(id => [id,numId])}]);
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
								const reasons:Reason[] = [];
								tempResult = this.updateIslandPair(nextTarget0,nextTarget1,dir,depth === hbc.rootDepth ? reasons : undefined);
								if(tempResult){
									this.numsToCheckStack.push(numIds[0]);
									this.numsToCheckStack.push(numIds[1]);
									record(isl.getNumList(depth).concat(),numIds.concat(),hbc.resultCode.rc1I21,() => reasons);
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
		const nums = this.numDict[hbc.rootDepth];
		return level === Level.boardBalance
			? this.applyBalance(boardBalance(nums), balanceCodes.boardBalance)
			: this.applyBalance(islandBalance(nums), balanceCodes.islandBalance);
	}

	// 通常の連鎖を先に使い切り、後回しの手筋の先頭で斜め制約だけを渡す。
	private checkABChain():ABInfo | undefined{
		const nums = this.numDict[hbc.rootDepth];
		const graph = diagonalAB(nums,abAdjacency(nums));
		if(!graph) return;
		const step = this.findMinimum(hbc.rootDepth,graph.conflict);
		if(!step) return;
		this.applyMinimum(hbc.rootDepth,step);
		// 交差や隣接への通知がなくても、通常探索を仮定に移さず再開する。
		if(!this.numsToCheckStack.length){
			nums[step.id].setIsLogicCheckedFalse();
			this.numsToCheckStack.push(step.id);
		}
		return {kind:"localAB",crossing:step.chain.support?.some(row=>row.kind==="exclusive") ?? false};
	}

	private checkAB(options:BalanceOptions){
		const step = abBalance(this.numDict[hbc.rootDepth],options);
		if(!step) return;
		this.applyBalance(step,balanceCodes[step.kind]);
		return { kind: step.kind, crossing: step.crossing === true };
	}

	private applyBalance(step:Move|undefined,codes:readonly [string,string,string]):boolean{
		if(!step) return false;
		const {from,to,dir,checked,reasons,min,max} = step;
		const draw = min > 0 ? hbc.byDirection(d => d === dir ? min : 0) : undefined;
		const change = draw ? {from,to,dir,draw} : {from,to,dir,limit:max};
		return this.commitEdges([change],{
			checked,reasons,code:codes[draw ? 0 : max === 0 ? 1 : 2],mark:max ? "none" : undefined,
		},"invalidate");
	}

	/** 内部の1本で残りが2減るので、島外へ出る本数の偶奇は経路の長さで決まる。 */
	private checkParityChain():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		for(const island of this.islands.values()){
			if(island.getNumList(depth).length === this.numCount) continue;
			const members = island.getNumList(depth);
			const active = island.getActiveNumList(depth);
			if(active.length < 3) continue;
			// 偶数連鎖は島全体の場合のみ。部分連鎖では非活性の白丸も含めて確認する。
			const whole = members.some(id => nums[id].isWhite()) ? undefined : parityPath(nums,active);
			const path = whole ?? partialOddPath(nums,members);
			if(!path) continue;

			const ends = [path[0],path[path.length-1]];
			const reasons:Reason[] = [{kind:"path",values:[path.length],blue:path,orange:ends,
				candidates:path.slice(1).map((id,i) => [path[i],id])}];
			const outside = whole ? undefined : active.filter(id => !path.includes(id));
			if(outside) reasons.push({kind:"partial",values:[],blue:path,orange:outside});
			if(path.length % 2 === 1){
				// 島外へは合計1本。どちらの端から入っても通り抜けられない。
				const targets = new Set<number>();
				const candidates:[number,number][] = [];
				for(const id of ends){
					const end = nums[id];
					for(const dir of Directions){
						if(!end.getRemain4way()[dir]) continue;
						const other = nums[end.getSurNumId()[dir]];
						if(other.getParentIslandId() === end.getParentIslandId()) continue;
						if(this.coversBoard(depth,end,other)) continue;
						if(other.setIsEndDirTrue(hbc.opposite[dir],1)){
							targets.add(other.getId());
							candidates.push([id,other.getId()]);
						}
					}
				}
				if(!targets.size) continue;
				this.oddChains.push({path,size:members.length,whole:whole !== undefined});
				const ids = [...targets];
				this.numsToCheckStack.push(...ids);
				const log = this.history.notice(depth,path,ids,hbc.resultCode.rc1I31,[
					...reasons, {kind:"odd",values:[],orange:ends},
					{kind:"notifyEnd",values:[1],blue:ids,candidates},
				]);
				if(outside) readPartialExits(log,nums,outside);
			}else{
				// 島外へ0本だと孤立する。両端が外へ出るため、その一つ内側から2本目が必要。
				const from = path[1], to = path[2];
				const dir = nums[from].getSurNumId().indexOf(to);
				return this.commitEdges([{from,to,dir,draw:hbc.default4way.plus1[dir]}],{
					checked:path,code:hbc.resultCode.rc1I32,reasons:[
						...reasons, {kind:"even",values:[],orange:ends,blocked:[[path[0],path[1]],[path.at(-1)!,path.at(-2)!]]},
						{kind:"add",values:[1],forced:[[from,to]]},
					],
				},"queue");
			}
			return true;
		}
		return false;
	}

	private readonly oddChains:{path:number[];size:number;whole:boolean}[] = [];

	// 連鎖の端から橋を引くと島が合流する。合流後の島に行き止まりを引き継がない。
	private chainEnds(nums:readonly Num[],use:"bridge"|"gate"){
		if(!this.oddChains.length) return;
		const ends = new Set<number>();
		const sizes = new Map<number,number>();
		for(const n of nums){
			const island = n.getParentIslandId();
			sizes.set(island,(sizes.get(island) ?? 0) + 1);
		}
		let budget:Int32Array | undefined;
		for(const {path,size,whole} of this.oddChains){
			const island = nums[path[0]].getParentIslandId();
			if(sizes.get(island) !== size || !path.every(id => nums[id].getRemainSelf() === 1)) continue;
			if(!whole){
				// 入口の奥に末端の島まで含めるには、島全体が1本しか出せない保証が要る。
				if(use === "gate") continue;
				// 拡張切断辺では末端の島は既に除外される。連鎖外の出口を現在の上限で再確認する。
				const upper = budget ??= islandBudgets(nums);
				const onPath = new Set(path);
				const through = nums.some(n => n.getParentIslandId() === island && !onPath.has(n.getId()) &&
					Directions.some(dir => {
						if(!n.getRemain4way()[dir]) return false;
						const {to,limit} = edge(nums,n.getId(),dir);
						const other = nums[to].getParentIslandId();
						return limit > 0 && other !== island && upper[other] >= 2;
					}));
				if(through) continue;
			}
			ends.add(island);
		}
		return ends;
	}

	// 本盤面で1本ずつ確定し、次の候補を使う前に数字手筋から再判定する。
	private checkCutEdge(mode:CutMode):boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const edge = firstCut(nums,mode,this.balanceOptions.allowZeroWhite && nums.some(n => n.isWhite()),mode === "extended" ? this.chainEnds(nums,"bridge") : undefined);
		if(!edge) return false;
		const {from,to,dir} = edge;
		this.rememberRoute(from,to);
		return this.commitEdges([{from,to,dir,draw:hbc.default4way.plus1[dir]}],{
			checked:[from,to],code:mode === "basic" ? hbc.resultCode.rc1G00 : hbc.resultCode.rc1G01,reasons:edge.reasons,
		},"invalidate");
	}

	// 必須辺をまとめて引く。交差する禁止辺も通常の描画処理で閉じる。
	private checkCrossingTree():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const result = crossingTree(nums);
		if(!result) return false;
		const {edges,cycles} = result;
		const changes = edges.map(({a,b,dir}) => ({from:a,to:b,dir,draw:hbc.default4way.plus1[dir]}));
		return this.commitEdges(changes,{
			checked:nums.map(n=>n.getId()),code:cycles ? hbc.resultCode.rc1G09 : hbc.resultCode.rc1G08,reasons:result.reasons,
		},"invalidate");
	}

	// 上限の変更は1辺につき両端を一組として、同じ盤面の分を一手にまとめる。
	private checkSpanningTree():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const plan = treePlan(nums,this.balanceOptions.treeReserve !== false);
		if(!plan) return false;
		const {changes,roots,remaining,reserve} = plan;
		const checked = nums.filter(n => n.getRemainSelf() > 0).map(n => n.getId());
		const reasons:Reason[] = [{kind:"islands", values:[roots.length], blue:roots}];
		if(reserve) reasons.push(...reserve.reasons,
			{kind:"treeBalance",values:[remaining,remaining/2-roots.length+1],blue:checked});
		else reasons.push({kind:"remaining",values:[remaining],blue:checked});
		for(const limit of [0,1]){
			const pairs = changes.filter(c => c.max === limit).map(c => [c.from,c.to] as const);
			if(pairs.length) reasons.push({kind:"treeLimit", values:[limit],
				...(limit ? {candidates:pairs} : {blocked:pairs})});
		}
		return this.commitEdges(changes.map(({from,to,dir,max}) => ({from,to,dir,limit:max})),
			{checked,code:reserve ? hbc.resultCode.rc1G17 : hbc.resultCode.rc1G04,reasons},"unique");
	}

	private checkOneEdgeCut():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const cut = oneEdgeCut(nums);
		if(!cut) return false;
		const {from,to,dir,checked,add,total} = cut;
		const reasons:Reason[] = [
			{kind:"cutSum",values:[cut.sum],blue:cut.region,candidates:[[from,to]]},
			{kind:"parityOne",values:[total,total-add],...(add ? {forced:[[from,to]]} : {blocked:[[from,to]]})},
		];
		const code = total === 1 ? hbc.resultCode.rc1G05 : hbc.resultCode.rc1G06;
		const draw = add ? hbc.byDirection(d => d === dir ? add : 0) : undefined;
		return this.commitEdges([{from,to,dir,draw,limit:0}],{checked,code,reasons},"queue");
	}

	private checkLoopCapacity():boolean{
		const move = loopCapacity(this.numDict[hbc.rootDepth]);
		if(!move) return false;
		const {edge:{a,b,dir},checked,reasons} = move;
		return this.commitEdges([{from:a,to:b,dir,draw:hbc.default4way.plus1[dir]}],{
			checked,code:hbc.resultCode.rc1G16,reasons,
		},"invalidate");
	}

	private rememberRoute(from:number,to:number,reasons?:Reason[]){
		if(followEnabled(this.balanceOptions)) this.pendingRoutes = routeDirections(
			this.numDict[hbc.rootDepth],from,to,this.history.main.length+1,reasons);
	}

	private followRoute():boolean{
		// 次に外側の手筋へ戻ったときに一度だけ試す。成功時は次の方向が新たに登録される。
		const pending = this.pendingRoutes;
		this.pendingRoutes = [];
		return pending.some(route => this.checkRouteCapacity(route));
	}

	private checkRouteCapacity(follow?:RouteFollow):boolean{
		const depth = hbc.rootDepth, nums = this.numDict[depth];
		const move = routeCapacity(nums,follow ? undefined : this.chainEnds(nums,"bridge"),this.balanceOptions.extendedRouteCapacity !== false,
			undefined,this.balanceOptions.routeContinuation !== false,follow);
		if(!move) return false;
		const {edge:{a,b,dir},checked,draw} = move;
		if(draw) this.rememberRoute(a,b,move.reasons);
		if ("continuation" in move) {
			const code = follow ? (draw ? hbc.resultCode.rc1G21 : hbc.resultCode.rc1G22)
				: (draw ? hbc.resultCode.rc1G19 : hbc.resultCode.rc1G20);
			const change = draw ? {from:a,to:b,dir,draw:hbc.default4way.plus1[dir]} : {from:a,to:b,dir,limit:move.limit};
			return this.commitEdges([change],{checked,code,reasons:move.reasons,
				mark:!draw && nums[a].getHands4way()[dir] ? "none" : undefined},"invalidate");
		}
		const code = !draw ? hbc.resultCode.rc1G11 : move.extended ? hbc.resultCode.rc1G14 : hbc.resultCode.rc1G10;
		const change = draw ? {from:a,to:b,dir,draw:hbc.default4way.plus1[dir]} : {from:a,to:b,dir,limit:0};
		return this.commitEdges([change],{
			checked,code,reasons:move.reasons,mark:nums[a].getHands4way()[dir] ? "none" : undefined,
		},"invalidate");
	}

	private checkSingleGate():boolean{
		const depth = hbc.rootDepth, nums = this.numDict[depth];
		const step = singleGate(nums,this.balanceOptions.allowZeroWhite);
		if(!step) return false;
		const {from,to,dir,checked,draw,max,reasons} = step;
		const change = draw ? {from,to,dir,draw:hbc.default4way.plus1[dir]} : {from,to,dir,limit:max};
		return this.commitEdges([change],{
			checked,code:draw ? hbc.resultCode.rc1G12 : hbc.resultCode.rc1G13,reasons,
			mark:max || nums[from].getHands4way()[dir] ? "pair" : undefined,
		},"invalidate");
	}

	private checkExitPair():boolean{
		const depth = hbc.rootDepth, nums = this.numDict[depth];
		const pair = exitPairs(nums,this.balanceOptions.allowZeroWhite).next().value;
		if(!pair) return false;
		const {from,to,dir,checked} = pair;
		return this.commitEdges([{from,to,dir,limit:0}],{
			checked,code:hbc.resultCode.rc1G07,reasons:pair.reasons,mark:nums[from].getHands4way()[dir] ? "none" : undefined,
		},"queue");
	}

	private checkThreeEdgeCut():boolean{
		const cut = threeEdgeCut(this.numDict[hbc.rootDepth]);
		if(!cut) return false;
		const {from,to,dir,limit,checked,reasons} = cut;
		return this.commitEdges([{from,to,dir,limit}],{
			checked,code:hbc.resultCode.rc1G18,reasons,
		},"invalidate");
	}

	private checkTwoEdgeCut():boolean{
		const depth = hbc.rootDepth;
		const cut = twoEdgeCut(this.numDict[depth],this.balanceOptions.cutAllocations);
		if(!cut) return false;
		const {from, to, dir, checked} = cut;
		const sum = cut.region.reduce((s,id) => s+this.numDict[depth][id].getRemainSelf(),0);
		if(cut.extra){
			const {bounds,rejected} = cut.extra;
			const changes:EdgeChange[] = [];
			const reasons:Reason[] = [
				{kind:"cutOptions",values:[sum,bounds[0].limit,bounds[1].limit],blue:cut.region,
					candidates:bounds.map(e=>[e.from,e.to])},
				...rejected,
			];
			for(const {from,to,dir,min,max,limit} of bounds){
				if(!min && max === limit) continue;
				if(min) changes.push({from,to,dir,draw:hbc.byDirection(d=>d===dir ? min : 0),limit:max-min});
				else changes.push({from,to,dir,limit:max});
				reasons.push({kind:"cutBound",values:[min,max],...(min ? {forced:[[from,to]]} :
					max ? {candidates:[[from,to]]} : {blocked:[[from,to]]})});
			}
			return this.commitEdges(changes,{checked,code:hbc.resultCode.rc1G15,reasons},"invalidate");
		}
		return this.commitEdges([{from,to,dir,draw:hbc.default4way.plus1[dir]}],{
			checked,code:hbc.resultCode.rc1G03,reasons:[
				{kind:"parityTwo",values:[sum],blue:cut.region,candidates:[[from,to],[cut.other.from,cut.other.to]]},
				{kind:"smaller",values:[],candidates:[[cut.other.from,cut.other.to]]},
				{kind:"add",values:[1],forced:[[from,to]]},
			],
		},"queue");
	}

	private checkCutEnd():boolean{
		const depth = hbc.rootDepth;
		const nums = this.numDict[depth];
		const end = cutEnds(nums,this.chainEnds(nums,"gate"));
		if(!end) return false;
		const targets:number[] = [];
		for(const {id,dir} of end.targets){
			if(!nums[id].setIsEndDirTrue(dir,end.count)) continue;
			targets.push(id);
			nums[id].addGateNotice({dir,closed:end.checked,order:this.gateOrder++});
		}
		if(!targets.length) return false;
		this.numsToCheckStack.push(...targets);
		const [gate,...rear] = end.checked;
		const candidates = targets.map(id => [id,gate] as const);
		this.history.notice(depth,end.checked,targets,hbc.resultCode.rc1G02,[
				{kind:"rear",values:[],blue:rear,orange:[gate]},
				{kind:"gate",values:[end.count],orange:[gate],candidates},
				{kind:"notifyEnd",values:[end.count],blue:targets,candidates},
			]);
		return true;
	}

	/** 斜めの連鎖で確定する最初の一手を適用し、次回は次の数字から調べる。 */
	private checkMinHonsu(depth:number):boolean{
		const step = this.findMinimum(depth);
		if(!step) return false;
		this.applyMinimum(depth,step);
		return true;
	}

	private applyMinimum(depth:number,{id,area,draw,chain}:MinimumStep):void{
		const log = diagonalLog(this.numDict[depth],chain.ids,area,draw,chain.support);
		this.commitDraw(depth,id,draw,log);
	}

	private findMinimum(depth:number,conflict?:ExitConflict):MinimumStep | undefined{
		const nums = this.numDict[depth];
		for(let i = 0; i < this.numCount; i++){
			const id = this.currentId;
			this.currentId = (id + 1) % this.numCount;
			const start = nums[id];
			if(start.isWhite() || start.getRemainSelf() <= hbc.maxBridges) continue;
			const limits = start.getRemain4way();
			for(const area of Directions){
				// 斜め側の2方向が同時に使えないとき、反対側に確定する橋を探す。
				if(!limits[hbc.opposite[area]] && !limits[hbc.previous[area]]) continue;
				if(start.checkMin1(area) !== hbc.minBridge.required) continue;
				const draw = start.getExecMin1result(area);
				if(!draw.some(n => n > 0)) continue;

				const chain = this.findMinChain(nums,id,area,conflict);
				if(chain) return {id,area,draw,chain};
			}
		}
	}

	/** 両端から同じ側へ伸びる橋が、間の数字の相対する2方向を同時に塞ぐ。 */
	private checkWallPinch():boolean{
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
						const middle = nums[id];
						const limits = middle.getRemain4way();
						const blocked = [along,back].map(d => [id,middle.getSurNumId()[d]] as const);
						const reasons:Reason[] = [
							{kind:"pinch",values:[left.getRemainSelf()-a[back]-a[across],right.getRemainSelf()-b[along]-b[across]],
								blocked:[[from,to]],candidates:[[from,left.getSurNumId()[side]],[to,right.getSurNumId()[side]]]},
							reason.length === 1 ? {kind:"pinched",values:[middle.getRemainSelf(),limits[side]+limits[across]],orange:reason,blocked}
								: {kind:"isolated",values:[],orange:reason,blocked,candidates:[[id,reason[1]]]},
							{kind:"add",values:[1],forced:[[from,to]]},
						];
						return this.commitEdges([{from,to,dir:along,draw:hbc.default4way.plus1[along]}],{
							checked:[from,to,...reason],code:hbc.resultCode.rc1W00,reasons,
						},"invalidate");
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
	private findMinChain(nums:Num[], id:number, area:Direction, conflict?:ExitConflict):MinimumChain | undefined{
		const from = nums[id].getAddress();
		const next = hbc.next[area];
		if(conflict){
			const adj = nums[id].getSurNumId();
			const support = conflict([id,adj[area]],[id,adj[next]]);
			// この角の同時使用禁止をABで証明できれば、ここから通常の連鎖を逆にたどる。
			if(support?.some(row=>row.kind==="diagonalAB")) return {ids:[id],support};
		}
		const candidates = new Set(this.crossingIds(from,area,next));
		if(!candidates.size) return undefined;
		for(const other of this.crossingIds(from,next,area)){
			if(!candidates.has(other)) continue;
			if(this.balanceOptions.shortChainEnds === false && nums[other].getRemainSelf() <= hbc.maxBridges) continue;
			switch(nums[other].checkMin1(hbc.opposite[area])){
				case hbc.minBridge.drawn:
				case hbc.minBridge.required:
					if(!conflict) return {ids:[other,id]};
					break;
				case hbc.minBridge.chain:{
					const chain = this.findMinChain(nums,other,area,conflict);
					if(chain === undefined) continue;
					chain.ids.push(id);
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
		return this.history.main;
	}
	
}
