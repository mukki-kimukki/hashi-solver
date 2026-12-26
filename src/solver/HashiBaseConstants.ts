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
        /**変化なし */
        rc000:"000",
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
        rc001:"001",
        rc002:"002",
        rc010:"010",
        rc020:"020",
        rc091:"091",
        rc092:"092",
        rc093:"093",
        rc9H0:"9H0",
        rc1H00:"1H00",
        rc1H01:"1H01",
        rc1H02:"1H02",
        rc1H03:"1H03",
        rc1H05:"1H05",
        rc1H06:"1H06",
        rc1H04:"1H04",
        /** 数字手筋 */
        rc1101:"1101",
        rc1121:"1121",
        rc1122:"1122",
        rc1123:"1123",
        rc1124:"1124",
        rc1211:"1211",
        rc12111:"12111",
        rc12112:"12112",
        rc1221:"1221",
        rc1222:"1222",
        rc1223:"1223",
        rc1224:"1224",
        rc1225:"1225",
        rc1226:"1226",
        rc1231:"1231",
        rc1301:"1301",
        rc1311:"1311",
        rc13111:"13111",
        rc13112:"13112",
        rc1321:"1321",
        rc1322:"1322",
        rc1323:"1323",
        rc1324:"1324",
        rc1325:"1325",
        rc1331:"1331",
        rc1332:"1332",
        rc1411:"1411",
        rc1412:"1412",
        rc1421:"1421",
        rc1422:"1422",
        rc1423:"1423",
        rc1424:"1424",
        rc1431:"1431",
        rc1432:"1432",
        rc1501:"1501",
        rc1511:"1511",
        rc15111:"15111",
        rc15112:"15112",
        rc1521:"1521",
        rc1522:"1522",
        rc1531:"1531",
        rc1532:"1532",
        rc1611:"1611",
        rc1621:"1621",
        rc1622:"1622",
        rc1631:"1631",
        rc1701:"1701",
        /** 盤面と仮定 */
        rc1C00:"1C00",
        rc1C01:"1C01",
        rc1C02:"1C02",
        rc1C10:"1C10",
        rc1C11:"1C11",
        rc1C12:"1C12",
        rc1C20:"1C20",
        rc1C21:"1C21",
        rc1C22:"1C22",
        rc1C30:"1C30",
        rc1C31:"1C31",
        rc1C32:"1C32",
        rc1C40:"1C40",
        rc1C41:"1C41",
        rc1C42:"1C42",
        rc1C50:"1C50",
        rc1C51:"1C51",
        rc1C52:"1C52",
        rc1C60:"1C60",
        rc1C61:"1C61",
        rc1C62:"1C62",
        rc1I00:"1I00",
        rc1I11:"1I11",
        rc1I12:"1I12",
        rc1I21:"1I21",
        rc1I31:"1I31",
        rc1I32:"1I32",
        rc1M00:"1M00",
        rc1W00:"1W00",
        rc1G00:"1G00",
        rc1G01:"1G01",
        rc1G02:"1G02",
        rc1G03:"1G03",
        rc1G04:"1G04",
        rc1G05:"1G05",
        rc1G06:"1G06",
        rc1G07:"1G07",
        rc1G08:"1G08",
        rc1G09:"1G09",
        rc1G10:"1G10",
        rc1G12:"1G12",
        rc1G13:"1G13",
        rc1G14:"1G14",
        rc1G11:"1G11",
        rc1T01:"1T01",
        rc1T02:"1T02",
        rc1T031:"1T031",
        rc1T032:"1T032",
        rc1T19:"1T19",
        rc1T1S:"1T1S",
        rc1T29:"1T29",
        rc1T2S:"1T2S",
        rc1T39:"1T39",
        rc1T41:"1T41",
        rc1T49:"1T49",
        rc1T4S:"1T4S",
        rc1B00:"1B00", // 難易度判定用の本数下限
        rc1X01:"1X01",
        /** 破綻 */
        rc901:"901",
        rc902:"902",
        rc903:"903",
        rc912:"912",
        rc9121:"9121",
        rc9123:"9123",
        rc9124:"9124",
        rc922:"922",
        rc9221:"9221",
        rc9222:"9222",
        rc9321:"9321",
        rc990:"990",
        /**URL取り込み */
        rcI00:"I00",
    } as const;
}

