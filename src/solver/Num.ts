import { HashiConstants as hc } from "./hashiConstants";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import {Address, DefResult, Directions, MutableN4way, N4way, NumResult} from "../common/Types";
/** 入口の使い切り(1G02)の通知。closed は入口とその奥の数字、order は通知した順。 */
export interface GateNotice {
	dir: number;
	closed: readonly number[];
	order: number;
}

export class Num {

	private id:number;
	private originalNumber:number;
	private depth:number;
	private parentIslandId:number;
	private address:Address;
	private surNumId:MutableN4way;
	private hands4way:MutableN4way;

	//自身の残り引き本数
	private remainSelf:number;				

	//周囲の残り引き本数：初期化時に壁だった場合を初期値とすると0
	private remain4way:MutableN4way;


	//周囲が行き止まり（行き止まり予備軍）かどうか
	private isEndSur:boolean[][];

	private isLogicChecked:boolean = false;	//手筋チェック済フラグ：無駄な検証をスキップ

	//入口の使い切り(1G02)で受けた通知。合併で盤面全体になったら取り消すために残す。
	private gateNotices:readonly GateNotice[] = [];

	public constructor(depth:number, y:number, x:number, board:number[][], idMap:number[][], id:number)
	public constructor(depth:number,originalNum:Num)
	
	public constructor(depth:number,y:number|Num, x?:number, board?:number[][], idMap?:number[][], id?:number) {
		if(typeof y === 'number' && typeof x === 'number' && typeof board !== 'undefined' && typeof idMap !== 'undefined' && typeof id !== 'undefined'){
			this.id = id;
			this.depth = depth;
			this.parentIslandId = id;
			this.address = {x:x,y:y};
			this.originalNumber = board[y][x];
			// 白は必要本数を持たない。各方向の上限だけを使い、数字手筋には渡さない。
			this.remainSelf = this.isWhite() ? Infinity : this.originalNumber;
			this.surNumId = [...hbc.default4way.noId];
			this.hands4way = [...hbc.default4way.all0];
			this.remain4way = [...hbc.default4way.all0];
			this.isEndSur = Directions.map(() => [...hbc.wallEnd]);
	
			for(const dir of Directions){
				const dx = hbc.dirX[dir], dy = hbc.dirY[dir];
				let nx = x + dx, ny = y + dy;
				while(ny >= 0 && ny < board.length && nx >= 0 && nx < board[ny].length){
					const hint = board[ny][nx];
					if(hint > hbc.emptyCell){
						this.surNumId[dir] = idMap[ny][nx];
						this.remain4way[dir] = Math.min(this.remainSelf, hint, hbc.maxBridges);
						this.isEndSur[dir][0] = false;
						if(hint <= hbc.maxBridges) this.isEndSur[dir][hint] = true;
						break;
					}
					nx += dx;
					ny += dy;
				}
			}
		}else{
			const original = y as Num;
			this.id = original.getId();
			this.originalNumber = original.getOriginalNumber();
			this.depth = depth;
			this.address = original.getAddress();
			this.surNumId = [...original.surNumId];
			this.remain4way = [...original.remain4way];
			this.remainSelf = original.getRemainSelf();
			this.parentIslandId = original.getParentIslandId();
			this.isLogicChecked = original.getIsLogicChecked();
			this.isEndSur = original.getIsEndSur().map(flags => [...flags]);
			this.hands4way = [...original.hands4way];
			this.gateNotices = original.gateNotices;
		}
	}

	public getId():number{
		return this.id;
	}

	public isWhite():boolean{
		return this.originalNumber === hbc.whiteHint;
	}

	public getOriginalNumber():number{
		return this.originalNumber;
	}

	public getDepth():number{
		return this.depth;
	}

	public getParentIslandId():number{
		return this.parentIslandId;
	}

	public setParentIslandId(id:number):void{
		this.parentIslandId = id;
	}

	/** [y,x] */
	public getAddress():Address{
		return this.address;
	}

	public getSurNumId():N4way{
		return this.surNumId;
	}

