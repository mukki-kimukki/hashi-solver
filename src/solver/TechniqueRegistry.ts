import { Level, type ABKind } from "./TechniqueStages";

interface Definition {
    label: string;
    log?: string | true; // true は表示名と共通、省略時は旧ログに登録しない
    localLevel?: typeof Level.capacity | typeof Level.local;
    // 既存橋の先への通知か、追加した場合の行き止まりかを区別する。
    endNotice?: "existing" | "additional" | "oddChain";
    chain?: "bridge" | "gate";
    advanced?: "cycle" | "detour" | "reserve";
}

// 数字手筋の「残り」は、手を適用する直前の必要本数。
const definitions = {
    "000": { label: "変化なし", log: true },
    "001": { label: "チェック済み", log: true },
    "002": { label: "残り0本", log: true },
    "010": { label: "完解", log: "正常終了" },
    "020": { label: "仮定成功", log: true },
    "091": { label: "未解答（引き残り）", log: true },
    "092": { label: "未解答（孤立）", log: true },
    "093": { label: "複数解あり", log: true },

    "9H1": { label: "矛盾・全体接続に必要な2辺が交差", log: true },
    "9H2": { label: "矛盾・必要な橋が既にある橋と交差", log: true },
    "1V01": { label: "ループ禁止で新しい経路を除外", log: true },
    "9V0": { label: "矛盾・橋がループを作る", log: true },
    "9H0": { label: "矛盾・白ヒントを含む盤面に解がない", log: true },

    "1H00": { label: "数字の残り本数から確定", log: true },
    "1H01": { label: "交差する橋を禁止", log: true },
    "1H02": { label: "全体をつなぐ唯一の経路", log: true },
    "1H03": { label: "候補を比較して共通する本数を確定", log: true },
    "1H05": { label: "残り本数から上限を1本に限定" },
    "1H06": { label: "先読みで2本目を禁止" },
    "1H04": { label: "孤立する白丸間の橋を禁止", log: true },

    "1101": { label: "残り1・引けるのは1方向", log: "1-壁*3", localLevel: Level.capacity },
    "1121": { label: "残り1・2方向が行き止まり", log: "1-孤立1*3", localLevel: Level.local },
    "1122": { label: "残り1・3方向が行き止まり", log: "1-壁*1+孤立1*2", localLevel: Level.local },
    "1123": { label: "残り1・行き止まりを避ける", log: "1-壁*2+孤立1*1", localLevel: Level.local },
    "1124": { label: "残り1・未接続の側へ", log: "1-壁*2+孤立1*1+1引き孤立1*1", localLevel: Level.local },

    "1211": { label: "残り2・2本引ける側へ", log: "2-0*2+1隣接*1", localLevel: Level.capacity },
    "12111": { label: "残り2・2本引ける側へ", localLevel: Level.capacity },
    "12112": { label: "残り2・2本引ける側へ", localLevel: Level.capacity },
    "1221": { label: "残り2・2方向が行き止まり", log: "2-壁*1+孤立1*2", localLevel: Level.local },
    "1222": { label: "残り2・2本で孤立するのを回避", log: "2-壁*2+孤立2*1", localLevel: Level.local },
    "1223": { label: "残り2・両側に1本ずつ", log: "2-壁*2+孤立2*2", localLevel: Level.local },
    "1224": { label: "残り2・未接続の側へ", localLevel: Level.local },
    "1225": { label: "残り2・未接続の2方向へ", localLevel: Level.local },
    "1226": { label: "残り2・3方向が行き止まり", localLevel: Level.local },
    "1231": { label: "残り2・孤立を避けて両側へ", log: "2-壁*2+1隣接*1+孤立2*1", localLevel: Level.local },

    "1301": { label: "残り3・2方向に1本ずつ", log: "3-壁*2", localLevel: Level.capacity },
    "1311": { label: "残り3・2本引ける側へ", log: "3-0*1+1隣接*2", localLevel: Level.capacity },
    "13111": { label: "残り3・2本引ける側へ", localLevel: Level.capacity },
    "13112": { label: "残り3・2本引ける側へ", localLevel: Level.capacity },
    "1321": { label: "残り3・行き止まりを避ける", log: "3-壁*1+孤立1隣接*1+孤立2*1", localLevel: Level.local },
    "1322": { label: "残り3・2本引ける両側へ", log: "3-壁*1+孤立1隣接*1+孤立2*2", localLevel: Level.local },
    "1323": { label: "残り3・3方向が行き止まり", log: "3-孤立1*3", localLevel: Level.local },
    "1324": { label: "残り3・未接続の側へ", localLevel: Level.local },
    "1325": { label: "残り3・未接続の各方向へ", localLevel: Level.local },
    "1331": { label: "残り3・孤立を避けて2方向へ", log: "3-壁*1+孤立1隣接*2+孤立2*1", localLevel: Level.local },
    "1332": { label: "残り3・3方向に1本ずつ", localLevel: Level.local },

    "1411": { label: "残り4・2本引ける両側へ", log: "4-0*1+1隣接*1", localLevel: Level.capacity },
    "1412": { label: "残り4・上限から必須の橋を引く", log: "4-1隣接*3", localLevel: Level.local },
    "1421": { label: "残り4・行き止まりを避ける", log: "4-壁*1+孤立2*2", localLevel: Level.local },
    "1422": { label: "残り4・3方向に1本ずつ", log: "4-壁*1+孤立2*3", localLevel: Level.local },
    "1423": { label: "残り4・出口を確保", log: "4-孤立1*2+孤立2*1", localLevel: Level.local },
    "1424": { label: "残り4・2本引ける両側へ", log: "4-孤立1*2+孤立2*2", localLevel: Level.local },
    "1431": { label: "残り4・孤立を避けて3方向へ", log: "4-1隣接+1+孤立2*2", localLevel: Level.local },
    "1432": { label: "残り4・孤立を避けて接続", localLevel: Level.local },

    "1501": { label: "残り5・3方向に1本ずつ", log: "5-0*1", localLevel: Level.capacity },
    "1511": { label: "残り5・2本引ける両側へ", log: "5-1隣接*2", localLevel: Level.capacity },
    "15111": { label: "残り5・2本引ける両側へ", localLevel: Level.capacity },
    "15112": { label: "残り5・2本引ける両側へ", localLevel: Level.capacity },
    "1521": { label: "残り5・出口を確保", log: "5-孤立1+孤立2*2", localLevel: Level.local },
    "1522": { label: "残り5・孤立を避けて3方向へ", log: "5-孤立1+孤立2*3", localLevel: Level.local },
    "1531": { label: "残り5・本数と孤立から確定", log: "5-1隣接*1+孤立1隣接*1+孤立2*2", localLevel: Level.local },
    "1532": { label: "残り5・行き止まりから確定", log: "5-孤立1隣接*2+孤立2*2", localLevel: Level.local },

    "1611": { label: "残り6・2本引ける3方向へ", log: "6-1隣接*1", localLevel: Level.capacity },
    "1621": { label: "残り6・3方向が行き止まり", log: "6-孤立2*3", localLevel: Level.local },
    "1622": { label: "残り6・全方向に1本ずつ", log: "6-孤立2*4", localLevel: Level.local },
    "1631": { label: "残り6・孤立を避けて全方向へ", log: "6-1隣接*1+孤立2*3", localLevel: Level.local },

    "1701": { label: "残り7・全方向に1本ずつ", log: "7-デフォルト", localLevel: Level.capacity },

    "1C00": { label: "市松塗りで橋を追加", log: true },
    "1C01": { label: "市松塗りで追加を禁止", log: true },
    "1C02": { label: "市松塗りで上限を1本に限定", log: true },
    "1C10": { label: "島の塗り分けで橋を追加", log: true },
    "1C11": { label: "島の塗り分けで追加を禁止", log: true },
    "1C12": { label: "島の塗り分けで上限を1本に限定", log: true },
    "1C20": { label: "基本AB原理で橋を追加", log: true },
    "1C21": { label: "基本AB原理で追加を禁止", log: true },
    "1C22": { label: "基本AB原理で上限を1本に限定", log: true },
    "1C30": { label: "拡張AB原理で橋を追加", log: true },
    "1C31": { label: "拡張AB原理で追加を禁止", log: true },
    "1C32": { label: "拡張AB原理で上限を1本に限定", log: true },
    "1C40": { label: "局所AB原理で橋を追加", log: true },
    "1C41": { label: "局所AB原理で追加を禁止", log: true },
    "1C42": { label: "局所AB原理で上限を1本に限定", log: true },
    "1C50": { label: "広域AB原理で橋を追加", log: true },
    "1C51": { label: "広域AB原理で追加を禁止", log: true },
    "1C52": { label: "広域AB原理で上限を1本に限定", log: true },
    "1C60": { label: "AB原理の交差連鎖で橋を追加", log: true },
    "1C61": { label: "AB原理の交差連鎖で追加を禁止", log: true },
    "1C62": { label: "AB原理の交差連鎖で上限を1本に限定", log: true },

    "1I00": { label: "島の出口を限定", log: "島の出口限定" },
    "1I11": { label: "島の出口が1つ", endNotice: "existing" },
    "1I12": { label: "島の行き止まりを隣に反映", endNotice: "additional" },
    "1I21": { label: "島の2つの出口で孤立を回避", endNotice: "additional" },
    "1I31": { label: "奇数連鎖の行き止まり", log: true, endNotice: "oddChain" },
    "1I32": { label: "偶数連鎖の孤立回避", log: true },

    "1M00": { label: "最低本数の連鎖", log: "最低本数チェイン" },

    "1W00": { label: "壁際はさみうち", log: true },

    "1G00": { label: "基本切断辺", log: true },
    "1G01": { label: "拡張切断辺", log: true, chain: "bridge" },
    "1G02": { label: "入口の使い切りで行き止まり", log: true, chain: "gate", endNotice: "additional" },
    "1G03": { label: "2辺カットの偶奇で橋を追加", log: true },
    "1G15": { label: "2辺カットの偶奇と出口の使い切り禁止", log: true },
    "1G18": { label: "3辺カットの領域の出口本数制限", log: true },
    "1G17": { label: "島内消費を差し引く全域木の本数制限", log: true, advanced: "reserve" },
    "1G04": { label: "全域木の本数制限", log: true },
    "1G05": { label: "1辺カットの偶奇で1本に確定", log: true },
    "1G06": { label: "1辺カットの偶奇で2本に確定", log: true },
    "1G07": { label: "複数の出口を使い切る橋を禁止", log: true },
    "1G08": { label: "交差による全域木の辺数制限", log: true },
    "1G09": { label: "交差と閉路による全域木の辺数制限", log: true, advanced: "cycle" },
    "1G10": { label: "接続経路の本数制限で橋を追加", log: true },
    "1G12": { label: "単一出口領域の内部切断辺を確定", log: true },
    "1G13": { label: "単一出口領域で腕の使い切りを禁止", log: true },
    "1G16": { label: "単一ループの接続経路の本数制限", log: true },
    "1G21": { label: "経路を引き継いで橋を追加", log: true },
    "1G22": { label: "経路を引き継いで使い切りを禁止", log: true },
    "1G19": { label: "目標の島まで延伸するため橋を追加", log: true },
    "1G20": { label: "目標の島まで延伸するため使い切りを禁止", log: true },
    "1G14": { label: "迂回経路の本数制限で橋を追加", log: true, chain: "bridge", advanced: "detour" },
    "1G11": { label: "接続経路の本数制限で追加を禁止", log: true },

    "1T01": { label: "引かないと仮定", log: "0本仮定" },
    "1T02": { label: "橋を引くと仮定", log: "線引き仮定" },
    "1T031": { label: "行き止まりから1方向に限定", log: "引き切り行き止まり仮定残り1方向" },
    "1T032": { label: "引き切ると行き止まり", log: "引き切り行き止まり仮定" },
    "1T19": { label: "仮定で1本追加" },
    "1T1S": { label: "追加しないと仮定" },
    "1T29": { label: "仮定で橋を禁止" },
    "1T2S": { label: "1本引くと仮定" },
    "1T39": { label: "多段仮定で1本追加" },
    "1T41": { label: "仮定で行き止まりを確定", endNotice: "additional" },
    "1T49": { label: "行き止まりの仮定で1本追加" },
    "1T4S": { label: "追加する方向を限定して仮定" },

    "1B00": { label: "本数の下限から確定", localLevel: Level.capacity },

    "1X01": { label: "使い切り", log: true, localLevel: Level.capacity },

    "901": { label: "矛盾・本数が合わない", log: "破綻（本数不正）" },
    "902": { label: "矛盾・島が孤立", log: "破綻（孤立）-引き未完了" },
    "903": { label: "矛盾・全島がつながらない", log: "破綻（孤立）-引き終了" },
    "912": { label: "矛盾・残り1で孤立", log: "破綻（孤立）-残り本数1手筋" },
    "9121": { label: "矛盾・残り1で孤立" },
    "9123": { label: "矛盾・残り1で孤立" },
    "9124": { label: "矛盾・残り1で孤立" },
    "922": { label: "矛盾・残り2で孤立", log: "破綻（孤立）-残り本数2手筋" },
    "9221": { label: "矛盾・残り2で孤立" },
    "9222": { label: "矛盾・残り2で孤立" },
    "9321": { label: "矛盾・残り3で孤立" },
    "990": { label: "矛盾・合計本数が不正", log: "合計本数不正" },

    "I00": { label: "初期盤面" },
} satisfies Record<string, Definition>;

