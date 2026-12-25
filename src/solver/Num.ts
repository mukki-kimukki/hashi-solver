import { HashiConstants as hc } from "./HashiConstants";
import {HashiBaseConstants as hbc} from "./HashiBaseConstants";
import {Address, DefResult, Directions, MutableN4way, N4way, NumResult} from "../common/Types";
export class Num {

	private id:number;
	private originalNumber:number;
	private depth:number;
	private parentIslandId:number;
	private address:Address;
	private surNumId:MutableN4way = [...hbc.default4way.noId];
	private hands4way:MutableN4way = [...hbc.default4way.all0];

	//自身の残り引き本数
	private remainSelf:number;				

	//周囲の残り引き本数：初期化時に壁だった場合を初期値とすると0
	private remain4way:MutableN4way = [...hbc.default4way.all0];


	//周囲が行き止まり（行き止まり予備軍）かどうか
	private isEndSur:boolean[][] = Directions.map(() => [...hbc.wallEnd]);

	private isLogicChecked:boolean = false;	//手筋チェック済フラグ：無駄な検証をスキップ

	public constructor(depth:number, y:number, x:number, board:number[][], idMap:number[][], id:number)
	public constructor(depth:number,originalNum:Num)
	
	public constructor(depth:number,y:number|Num, x?:number, board?:number[][], idMap?:number[][], id?:number) {
		if(typeof y === 'number' && typeof x === 'number' && typeof board !== 'undefined' && typeof idMap !== 'undefined' && typeof id !== 'undefined'){
			this.id = id;
			this.depth = depth;
			this.parentIslandId = id;
			this.address = {x:x,y:y};
			this.originalNumber = board[y][x];
			this.remainSelf = board[y][x];
	
			for(const dir of Directions){
				const dx = hbc.dirX[dir], dy = hbc.dirY[dir];
				let nx = x + dx, ny = y + dy;
				while(ny >= 0 && ny < board.length && nx >= 0 && nx < board[ny].length){
					const hint = board[ny][nx];
					if(hint > 0){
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
		}
	}

	public getId():number{
		return this.id;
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
		if(hon == 2){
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
	public checkLogics(execFlg : boolean):NumResult{
		if(this.isLogicChecked){
			return hc.defaultNumResults.checked;
		}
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
				this.isLogicChecked=true;
				return hc.defaultNumResults.remain0;
			}else{
				numberLogicResult = [this.remain4way.concat(),hbc.resultCode.rc1X01];	//全て腕を使い切るパターン
			}
		}else{
			let remain0count:number = this.remain4way.reduce((prev:number,rem:number)=>prev + Number(rem==0),0);
			let remain1count:number = this.remain4way.reduce((prev:number,rem:number)=>prev + Number(rem==1),0);
			const isEndSurCount = [0, 0, 0];
			for(let arr of this.isEndSur){
				isEndSurCount[0] += Number(arr[0]);
				isEndSurCount[1] += Number(arr[1]);
				isEndSurCount[2] += Number(arr[2]);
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

	/**　残り本数毎の手筋を別で保持
	 * @param
	 * @return [線の引き先方向ごとの本数,結果コード]
	 */
	private logic6(remain1count:number,isEndSurCount:number[]):DefResult{
		if(remain1count == 1){	//1隣接6
			//行き止まり2が3方向、かつ、残り1の方向にまだ線を引いていない場合は追加で引ける
			if(isEndSurCount[2] == 3 && this.hands4way[this.remain4way.findIndex((val:number)=>val==1)] == 0){
				return hc.DefaultNumLogics.rc1631;
			}else{
				return [hbc.default4way.one0[this.remain4way.findIndex((val:number) => val===1)],hbc.resultCode.rc1611];
			}
		}else{
			switch(isEndSurCount[2]){
				case 4:
					return hc.DefaultNumLogics.rc1622;
				case 3:
					// この方向に引かないと、ほかの3方向を2本ずつ使い切って孤立する。
					return [hbc.default4way.plus1[this.isEndSur.findIndex(val => !val[2])],hbc.resultCode.rc1621];
				default:
					return hc.DefaultNumLogics.result000.rc00061;
			}
		}
	}
	private drawOnDoubleCapacity():N4way{
		return this.remain4way.map(limit => Number(limit === hbc.maxBridges));
	}

	/** 四方に引けて、上限の合計が必要本数より1本だけ多い場合（1112・1122）。
	 * 上限1の方向を省くと、ほかはすべて上限まで引くことになる。
	 * このとき既存橋も含めて出口がなくなるなら、省いた方向も必須。
	 */
	private requiredWithOneSpare():N4way{
		return this.remain4way.map((limit, omitted) => {
			if(limit === hbc.maxBridges) return 1;
			const hasExit = this.remain4way.some((max, dir) => {
				const add = dir === omitted ? 0 : max;
				return this.hands4way[dir] + add > 0 && !this.isEndSur[dir][add];
			});
			return hasExit ? 0 : 1;
		});
	}

	private logic5(remain0count:number,remain1count:number,isEndSurCount:number[]):DefResult{
		if(remain0count == 1){
			return [hbc.default4way.one0[this.remain4way.findIndex(val => val === 0)],hbc.resultCode.rc1501];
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
								return [hbc.default4way.plus1[this.isEndSur.findIndex(val => !val[1] && !val[2])],hbc.resultCode.rc1521];
							case 3:
								return [hbc.default4way.one0[this.isEndSur.findIndex(val => val[1])],hbc.resultCode.rc1522];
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
				if(isEndSurCount[2] === 2 && isEndSurCount[0] === 1 && this.hands4way.findIndex((hon:number, i:number) => hon > 0 && !this.isEndSur[i][0]) < 0){
					return [hbc.default4way.one0[this.remain4way.findIndex((val :number) =>val === 0)],hbc.resultCode.rc1431];
				}else{
					return [this.drawOnDoubleCapacity(),hbc.resultCode.rc1411];
				}
			}else{
				if(isEndSurCount[0] === 1){
					switch(isEndSurCount[2]){
						case 2:
							let tempResult = this.isEndSur.map((val,i) => Number(!val[2] && !val[0] && this.hands4way[i] === 0));
							if(tempResult.findIndex((val) => val === 1) >= 0){
								return [tempResult,hbc.resultCode.rc1421];
							}else{
								return hc.DefaultNumLogics.result000.rc00041;
							}
						case 3:
							return [hbc.default4way.one0[this.isEndSur.findIndex(val => val[0])],hbc.resultCode.rc1422];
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
					const code = allDeadEnds && this.hands4way.some(hon => hon > 0) ? hbc.resultCode.rc1432 : hbc.resultCode.rc1412;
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
								return [hbc.default4way.plus1[this.isEndSur.findIndex(val => !val[1] && !val[2])],hbc.resultCode.rc1423];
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
				return [this.remain4way.map((hon:number) => Number(hon>0)),hbc.resultCode.rc1301];	//壁以外に一本ずつ
			case 1:
				switch(remain1count){	//残り1の数で分岐
					case 2:
						if(isEndSurCount[2] === 1 && isEndSurCount[0] === 1){
							const dir1:number = this.remain4way.findIndex((rem:number)=>rem==1);
							const dir2:number = this.remain4way.findIndex((rem:number,dir:number)=>rem==1 && dir !== dir1);
							const dir1flg:boolean = this.isEndSur[dir2][1] && this.hands4way[dir1] == 0;
							const dir2Flg:boolean = this.isEndSur[dir1][1] && this.hands4way[dir2] == 0;
							const count = Number(dir1flg) + Number(dir2Flg);
							switch(count){
								case 2:
									//行き止まり0以外全方向
									return [hbc.default4way.one0[this.remain4way.findIndex((hon:number) =>hon === 0)],hbc.resultCode.rc1332];
								case 1:
									//2の方向＋手の引かれていない1の方向
									return [this.remain4way.map((val:number,dir:number)=>Number(val === 2 || (dir === dir1 && dir1flg) || (dir === dir2 && dir2Flg))),hbc.resultCode.rc1331];
								default: //case 0
									//2の方向のみ
									return [hbc.default4way.plus1[this.remain4way.findIndex((val:number)=>val === 2)],hbc.resultCode.rc13112];
							}
						}else{
							//2の方向のみ
							return [hbc.default4way.plus1[this.remain4way.findIndex((val: number)=>val === 2)],hbc.resultCode.rc13111];
						}
					case 1:
						if(isEndSurCount[0]==1 && isEndSurCount[1]==1){
							switch(isEndSurCount[2]){
								case 2:
									//行き止まり2両方
									return [this.drawOnDoubleCapacity(),hbc.resultCode.rc1322];
								case 1:
									//行き止まりではない2の方向
									return [hbc.default4way.plus1[this.remain4way.findIndex((hon: number,dir: number)=>hon === 2 && !this.isEndSur[dir][2])],hbc.resultCode.rc1321];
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
						let countNoHandsDir:number=0;
						let tempResult:N4way = this.hands4way.map((hon:number)=>{
							countNoHandsDir += Number(hon===0);
							return Number(hon===0);
						});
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
						let targetDir:number = this.hands4way.findIndex((hon:number, dir:number) => !this.isEndSur[dir][1] && hon === 0);
						if(targetDir >= 0){
							return [hbc.default4way.plus1[targetDir],hbc.resultCode.rc1323];	//3方向行き止まり1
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
						if(isEndSurCount[2] == 1 && this.remain4way.findIndex((hon:number, dir:number) =>hon === 1 && this.hands4way[dir] === 0) >= 0){
							return [this.isEndSur.map((val) => Number(!val[0])),hbc.resultCode.rc1231]
						}else{
							return [hbc.default4way.plus1[this.remain4way.findIndex((val :number) => val == 2)],hbc.resultCode.rc12112];
						}
					}else{
						switch(isEndSurCount[2]) {
							case 1:
								return [hbc.default4way.plus1[this.isEndSur.findIndex(val => !val[0] && !val[2])],hbc.resultCode.rc1222];
							case 2:
								return [this.isEndSur.map((val) => Number(val[2])),hbc.resultCode.rc1223];
							default:
								return hc.DefaultNumLogics.result000.rc00021;
						}
					}
				}else{
					if(remain1count === 1){
						return [hbc.default4way.plus1[this.remain4way.findIndex((rem:number)=>rem === 2)],hbc.resultCode.rc12111];
					}else{
						return hc.DefaultNumLogics.result000.rc00022;
					}
				}
			case 1:
				if(isEndSurCount[0] === 1){
					switch(isEndSurCount[1]){
						case 3:
							let countNoHandsDir:number=0;
							let tempResult1:N4way = this.hands4way.map((hon:number, dir:number)=>{
								let flg:boolean = hon===0 && !this.isEndSur[dir][0];
								countNoHandsDir += Number(flg);
								return Number(flg);
							});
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
							const targetDir:number = this.isEndSur.findIndex((val,i) =>!val[0] && !val[1] && this.hands4way[i]==0);
							if(targetDir >= 0){
								return [hbc.default4way.plus1[targetDir],hbc.resultCode.rc1221];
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
						return this.hands4way.every(hon => hon === 0)
							? hc.DefaultNumLogics.rc9222
							: hc.DefaultNumLogics.result000.rc00027;
					case 3:
						//1112なので手が出ているとすれば1の方向のみ
						if(this.isEndSur.findIndex((arr,dir)=>arr[1] && this.hands4way[dir] > 0) >= 0){
							return hc.DefaultNumLogics.result000.rc00028;
						}else{
							///行き止まり1に手が出ていないので2の方向に逃がす
							return [hbc.default4way.plus1[this.isEndSur.findIndex(arr=>!arr[1])],hbc.resultCode.rc1226];
						}
					default:
						return hc.DefaultNumLogics.result000.rc00029;
				}
		}
	}
	private logic1(remain0count:number,isEndSurCount:number[]):DefResult{
		switch(remain0count){
			case 3:
				return [hbc.default4way.plus1[this.remain4way.findIndex((val :number) => val > 0)],hbc.resultCode.rc1101];
			case 2:
				if(isEndSurCount[0] == 2){
					switch(isEndSurCount[1]){
						case 1:
							const targetDir = this.isEndSur.findIndex((val,dir) => !val[0] && !val[1] && this.hands4way[dir] == 0);
							if(targetDir >= 0){
								return [hbc.default4way.plus1[targetDir],hbc.resultCode.rc1123];
							}else{
								return hc.DefaultNumLogics.result000.rc00011;
							}
						case 2:
							let countFlg:number=0;
							let tempResult2 = this.hands4way.map((hon:number, dir:number) =>{
								let flg:boolean = hon === 0 && this.isEndSur[dir][1];
								countFlg += Number(flg);
								return Number(flg);
							});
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
					switch(isEndSurCount[1]){
						case 3:
							if(this.hands4way.findIndex((hon:number) =>hon > 0) >= 0){
								return hc.DefaultNumLogics.result000.rc00015;
							}else{
								return hc.DefaultNumLogics.rc9123;
							}
						case 2:
							if(this.hands4way.findIndex((hon:number,dir:number) =>hon > 0 && !this.isEndSur[dir][0]) >= 0){
								return hc.DefaultNumLogics.result000.rc00016;
							}else{
								return [hbc.default4way.plus1[this.isEndSur.findIndex(val => !val[0] && !val[1])],hbc.resultCode.rc1121];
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
						let countNoHandsDir:number=0;
						let tempResult:N4way = this.hands4way.map((hon:number, dir:number)=>{
							countNoHandsDir += Number(hon===0);
							return Number(hon===0 && !this.isEndSur[dir][1]);
						});
						if(countNoHandsDir===4){
							return [tempResult,hbc.resultCode.rc1122];
						}else{
							return hc.DefaultNumLogics.result000.rc00019;
						}
					case 4:
						if(this.hands4way.findIndex((hon:number) =>hon > 0) >= 0){
							return hc.DefaultNumLogics.result000.rc000110;
						}else{
							return hc.DefaultNumLogics.rc9124;
						}
					default:
						return hc.DefaultNumLogics.result000.rc000111;
				}
		}
	}

	/**
	 * 最低1本引かれるかどうかを指定したエリアについて判定した結果を返す
	 * 3:既に一方向引き済　2:最低一方向 1:チェイン　0:なし
	 * 
	 */
	public checkMin1(i:number):number{
		//残り2本以上かつ調査対象エリアの引きがまだ0本かつ線を対象エリアの2方向に引くことができる
		if(this.remainSelf > 2 && this.hands4way[i] == 0 && this.hands4way[(i + 1) % 4] == 0 && this.remain4way[i] > 0 && this.remain4way[(i + 1) % 4] > 0 ){
			let min = this.remainSelf - this.remain4way[hbc.opposite[i]] - this.remain4way[(i + 3) % 4];
			//反対側エリア2方向から本数があふれて調査対象側に1本以上引かれるか
			if(min > 0){
				//最低一本
				return 2;
			}else{
				//findIndexで見つかった値は012の残り本数、複数が同時にtrueとなることはないので最初に見つかったものでOK
				let diffEndSurSum = this.remainSelf - this.isEndSur[hbc.opposite[i]].findIndex(val => val) - this.isEndSur[(i + 3) % 4].findIndex(val => val);	//remainSelf > 2　なので-1が入ると必ず>0
				//areaの2方向が0本であることは確認済みの分岐のため、areaの反対側が分断になるかを確認すればよい。
				if(diffEndSurSum == 0){
					//分断回避のため最低一本
					return 2;
				}else if(min + Math.min(this.remain4way[i],this.remain4way[(i + 1) % 4]) > 0){
					//斜めチェイン（判定先送り）
					return 1;
				}else{
					return 0;
				}
			}
		}else{
			if(this.hands4way[i] > 0 || this.hands4way[(i + 1) % 4] > 0){
				return 3;
			}else{
				return 0;

			}
		}
	}

	/**
	 * 最低一方向のエリアを渡し、最低引き本数を返す。
	 * @param min1area 最低一本の方向
	 * @returns 本数配列
	 */
	public getExecMin1result(area:number):N4way{
		let areaRemain:number = this.remainSelf - Math.max(this.remain4way[area],this.remain4way[(area+1)%4]);
		const result:MutableN4way = [...hbc.default4way.all0];
		result[hbc.opposite[area]] = areaRemain - this.remain4way[(area+3)%4];
		result[(area+3)%4] = areaRemain - this.remain4way[hbc.opposite[area]];
		return result;
	}
}