	public getHands4way():N4way{
		return this.hands4way;
	}

	public getRemainSelf():number{
		return this.remainSelf;
	}

	public getRemain4way():N4way{
		return this.remain4way;
	}

	public getIsLogicChecked():boolean{
		return this.isLogicChecked;
	}

	public getIsEndSur():boolean[][]{
		return this.isEndSur;
	}

	/** 難易度の根拠を調べる複製用。位置と既存の橋を残し、隣の数字の制約を外す。 */
	public relaxNeighbor(dir:number):void{
		const limit = hbc.maxBridges - this.hands4way[dir];
		this.remain4way[dir] = Math.min(this.remainSelf,limit);
		this.isEndSur[dir] = [false,false,false];
	}

	public clone(depth:number):Num{
		return new Num(depth,this);
	}
	
	public setIsLogicCheckedFalse():void{
		this.isLogicChecked = false;
	}

	/**
	 * 残り本数が減少した場合trueを返す
	 * @param dir 方向
	 * @param remain 残り本数
	 * @returns 
	 */
	public setRemain1way(dir:number,remain:number):boolean{	//remain < 2
		if(remain < this.remain4way[dir]){
			this.remain4way[dir] = remain;
			this.isLogicChecked = false;
			if(remain == 0){
				this.isEndSur[dir][2] = false;
				this.isEndSur[dir][1] = false;
				this.isEndSur[dir][0] = this.hands4way[dir] == 0 || this.isEndSur[dir][0];
			}else{
				this.isEndSur[dir][2] = false;
			}
			return true;
		}else{
			return false;
		}
	}

	/**
	 * 状態が変化した場合trueを返す
	 * @param dir 
	 * @param remainNum 
	 * @returns 
	 */
	public setIsEndDirTrue(dir:number,remainNum:number):boolean{
		if(!this.isEndSur[dir][remainNum] && this.remainSelf > 0 && this.remain4way[dir] > 0){
			this.isEndSur[dir][remainNum] = true;
			this.isLogicChecked = false;
			return true;
		}else{
			return false;
		}
	}

	/** 橋を足すと行き止まりになるという通知を取り消す。 */
	public clearDeadEnd(dir:number):void{
		for(let add = 1; add <= hbc.maxBridges; add++) this.isEndSur[dir][add] = false;
		this.isLogicChecked = false;
	}

	/** 引き終えた橋の先が行き止まりだという通知を取り消す。 */
	public clearEnteredDeadEnd(dir:number):void{
		this.isEndSur[dir][0] = false;
		this.isLogicChecked = false;
	}

	public getGateNotices():readonly GateNotice[]{
		return this.gateNotices;
	}

	public addGateNotice(notice:GateNotice):void{
		this.gateNotices = [...this.gateNotices,notice];
	}

	public removeGateNotice(notice:GateNotice):void{
		this.gateNotices = this.gateNotices.filter(n => n !== notice);
	}

	/**
	 * 自身を島の末端として設定し、状態が変化した場合trueを返す
	 */
	public setEnd():boolean{
		let result:boolean = false;
		this.remain4way.forEach((val: number,dir: number) =>{
			if(val == 0 && !this.isEndSur[dir][0]){
				this.isLogicChecked = false;
				this.isEndSur[dir][0] = true;
				result = true;
			}
		})
		return result;
	}

	//数字マスに線を引き,残り本数を返す(線の根元用)
	/**
	 *@param dir 方向
	 *@param hon 引き本数
	 *@returns 残り引き本数
	 */
	 public drawFrom(dir:number,hon:number):number {
		this.hands4way[dir] += hon;
		this.remain4way[dir] -= hon;
		this.remainSelf -= hon;
		this.changeEndStatus(dir,hon);
		return this.remainSelf;
	}
	
