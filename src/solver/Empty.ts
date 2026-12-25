import { Directions, MutableN4way, N4way } from "../common/Types";
import { HashiBaseConstants as hbc } from "./HashiBaseConstants";

export class Empty{
	private id4way:MutableN4way = [...hbc.default4way.noId];

	constructor(y:number,x:number,numIdMap:number[][]){
		for(const dir of Directions){
			const dx = hbc.dirX[dir], dy = hbc.dirY[dir];
			let nx = x + dx, ny = y + dy;
			while(ny >= 0 && ny < numIdMap.length && nx >= 0 && nx < numIdMap[ny].length){
				const id = numIdMap[ny][nx];
				if(id > hbc.noNumId){
					this.id4way[dir] = id;
					break;
				}
				nx += dx;
				ny += dy;
			}
		}
	}
	/**
	@returns [leftId,rightId]
	*/
    public getHorNumId():[number,number]{
        const [left, right] = hbc.horizontal;
        return [this.id4way[left],this.id4way[right]];
    }
	/**
	@returns [upId,downId]
	*/
    public getVerNumId():[number,number]{
        const [up, down] = hbc.vertical;
        return [this.id4way[up],this.id4way[down]];
    }


	public getSurNumId():N4way{
		return this.id4way;
	}
}