type Code = keyof typeof definitions;
// 履歴の文字列と従来の rcXXX 定数を必ず一致させる。
export const codes = Object.fromEntries(Object.keys(definitions).map(id => ["rc" + id, id])) as {
    readonly [K in Code as `rc${K}`]: K
};

const byCode = new Map<string, Definition>(Object.entries(definitions));
export function technique(code: string) {
    return byCode.get(code);
}

export const logNames = new Map<string, string>();
for (const [id, def] of byCode) {
    if (def.log !== undefined) logNames.set(id, def.log === true ? def.label : def.log);
}

// 色別収支による結論は、追加・禁止・上限1本の順。
export const balanceCodes = {
    boardBalance: [codes.rc1C00, codes.rc1C01, codes.rc1C02],
    islandBalance: [codes.rc1C10, codes.rc1C11, codes.rc1C12],
    basicAB: [codes.rc1C20, codes.rc1C21, codes.rc1C22],
    extendedAB: [codes.rc1C30, codes.rc1C31, codes.rc1C32],
    localAB: [codes.rc1C40, codes.rc1C41, codes.rc1C42],
    wideAB: [codes.rc1C50, codes.rc1C51, codes.rc1C52],
    crossingChain: [codes.rc1C60, codes.rc1C61, codes.rc1C62],
} as const satisfies Record<ABKind | "boardBalance" | "islandBalance", readonly [Code, Code, Code]>;