	//数字マスに線を引き,残り本数を返す(線の引き先用)
	/**
	 *@param dir 方向
	 *@param hon 引き本数
	 *@param fromRemain 引き元の残り本数
	 *@returns 残り引き本数
	 */
	 public drawTo(dir:number,hon:number,fromRemain:number):number {
		this.hands4way[dir] += hon;
		this.remain4way[dir] -= hon;
		this.remainSelf -= hon;
		this.changeEndStatus(dir,hon);
		if(fromRemain===0 && this.remain4way[dir]> 0){
			this.setRemain1way(dir,0);
		}
		return this.remainSelf;
	}
	
	

	private drawSelf(result:N4way):void{
		result.forEach((hon: number) => this.remainSelf -= hon);
		result.forEach((hon: number,dir: number) =>{
			if(hon > 0){
				this.hands4way[dir] += hon;
				this.remain4way[dir] = Math.min(this.remainSelf, this.remain4way[dir] - hon);
				this.changeEndStatus(dir,hon);
			}
		});
	}

	private changeEndStatus(dir:number,hon:number):void{
		if(hon === hbc.maxBridges){
			this.isEndSur[dir][0] = this.isEndSur[dir][2];
			this.isEndSur[dir][2] =	false;
		}else{
			if(this.isEndSur[dir][2]) {
				this.isEndSur[dir][2] = false;
				this.isEndSur[dir][1] = true;
			}else if(this.isEndSur[dir][1]){
				this.isEndSur[dir][1] = false;
				this.isEndSur[dir][0] = true;
				//TODO ここで行き止まり通知を出せる
			};
		};
		this.isLogicChecked = false;
	}

	public trySetRemain1way(dir:number,remain:number):NumResult{
		let saveRemain = this.remain4way[dir];
		let saveisEnd = this.isEndSur[dir].concat();
		this.setRemain1way(dir,remain);

		let result = this.checkLogics(false);

		this.remain4way[dir] = saveRemain;
		this.isEndSur[dir] = saveisEnd;
		return result;
	}
	public trySetRemain2way(dir1:number,remain1:number,dir2:number,remain2:number):NumResult{
		let saveRemain1 = this.remain4way[dir1];
		let saveisEnd1 = this.isEndSur[dir1].concat();
		this.setRemain1way(dir1,remain1);
		let saveRemain2 = this.remain4way[dir2];
		let saveisEnd2 = this.isEndSur[dir2].concat();
		this.setRemain1way(dir2,remain2);

		let result = this.checkLogics(false);

		this.remain4way[dir1] = saveRemain1;
		this.isEndSur[dir1] = saveisEnd1;
		this.remain4way[dir2] = saveRemain2;
		this.isEndSur[dir2] = saveisEnd2;

		return result;
		
	}
	/**
	 * @param	execFlg 線引きを実行するか、調べるだけか
	 * @return [[線の引き先方向ごと本数,手筋番号],残り本数]
	 */
	public checkLogics(execFlg : boolean, beforeDraw?:(n:Num,result:DefResult)=>void):NumResult{
		if(this.isLogicChecked){
			return hc.defaultNumResults.checked;
		}
		return this.evaluateLogics(execFlg,beforeDraw);
	}

	/** 難易度判定では通常探索のチェック済み状態を参照・更新しない。 */
	public previewLogics():NumResult{
		return this.evaluateLogics(false);
	}

