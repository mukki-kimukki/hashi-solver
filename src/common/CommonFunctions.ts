export class BoardInputError extends Error {}

export namespace CommonFunctions {
    // 盤面配列と描画用Canvasを確保する前に、細長い盤面と総面積の両方を制限する。
    const maxSide = 256;
    const maxCells = 10_000;
    const urlRadix = 36;
    // 1文字の基数36の値とは重ならない白丸の識別子。橋の必要本数ではない。
    export const whiteHint = urlRadix;
    // g〜z は空白マスの連続数 1〜20 を表す。
    const skipOffset = parseInt("g", urlRadix) - 1;
    const emptyHint = -1;

    export function decodeUrl(url: string): number[][] {
        return decodeBoard(url, emptyHint).cells;
    }

    type BoardData = { width: number; height: number; cells: number[][]; count: number };

    /** ソルバーは空白を0、従来の decodeUrl は -1 で受け取る。 */
    export function decodeBoard(url: string, empty: number): BoardData;
    export function decodeBoard(url: string, empty: number, noId: number): BoardData & { ids: number[][] };
    export function decodeBoard(url: string, empty: number, noId?: number) {
        const parts = url.trim().replace(/\/$/, "").split("/");
        const [w,h,code] = parts.slice(-3);
        // puzz.link 等の ?hashi/、hashi/、幅/高さ/盤面を受け付ける。
        const prefix = parts.slice(0,-3).join("/");
        if (parts.length < 3 || (prefix && !/(?:^|[/?])hashi(?:kake)?(?:\/v:)?$/i.test(prefix)) || !code)
            throw new BoardInputError("橋をかけろのURLを確認してください。");
        if (![w,h].every(s => /^[1-9]\d*$/.test(s)))
            throw new BoardInputError("盤面の幅と高さは正の整数で指定してください。");
        const width = Number(w), height = Number(h), size = width * height;
        if (width > maxSide || height > maxSide || size > maxCells)
            throw new BoardInputError(`盤面は縦横各${maxSide}マス以内、合計${maxCells}マス以内で指定してください。`);

        const grid = (value: number) => Array.from({ length: height }, () => Array<number>(width).fill(value));
        const cells = grid(empty);
        const ids = noId === undefined ? undefined : grid(noId);
        let pos = 0, count = 0;
        for (const c of code) {
            // 数字0は空きマスと衝突する。ヒントも空白も、配列に書き込む前に範囲を確認する。
            const value = c === "." ? whiteHint : parseInt(c, urlRadix);
            if (!Number.isInteger(value) || value < 1 || (value > 8 && value <= skipOffset))
                throw new BoardInputError("ヒントは1〜8または白丸（.）、空白はg〜zで指定してください。");
            const skip = value !== whiteHint && value > skipOffset;
            const span = skip ? value - skipOffset : 1;
            if (pos + span > size) throw new BoardInputError("盤面データが指定サイズを超えています。");
            if (!skip) {
                const y = Math.floor(pos / width), x = pos % width;
                cells[y][x] = value;
                if (ids) ids[y][x] = count;
                count++;
            }
            pos += span;
        }
        if (pos < size) throw new BoardInputError("盤面データが指定サイズに足りません。");
        if (!count) throw new BoardInputError("盤面に数字または白丸が必要です。");
        return { width, height, cells, ids, count };
    }
}
