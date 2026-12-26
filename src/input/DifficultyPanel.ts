import { starLabel } from "../solver/Stars";
import type { RatingSummary } from "../solver/RatingSummary";

export class DifficultyPanel {
    private readonly panel = document.querySelector<HTMLElement>("#difficulty")!;
    private readonly line = this.panel.querySelector<HTMLElement>(".ratingLine")!;
    private readonly details = this.panel.querySelector("details")!;
    private readonly body = this.panel.querySelector<HTMLElement>(".ratingBody")!;
    private worker?: Worker;

    constructor(
        private readonly onReady: (data: RatingSummary) => void,
        private readonly onJump: (index: number) => void,
    ) {}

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

    analyze(url: string, maxTrialDepth: number, allowZeroWhite: boolean) {
        this.reset();
        this.panel.hidden = false;
        this.line.textContent = "難易度を判定中…";
        const fail = () => {
            this.reset();
            this.panel.hidden = false;
            this.panel.dataset.state = "warning";
            this.line.textContent = "難易度を判定できませんでした。通常の解答履歴はそのまま確認できます。";
        };
        try {
            const worker = new Worker(new URL("../rating.worker.ts", import.meta.url));
            this.worker = worker;
            worker.onerror = () => { if (this.worker === worker) fail(); };
            worker.onmessage = (event: MessageEvent<RatingSummary>) => {
                if (this.worker !== worker) return;
                worker.terminate();
                this.worker = undefined;
                this.display(event.data);
            };
            worker.postMessage({ url, maxTrialDepth, allowZeroWhite });
        } catch {
            fail();
        }
    }

    private display(data: RatingSummary) {
        this.panel.dataset.state = data.warning ? "warning" : "ready";
        this.line.textContent = "難易度";
        const add = (tag: string, text: string) => {
            const item = document.createElement(tag);
            item.textContent = text;
            this.line.append(item);
        };
        const title = document.createElement("strong");
        title.textContent = data.rating ? starLabel(data.rating.stars, data.rating.score) : data.title;
        if (data.rating) title.title = "括弧内は最難手の点数";
        this.line.append(title);
        if (data.preview) add("small", "切断辺 C方式・試算");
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
        }
        data.details.forEach((text, index) => {
            if (index === 0 && data.top >= 0) {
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