	private evaluateLogics(execFlg:boolean,beforeDraw?:(n:Num,result:DefResult)=>void):NumResult{
		if(this.isWhite()) return hc.defaultNumResults.checked;
		let numberLogicResult:DefResult;
		let sumRemain4way:number = this.remain4way.reduce((prev:number,cur:number) =>prev + cur,0);
		//if(this.id == 1){
			// console.log("id = 1 sumRemain4way" + sumRemain4way + " remainSelf " + this.remainSelf);
			// console.log(this.remain4way);
		//}
		if(sumRemain4way<this.remainSelf){	//周囲の残り本数が引く必要のある本数より少なければ破綻
			return hc.defaultNumResults.lack;
		}else if(sumRemain4way == this.remainSelf){
			if(this.remainSelf == 0){
				if(execFlg) this.isLogicChecked=true;
				return hc.defaultNumResults.remain0;
			}else{
				numberLogicResult = hc.DefaultNumLogics.useAll(this.remain4way);	//全て腕を使い切るパターン
			}
		}else{
			let remain0count:number = this.remain4way.reduce((prev:number,rem:number)=>prev + Number(rem==0),0);
			let remain1count:number = this.remain4way.reduce((prev:number,rem:number)=>prev + Number(rem==1),0);
			const isEndSurCount = Array<number>(hbc.maxBridges + 1).fill(0);
			for(const flags of this.isEndSur){
				for(let add = 0; add <= hbc.maxBridges; add++){
					if(flags[add]) isEndSurCount[add]++;
				}
			}
			switch (this.remainSelf) {
				case 7:
					numberLogicResult = hc.DefaultNumLogics.logic7;
					break;
				case 6:
					numberLogicResult = this.logic6(remain1count,isEndSurCount);
					break;
				case 5:
					numberLogicResult = this.logic5(remain0count,remain1count,isEndSurCount);
					break;
				case 4:
					numberLogicResult = this.logic4(remain0count,remain1count,isEndSurCount);
					break;
				case 3:
					numberLogicResult = this.logic3(remain0count,remain1count,isEndSurCount);
					break;
				case 2:
					numberLogicResult = this.logic2(remain0count,remain1count,isEndSurCount);
					break;
				case 1:
					numberLogicResult = this.logic1(remain0count,isEndSurCount);
					break;
				case 0:
					numberLogicResult = hc.DefaultNumLogics.logic0;
					break;

				default:
					throw new RangeError("予期せぬ残り本数");
			}
		}
		if(numberLogicResult[1].charAt(0) == hbc.resultKind.unchanged){
			if(execFlg){
				this.isLogicChecked = true;
			}
			return [numberLogicResult,this.remainSelf];
		}else{
			// console.log("id= " + this.id + " remainSelf= " + this.remainSelf + " remain4way = " + this.remain4way);
			if(execFlg){
				if(numberLogicResult[1].startsWith(hbc.resultKind.draw)) beforeDraw?.(this,numberLogicResult);
				this.drawSelf(numberLogicResult[0]);
				this.isLogicChecked = true;
				return [numberLogicResult,this.remainSelf];
				
			}else{
				return [numberLogicResult,this.remainSelf - numberLogicResult[0].reduce((prev: number,cur: number) => prev + cur,0)];
			}
		}
	}

	/** 外部から4方向指定の引きを実行する
	 * 
	 * @param draw4way
	 * @returns 残り本数
	 */
	public execLogic(draw4way:N4way):number{
		this.drawSelf(draw4way);
		return this.remainSelf;
	}

	private hasBridge(dir:number):boolean{
		return this.hands4way[dir] > 0;
	}

	private hasAnyBridge():boolean{
		return Directions.some(dir => this.hasBridge(dir));
	}

	private canAdd(dir:number, count:1|2 = 1):boolean{
		return this.remain4way[dir] >= count;
	}

	private isDeadEnd(dir:number, add:number):boolean{
		return this.isEndSur[dir][add];
	}

	/** 追加本数は方向別の上限以内。追加0本なら既存橋だけが出口候補になる。 */
	public isExitAfter(dir:number, add:number):boolean{
		return (this.hasBridge(dir) || add > 0) && !this.isDeadEnd(dir,add);
	}

	private hasExistingExit():boolean{
		return Directions.some(dir => this.isExitAfter(dir,0));
	}

	/** 未接続で、0本でも1本でも行き止まりにならない方向を探す。 */
	private findNewExit():number{
		return Directions.findIndex(dir => !this.hasBridge(dir) && !this.isDeadEnd(dir,0) && !this.isDeadEnd(dir,1));
	}

