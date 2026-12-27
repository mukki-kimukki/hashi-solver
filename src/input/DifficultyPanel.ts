import { lineList, puzzleBreakdown } from "./ScoreDetails";
import { displayStars, starLabel } from "../solver/Stars";
import type { RatingMode, RatingSummary } from "../solver/RatingSummary";

export class DifficultyPanel {
    private readonly panel: HTMLElement;
    private readonly line: HTMLElement;
    private readonly details: HTMLDetailsElement;
    private readonly body: HTMLElement;
    private worker?: Worker;

    constructor(
        private readonly mode: RatingMode,
        private readonly label: string,
        private readonly onReady: (data: RatingSummary) => void,
        private readonly onJump: (index?: number) => void,
    ) {
        this.panel = document.querySelector<HTMLElement>('#difficulty [data-mode="' + mode + '"]')!;
        this.line = this.panel.querySelector<HTMLElement>(".ratingLine")!;
        this.details = this.panel.querySelector("details")!;
        this.body = this.panel.querySelector<HTMLElement>(".ratingBody")!;
    }

    reset() {
        this.worker?.terminate();
        this.worker = undefined;
        this.panel.hidden = true;
        this.panel.dataset.state = "";
        this.details.open = false;
        this.details.hidden = true;
        this.line.replaceChildren();
        this.body.replaceChildren();
    }

    get busy(): boolean { return !!this.worker; }

    analyze(url: string, maxTrialDepth: number, allowZeroWhite: boolean, noLoop: boolean, onDone: () => void) {
        this.reset();
        this.panel.hidden = false;
        this.line.textContent = this.label + "を判定中…";
        const fail = () => {
            this.reset();
            this.panel.hidden = false;
            this.panel.dataset.state = "warning";
            this.line.textContent = this.label + "を判定できませんでした。";
            onDone();
        };
        try {
            const worker = new Worker(new URL("../rating.worker.ts", import.meta.url));
            this.worker = worker;
            worker.onerror = worker.onmessageerror = () => { if (this.worker === worker) fail(); };
            worker.onmessage = (event: MessageEvent<RatingSummary>) => {
                if (this.worker !== worker) return;
                worker.terminate();
                this.worker = undefined;
                this.display(event.data);
                onDone();
            };
            worker.postMessage({ mode: this.mode, url, maxTrialDepth, allowZeroWhite, noLoop });
        } catch {
            fail();
        }
    }

    private display(data: RatingSummary) {
        this.panel.dataset.state = data.warning ? "warning" : "ready";
        this.line.replaceChildren();
        const add = (tag: string, text: string) => {
            const item = document.createElement(tag);
            item.textContent = text;
            this.line.append(item);
        };
        const title = document.createElement("strong");
        title.textContent = data.rating ? "★" + displayStars(data.rating.stars).toFixed(1) : data.title;

        const open = document.createElement("button");
        open.type = "button";
        open.className = "ratingOpen";
        open.disabled = !data.history.length;
        open.title = this.label + "の履歴を表示";
        open.append(this.label, title);
        open.addEventListener("click", () => this.onJump());
        this.line.append(open);
        if (data.rating) add("small", "最難手の思考負荷 " + data.rating.score + "点");
        add("span", data.summary);
        const jump = (label: string, index: number) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = index === data.top ? "jumpHardest" : "jumpRank";
            button.textContent = label;
            button.addEventListener("click", () => this.onJump(index));
            return button;
        };
        if (data.rating) {
            const group = document.createElement("div");
            group.className = "ratingRanks";
            group.setAttribute("role", "group");
            group.setAttribute("aria-label", "上位手順へ移動");
            data.rating.leaders.forEach(({index, stars, score}, rank) => {
                const label = ["最難手", "第2位", "第3位"][rank];
                const button = jump(label + "　" + (index + 1) + "手目", index);
                const value = document.createElement("b");
                value.textContent = starLabel(stars, score);
                button.append(value);
                const step = data.history[index];
                button.title = step.name + "（" + step.code + "）の盤面へ移動";
                group.append(button);
            });
            this.line.append(group);
            const guide = document.createElement("p");
            guide.textContent = "★は問題の難しさ、点数は各手の思考負荷です。上位手は表示用の★に直す前の内部評価で集計します。";
            this.body.append(guide,lineList(puzzleBreakdown(data),this.onJump));
        }
        data.details.forEach(text => {
            if (text.startsWith("最難手") && data.top >= 0) {
                this.body.append(jump(text, data.top));
            } else {
                const p = document.createElement("p");
                p.textContent = text;
                this.body.append(p);
            }
        });
        this.onReady(data);
        this.details.hidden = false;
    }
}
