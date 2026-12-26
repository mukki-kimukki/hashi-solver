import { codes } from "./TechniqueRegistry";
import { CommonFunctions } from "../common/CommonFunctions";
import { Direction, Directions, FourWay, N4way } from "../common/Types";

export namespace HashiBaseConstants{
    export const noNumId = -1;
    export const emptyCell = 0;
    export const whiteHint = CommonFunctions.whiteHint;
    export const maxBridges = 2;
    export const maxHint = Directions.length * maxBridges;
    export const defaultBoardSize = 10;
    export const rootDepth = 0;
    export const firstTrialDepth = rootDepth + 1;
    /** 左・上・右・下の順。盤面と Canvas の y 座標は下向きが正。 */
    export const dirX = [-1, 0, 1, 0] as const;
    export const dirY = [0, -1, 0, 1] as const;
    export const horizontal = [Direction.left, Direction.right] as const;
    export const vertical = [Direction.up, Direction.down] as const;
    export const trialDirections = [Direction.left, Direction.up] as const;
    export const opposite = [Direction.right, Direction.down, Direction.left, Direction.up] as const;
    export const next = [Direction.up, Direction.right, Direction.down, Direction.left] as const;
    export const previous = [Direction.down, Direction.left, Direction.up, Direction.right] as const;
    /** 追加0・1・2本で行き止まりになるか。初期値は壁。 */
    export const wallEnd = [true, false, false] as const;
    export const minBridge = { none: 0, chain: 1, required: 2, drawn: 3 } as const;
    export type MinBridge = (typeof minBridge)[keyof typeof minBridge];

    export function byDirection<T>(value: (dir: Direction) => T): Readonly<FourWay<T>> {
        return Object.freeze(Directions.map(value) as FourWay<T>);
    }

    /** 左・上・右・下を3進数の下位桁から順に割り当て、0〜2本の全81通りを共有する。 */
    const radix = maxBridges + 1;
    const weights = byDirection(dir => radix ** dir);
    export const draws = Object.freeze(Array.from({ length: radix ** Directions.length }, (_, index) =>
        byDirection(dir => Math.floor(index / weights[dir]) % radix)
    ));

    export function drawIndex(counts: N4way): number {
        let index = 0;
        for (const dir of Directions) {
            const n = counts[dir];
            if (!Number.isInteger(n) || n < 0 || n > maxBridges) return -1;
            index += n * weights[dir];
        }
        return index;
    }

    /** 条件を満たす方向だけに1本ずつ追加する。 */
    export function drawWhere(required: (dir: Direction) => boolean): N4way {
        let index = 0;
        for (const dir of Directions) {
            if (required(dir)) index += weights[dir];
        }
        return draws[index];
    }

    export const default4way = {
        noId: byDirection(() => noNumId),
        all0: draws[0],
        all1: drawWhere(() => true),
        plus1: byDirection(dir => draws[weights[dir]]),
        minus1: byDirection(dir => byDirection(i => i === dir ? -1 : 0)),
        one0: byDirection(dir => drawWhere(i => i !== dir)),
    } as const;

    /** 盤面変更のないログと、片側・両端に記録する方向別のログ。 */
    export const logDraws = {
        unchanged: Object.freeze([default4way.all0]),
        plus1: byDirection(dir => Object.freeze([default4way.plus1[dir]])),
        minus1: byDirection(dir => Object.freeze([default4way.minus1[dir]])),
        blocked: byDirection(dir => Object.freeze([default4way.minus1[dir], default4way.minus1[opposite[dir]]])),
    } as const;

    export const noIds: readonly number[] = Object.freeze([]);
    export const resultKind = { unchanged: "0", draw: "1", contradiction: "9" } as const;
    export const resultCode = {
        ...codes,
        // 数字手筋が進まなかった場合の内部診断コード
        rc00011:"00011",
        rc00012:"00012",
        rc00013:"00013",
        rc00014:"00014",
        rc00015:"00015",
        rc00016:"00016",
        rc00017:"00017",
        rc00018:"00018",
        rc00019:"00019",
        rc000110:"000110",
        rc000111:"000111",
        rc00021:"00021",
        rc00022:"00022",
        rc00023:"00023",
        rc00024:"00024",
        rc00025:"00025",
        rc00026:"00026",
        rc00027:"00027",
        rc00028:"00028",
        rc00029:"00029",
        rc00031:"00031",
        rc00032:"00032",
        rc00033:"00033",
        rc00034:"00034",
        rc00035:"00035",
        rc00036:"00036",
        rc00041:"00041",
        rc00042:"00042",
        rc00043:"00043",
        rc00044:"00044",
        rc00045:"00045",
        rc00046:"00046",
        rc00051:"00051",
        rc00052:"00052",
        rc00053:"00053",
        rc00061:"00061",
        /** 判定と終了 */
        rc0000:"0000",
    } as const;
}

