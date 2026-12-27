import { HashiBaseConstants as hbc } from "./HashiBaseConstants";
import { Direction, N4way } from "../common/Types";
import { HashiBoard } from "./HashiBoard";
import { HashiConstants  as hc} from "./hashiConstants";
import { Num } from "./Num";
import { ResultLog } from "./ResultLog";
export class HashiController{
    private hashiBoard:HashiBoard;
    private solveTime:number;

    constructor(url?:string){
        this.solveTime=0;
        if(typeof(url) ==='undefined'){
            this.hashiBoard = new HashiBoard(hbc.defaultBoardSize, hbc.defaultBoardSize);
        }else{
            this.hashiBoard = new HashiBoard(url);
        }
    }

    public solve(maxdepth:number, allowZeroWhite = false, noLoop = false):void{
        console.log("start");
        const startTime = new Date().getTime();
        let result = this.hashiBoard.solve(maxdepth, {allowZeroWhite,noLoop});
        const endTime = new Date().getTime();
        this.solveTime = endTime -startTime;
        console.log("finished: " + (this.solveTime) + " ms");
        console.log(result);
        console.log(hc.resultDict.get(result));
        this.hashiBoard.getResultLogArr().forEach(log=>log.consoleLog());
        this.output(hbc.rootDepth);
            
    }

    private output(depth:number):void{
        let result = this.hashiBoard.getBoardNum(depth);
        let boardAbst = this.hashiBoard.getBoardAbst();
        let describe:string[][] = boardAbst.map((row) => row.map((val) => {
                if(val === hbc.emptyCell){
                    return  " ";
                }else{
                    return val === hbc.whiteHint ? "○" : String(val);
                }
            }));
        let hands4way:N4way;
        let line:string;
        result.forEach((row,y) => {
            row.forEach((num,x) => {
                if(boardAbst[y][x] !== hbc.emptyCell){
                    hands4way = num.getHands4way();
                    //横線描画
                    if(hands4way[Direction.right] > 0){
                        if(hands4way[Direction.right] === hbc.maxBridges){
                            line = "=";
                        }else{
                            line = "-";
                        }
                        for(let col = x + 1; col < boardAbst[y].length && boardAbst[y][col] === hbc.emptyCell; col++){
                            describe[y][col] = line;
                        }
                    }
                    //縦線描画
                    if(hands4way[Direction.down] > 0){
                        if(hands4way[Direction.down] === hbc.maxBridges){
                            line = "∥";
                        }else{
                            line = "|";
                        }
                        for(let row = y + 1; row < boardAbst.length && boardAbst[row][x] === hbc.emptyCell; row++){
                            describe[row][x] = line;
                        }
                    }
                }
            });
        });
        describe.forEach((row) => console.log(row.join('') + '\n'));
    }

    public getWidth():number{
        return this.hashiBoard.getWidth();
    }

    public getHeight():number{
        return this.hashiBoard.getHeight();
    }
    
    public getNumDict():Num[][]{
        return this.hashiBoard.getNumDict();
    }

    public getResultLog():ResultLog[]{
        return this.hashiBoard.getResultLogArr();
    }

    public getBoardAbst():number[][]{
        return this.hashiBoard.getBoardAbst();
    }
}