	/** 残り本数ごとの手筋から、方向別の追加本数と結果コードを返す。 */
	private logic6(remain1count:number,isEndSurCount:number[]):DefResult{
		if(remain1count == 1){	//1隣接6
			//行き止まり2が3方向、かつ、残り1の方向にまだ線を引いていない場合は追加で引ける
			if(isEndSurCount[2] == 3 && !this.hasBridge(this.remain4way.indexOf(1))){
				return hc.DefaultNumLogics.rc1631;
			}else{
				return hc.DefaultNumLogics.rc1611[this.remain4way.indexOf(1)];
			}
		}else{
			switch(isEndSurCount[2]){
				case 4:
					return hc.DefaultNumLogics.rc1622;
				case 3:
					// この方向に引かないと、ほかの3方向を2本ずつ使い切って孤立する。
					return hc.DefaultNumLogics.rc1621[this.isEndSur.findIndex(val => !val[2])];
				default:
					return hc.DefaultNumLogics.result000.rc00061;
			}
		}
	}
	private drawOnDoubleCapacity():N4way{
		return hbc.drawWhere(dir => this.canAdd(dir,2));
	}

	/** 四方に引けて、上限の合計が必要本数より1本だけ多い場合（1112・1122）。
	 * 上限1の方向を省くと、ほかはすべて上限まで引くことになる。
	 * このとき既存橋も含めて出口がなくなるなら、省いた方向も必須。
	 */
	private requiredWithOneSpare():N4way{
		return hbc.drawWhere(omitted => {
			if(this.canAdd(omitted,2)) return true;
			const hasExit = this.remain4way.some((max, dir) => {
				const add = dir === omitted ? 0 : max;
				return this.isExitAfter(dir,add);
			});
			return !hasExit;
		});
	}

