import { UiConstants as uc } from "./UiConstants";

export class BoardControls {
    private readonly viewport = document.getElementById("viewport")!;
    private readonly board = document.getElementById("divCanvas")!;
    private readonly fit = document.getElementById("fit") as HTMLButtonElement;
    private readonly plus = document.getElementById("zoomIn") as HTMLButtonElement;
    private readonly minus = document.getElementById("zoomOut") as HTMLButtonElement;
    private readonly previous = document.getElementById("previous") as HTMLButtonElement;
    private readonly next = document.getElementById("next") as HTMLButtonElement;
    private readonly position = document.getElementById("position")!;
    private width = 0;
    private height = 0;
    private zoom = 100;

    constructor(move: (delta: number) => void) {
        const toggle = document.getElementById("toggleAxes")!;
        const axes = document.getElementById("boardAxes")!;
        const key = "hashi.showBoardAxes";
        function showAxes(visible: boolean) {
            toggle.setAttribute("aria-pressed", String(visible));
            axes.style.display = visible ? "" : "none";
        }
        try { showAxes(localStorage.getItem(key) !== "false"); }
        catch { showAxes(true); }
        toggle.onclick = () => {
            const visible = toggle.getAttribute("aria-pressed") !== "true";
            showAxes(visible);
            try { localStorage.setItem(key, String(visible)); }
            catch { /* 保存できない環境でも表示は切り替える。 */ }
        };
        this.previous.onclick = () => move(-1);
        this.next.onclick = () => move(1);
        this.plus.onclick = () => this.resize(this.zoom + 25);
        this.minus.onclick = () => this.resize(this.zoom - 25);
        this.fit.onclick = () => this.resize(100);
        // 仮定を開くと一時的にスクロールバーが出る。監視中に盤面を縮めると
        // 表示領域が再び変わるため、次の描画フレームでまとめて合わせる。
        let pendingResize = false;
        new ResizeObserver(() => {
            if (pendingResize) return;
            pendingResize = true;
            requestAnimationFrame(() => {
                pendingResize = false;
                this.resize(this.zoom);
            });
        }).observe(this.viewport);
    }

    load(width: number, height: number) {
        this.width = width ? (width + 1) * uc.gridSize : 0;
        this.height = (height + 1) * uc.gridSize;
        document.getElementById("boardSize")!.textContent = width ? width + " × " + height : "";
        document.getElementById("welcome")!.hidden = !!width;
        this.board.hidden = !width;
        this.fit.disabled = !width;
        this.minus.disabled = this.plus.disabled = !width;
        this.update("", -1, 0);
        this.resize(100);
    }

    private resize(percent: number) {
        if (!this.width) return;
        const v = this.viewport;
        const centerX = (v.scrollLeft + v.clientWidth / 2) / Math.max(1, v.scrollWidth);
        const centerY = (v.scrollTop + v.clientHeight / 2) / Math.max(1, v.scrollHeight);
        this.zoom = Math.max(50, Math.min(300, percent));
        const scale = Math.min(1.75, (v.clientWidth - 8) / this.width, (v.clientHeight - 8) / this.height) * this.zoom / 100;
        this.board.style.width = Math.floor(this.width * scale) + "px";
        this.board.style.height = Math.floor(this.height * scale) + "px";
        v.scrollLeft = v.scrollWidth * centerX - v.clientWidth / 2;
        v.scrollTop = v.scrollHeight * centerY - v.clientHeight / 2;
        this.fit.textContent = this.zoom + "%";
        this.minus.disabled = this.zoom <= 50;
        this.plus.disabled = this.zoom >= 300;
    }

    update(stage: string, index: number, total: number) {
        this.previous.disabled = index <= 0;
        this.next.disabled = index + 1 >= total;
        const number = document.createElement("b");
        number.textContent = index < 0 ? "—" : String(index + 1).padStart(2, "0");
        this.position.replaceChildren(stage ? stage + "・手順" : "手順", number, total ? "/ " + total : "");
    }
}