	private logic5(remain0count:number,remain1count:number,isEndSurCount:number[]):DefResult{
		if(remain0count == 1){
			return hc.DefaultNumLogics.rc1501[this.remain4way.indexOf(0)];
		}else{
			switch(remain1count){
				case 2: {
					const draw = this.requiredWithOneSpare();
					if(isEndSurCount[2] !== 2) return [draw,hbc.resultCode.rc15111];
					switch(isEndSurCount[1]){
						case 1: return [draw,hbc.resultCode.rc1531];
						case 2: return [draw,hbc.resultCode.rc1532];
						default: return [draw,hbc.resultCode.rc15112];
					}
				}
				case 1:
					if(isEndSurCount[1] == 1){
						switch(isEndSurCount[2]){
							case 2:
								return hc.DefaultNumLogics.rc1521[this.isEndSur.findIndex(val => !val[1] && !val[2])];
							case 3:
								return hc.DefaultNumLogics.rc1522[this.isEndSur.findIndex(val => val[1])];
							default:
								return hc.DefaultNumLogics.result000.rc00051;
						}

					}else{
						return hc.DefaultNumLogics.result000.rc00052;
					}
				default:
					return hc.DefaultNumLogics.result000.rc00053;
			}
		}
	}
	private logic4(remain0count:number,remain1count:number,isEndSurCount:number[]):DefResult{
		if(remain0count === 1){
			if(remain1count === 1){
				if(isEndSurCount[2] === 2 && isEndSurCount[0] === 1 && !this.hasExistingExit()){
					return hc.DefaultNumLogics.rc1431[this.remain4way.indexOf(0)];
				}else{
					return [this.drawOnDoubleCapacity(),hbc.resultCode.rc1411];
				}
			}else{
				if(isEndSurCount[0] === 1){
					switch(isEndSurCount[2]){
						case 2:
							const tempResult = hbc.drawWhere(i => !this.isDeadEnd(i,2) && !this.isDeadEnd(i,0) && !this.hasBridge(i));
							if(tempResult.includes(1)){
								return [tempResult,hbc.resultCode.rc1421];
							}else{
								return hc.DefaultNumLogics.result000.rc00041;
							}
						case 3:
							return hc.DefaultNumLogics.rc1422[this.isEndSur.findIndex(val => val[0])];
						default:
							return hc.DefaultNumLogics.result000.rc00042;
					}
				}else{
					return hc.DefaultNumLogics.result000.rc00043;
				}
			}
		}else{
			//remain0Count===2は使い切りなので発生しない
			switch(remain1count){
				case 3: {
					const allDeadEnds = isEndSurCount[1] === 3 && isEndSurCount[2] === 1;
					const code = allDeadEnds && this.hasAnyBridge() ? hbc.resultCode.rc1432 : hbc.resultCode.rc1412;
					return [this.requiredWithOneSpare(), code];
				}
				case 2:
					if(isEndSurCount[1] === 2){
						switch(isEndSurCount[2]){
							case 2:
								//行き止まり2両方
								return [this.drawOnDoubleCapacity(),hbc.resultCode.rc1424];
							case 1:
								//行き止まりではない2の方向
								return hc.DefaultNumLogics.rc1423[this.isEndSur.findIndex(val => !val[1] && !val[2])];
							default:
								return hc.DefaultNumLogics.result000.rc00044;
						}
					}else{
						return hc.DefaultNumLogics.result000.rc00045;
					}
				default:
					return hc.DefaultNumLogics.result000.rc00046;
			}
		}
	}
	private logic3(remain0count:number,remain1count:number,isEndSurCount:number[]):DefResult{
		switch(remain0count){
			case 2:
				return [hbc.drawWhere(dir => this.canAdd(dir)),hbc.resultCode.rc1301];	//壁以外に一本ずつ
			case 1:
				switch(remain1count){	//残り1の数で分岐
					case 2:
						if(isEndSurCount[2] === 1 && isEndSurCount[0] === 1){
							const dir1:number = this.remain4way.indexOf(1);
							const dir2:number = this.remain4way.findIndex((rem:number,dir:number)=>rem==1 && dir !== dir1);
							const mustDraw1:boolean = this.isDeadEnd(dir2,1) && !this.hasBridge(dir1);
							const mustDraw2:boolean = this.isDeadEnd(dir1,1) && !this.hasBridge(dir2);
							const count = Number(mustDraw1) + Number(mustDraw2);
							switch(count){
								case 2:
									//行き止まり0以外全方向
									return hc.DefaultNumLogics.rc1332[this.remain4way.indexOf(0)];
								case 1:
									//2の方向＋手の引かれていない1の方向
									return [hbc.drawWhere(dir => this.canAdd(dir,2) || (dir === dir1 && mustDraw1) || (dir === dir2 && mustDraw2)),hbc.resultCode.rc1331];
								default: //case 0
									//2の方向のみ
									return hc.DefaultNumLogics.rc13112[this.remain4way.indexOf(hbc.maxBridges)];
							}
						}else{
							//2の方向のみ
							return hc.DefaultNumLogics.rc13111[this.remain4way.indexOf(hbc.maxBridges)];
						}
					case 1:
						if(isEndSurCount[0]==1 && isEndSurCount[1]==1){
							switch(isEndSurCount[2]){
								case 2:
									//行き止まり2両方
									return [this.drawOnDoubleCapacity(),hbc.resultCode.rc1322];
								case 1:
									//行き止まりではない2の方向
									return hc.DefaultNumLogics.rc1321[Directions.findIndex(dir => this.canAdd(dir,2) && this.isExitAfter(dir,2))];
								default:
									return hc.DefaultNumLogics.result000.rc00031;
							}
						}else{
							return hc.DefaultNumLogics.result000.rc00032;
						}
					default:
						return hc.DefaultNumLogics.result000.rc00033;
				}
			default:
				switch(isEndSurCount[1]){
					case 4:
						const tempResult = hbc.drawWhere(dir => !this.hasBridge(dir));
						const countNoHandsDir = tempResult.reduce((a, b) => a + b, 0);
						switch(countNoHandsDir){
							case 4:
								return hc.DefaultNumLogics.rc9321;
							case 3:
							case 2:
								return [tempResult,hbc.resultCode.rc1325];
							case 1:
								return [tempResult,hbc.resultCode.rc1324];
							default:
								return hc.DefaultNumLogics.result000.rc00034;
						}
					case 3:
						const targetDir = Directions.findIndex(dir => !this.hasBridge(dir) && this.isExitAfter(dir,1));
						if(targetDir >= 0){
							return hc.DefaultNumLogics.rc1323[targetDir];	//3方向行き止まり1
						}else{
							return hc.DefaultNumLogics.result000.rc00035;
						}
					default:
						return hc.DefaultNumLogics.result000.rc00036;
				}
		}
	}
	private logic2(remain0count:number,remain1count:number,isEndSurCount:number[]):DefResult{
		switch(remain0count){
			case 2:
				if(isEndSurCount[0] === 2){
					if(remain1count == 1){
						if(isEndSurCount[2] == 1 && this.remain4way.some((limit,dir) => limit === 1 && !this.hasBridge(dir))){
							return [hbc.drawWhere(dir => !this.isDeadEnd(dir,0)),hbc.resultCode.rc1231]
						}else{
							return hc.DefaultNumLogics.rc12112[this.remain4way.indexOf(hbc.maxBridges)];
						}
					}else{
						switch(isEndSurCount[2]) {
							case 1:
								return hc.DefaultNumLogics.rc1222[this.isEndSur.findIndex(val => !val[0] && !val[2])];
							case 2:
								return [hbc.drawWhere(dir => this.isDeadEnd(dir,2)),hbc.resultCode.rc1223];
							default:
								return hc.DefaultNumLogics.result000.rc00021;
						}
					}
				}else{
					if(remain1count === 1){
						return hc.DefaultNumLogics.rc12111[this.remain4way.indexOf(hbc.maxBridges)];
					}else{
						return hc.DefaultNumLogics.result000.rc00022;
					}
				}
			case 1:
				if(isEndSurCount[0] === 1){
					switch(isEndSurCount[1]){
						case 3:
							const tempResult1 = hbc.drawWhere(dir => !this.hasBridge(dir) && !this.isDeadEnd(dir,0));
							const countNoHandsDir = tempResult1.reduce((a, b) => a + b, 0);
							switch(countNoHandsDir){
								case 3:
									return hc.DefaultNumLogics.rc9221;
								case 2:
									return [tempResult1,hbc.resultCode.rc1225];
								case 1:
									return [tempResult1,hbc.resultCode.rc1224];
								default://case 0
									 return hc.DefaultNumLogics.result000.rc00023;
							}
						case 2:
							const targetDir:number = this.findNewExit();
							if(targetDir >= 0){
								return hc.DefaultNumLogics.rc1221[targetDir];
							}else{
								return hc.DefaultNumLogics.result000.rc00024;
							}
						default:
							return hc.DefaultNumLogics.result000.rc00025;
					}
				}else{
					return hc.DefaultNumLogics.result000.rc00026;
				}
			default:
				switch(isEndSurCount[1]){
					case 4: //1111
						return !this.hasAnyBridge()
							? hc.DefaultNumLogics.rc9222
							: hc.DefaultNumLogics.result000.rc00027;
					case 3:
						// 4方向の上限がすべて1の場合、行き止まりでない側にも既存橋があり得る。
						// 既存橋が出口になれば、残り2本を他の2方向に配っても孤立しない。
						if(this.hasAnyBridge()){
							return hc.DefaultNumLogics.result000.rc00028;
						}
						return hc.DefaultNumLogics.rc1226[this.isEndSur.findIndex(arr => !arr[1])];
					default:
						return hc.DefaultNumLogics.result000.rc00029;
				}
		}
	}
	private logic1(remain0count:number,isEndSurCount:number[]):DefResult{
		switch(remain0count){
			case 3:
				return hc.DefaultNumLogics.rc1101[Directions.findIndex(dir => this.canAdd(dir))];
			case 2:
				if(isEndSurCount[0] == 2){
					switch(isEndSurCount[1]){
						case 1:
							const targetDir = this.findNewExit();
							if(targetDir >= 0){
								return hc.DefaultNumLogics.rc1123[targetDir];
							}else{
								return hc.DefaultNumLogics.result000.rc00011;
							}
						case 2:
							const tempResult2 = hbc.drawWhere(dir => !this.hasBridge(dir) && this.isDeadEnd(dir,1));
							const countFlg = tempResult2.reduce((a, b) => a + b, 0);
							switch(countFlg){
								case 2:
									return hc.DefaultNumLogics.rc9121;
								case 1:
									return [tempResult2,hbc.resultCode.rc1124];
								default:	//case 0
									return hc.DefaultNumLogics.result000.rc00012;
							}
						default:
							return hc.DefaultNumLogics.result000.rc00013;
					}
				}else{
					return hc.DefaultNumLogics.result000.rc00014;
				}
			case 1:
				if(isEndSurCount[0] == 1){
					// 残り1本を別方向に引いた後も、追加なしで外へ通じる既存橋だけが出口になる。
					const hasExit = this.hasExistingExit();
					switch(isEndSurCount[1]){
						case 3:
							if(hasExit){
								return hc.DefaultNumLogics.result000.rc00015;
							}else{
								return hc.DefaultNumLogics.rc9123;
							}
						case 2:
							if(hasExit){
								return hc.DefaultNumLogics.result000.rc00016;
							}else{
								return hc.DefaultNumLogics.rc1121[this.isEndSur.findIndex(val => !val[0] && !val[1])];
							}
						default:
							return hc.DefaultNumLogics.result000.rc00017;

					}
				}else{
					return hc.DefaultNumLogics.result000.rc00018;
				}
			default:
				switch(isEndSurCount[1]){
					case 3:
						if(!this.hasAnyBridge()){
							const tempResult = hbc.drawWhere(dir => !this.isDeadEnd(dir,1));
							return [tempResult,hbc.resultCode.rc1122];
						}else{
							return hc.DefaultNumLogics.result000.rc00019;
						}
					case 4:
						if(this.hasAnyBridge()){
							return hc.DefaultNumLogics.result000.rc000110;
						}else{
							return hc.DefaultNumLogics.rc9124;
						}
					default:
						return hc.DefaultNumLogics.result000.rc000111;
				}
		}
	}

	/** area とその次の方向を一組として、この側に最低1本必要かを調べる。 */
	public checkMin1(area:number):hbc.MinBridge{
		const next = hbc.next[area];
		if(this.hasBridge(area) || this.hasBridge(next)) return hbc.minBridge.drawn;
		if(this.isWhite() || !this.canAdd(area) || !this.canAdd(next)){
			return hbc.minBridge.none;
		}

		const opposite = hbc.opposite[area], previous = hbc.previous[area];
		const minimum = this.remainSelf - this.remain4way[opposite] - this.remain4way[previous];
		// 残り1・2本でも、反対側だけでは足りなければ連鎖の末端になる。
		if(minimum > 0) return hbc.minBridge.required;
		if(this.remainSelf <= hbc.maxBridges) return hbc.minBridge.none;

		// 反対側だけで本数を満たすと、両方が行き止まりになって孤立する場合。
		const end1 = this.isEndSur[opposite].findIndex(Boolean);
		const end2 = this.isEndSur[previous].findIndex(Boolean);
		if(end1 + end2 === this.remainSelf) return hbc.minBridge.required;

		// 連鎖を追う条件には、調査対象の2方向のうち小さい方の上限を使う。
		const minLimit = Math.min(this.remain4way[area],this.remain4way[next]);
		return minimum + minLimit > 0 ? hbc.minBridge.chain : hbc.minBridge.none;
	}

	/**
	 * 最低一方向のエリアを渡し、最低引き本数を返す。
	 * @param min1area 最低一本の方向
	 * @returns 本数配列
	 */
	public getExecMin1result(area:number):N4way{
		let areaRemain:number = this.remainSelf - Math.max(this.remain4way[area],this.remain4way[hbc.next[area]]);
		const result:MutableN4way = [...hbc.default4way.all0];
		result[hbc.opposite[area]] = Math.max(0, areaRemain - this.remain4way[hbc.previous[area]]);
		result[hbc.previous[area]] = Math.max(0, areaRemain - this.remain4way[hbc.opposite[area]]);
		return hbc.draws[hbc.drawIndex(result)] ?? result;
	}
}
