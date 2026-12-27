import type { Address } from "../common/Types";
import type { Reason } from "../solver/Reason";
import { reasonLabels } from "./ReasonText";
export { describeReason } from "./ReasonText";

export function reasonPanel(rows:Reason[], step:number, address:(id:number) => Address, select:(reason?:Reason) => void) {
    const panel = document.createElement("section");
    panel.className = "reasonPanel";
    const priority = rows[0]?.kind === "trialRank";
    if (priority) panel.classList.add("trialPriority");
    panel.setAttribute("aria-label",priority ? "この辺を選んだ理由" : "判定の詳細");
    const header = document.createElement("header");
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = priority ? "閉じる" : "確定後に戻す";
    reset.disabled = true;
    header.append(priority ? "この辺を選んだ理由" : step + "手目の判定",reset);
    const help = document.createElement("p");
    help.textContent = priority ? "追加を止めた場合の探索優先度。★には加算しません。" : "各行を選ぶと確定直前の盤面に根拠を表示";
    header.append(help);
    panel.append(header);
    const buttons: HTMLButtonElement[] = [];
    let active = -1;
    function show(index = -1) {
        buttons[active]?.setAttribute("aria-pressed","false");
        active = index;
        const button = buttons[index];
        reset.disabled = !button;
        select(rows[index]);
        if (!button) return;
        button.setAttribute("aria-pressed","true");
        // ページ全体を動かさず、固定見出しの下に選択行を収める。
        const rect = button.getBoundingClientRect();
        const top = header.getBoundingClientRect().bottom;
        const bottom = panel.getBoundingClientRect().top + panel.clientTop + panel.clientHeight;
        if (rect.top < top) panel.scrollTop += rect.top - top;
        else if (rect.bottom > bottom) panel.scrollTop += rect.bottom - bottom;
    }
    reset.onclick = () => show();
    const labels = reasonLabels(rows,address);
    rows.forEach((reason,i) => {
        if (reason.kind === "trialOther" && rows[i-1]?.kind !== "trialOther") {
            const caption = document.createElement("p");
            caption.className = "rankCaption";
            caption.textContent = "他の候補　上位5件と採用辺の前後";
            panel.append(caption);
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "reasonRow";
        button.dataset.kind = reason.kind;
        button.setAttribute("aria-pressed","false");
        const index = document.createElement("span");
        index.textContent = priority ? "" : String(i+1);
        const label = document.createElement("span");
        label.textContent = labels[i];
        button.append(index,label);
        button.onclick = () => show(active === i ? -1 : i);
        buttons.push(button);
        panel.append(button);
    });
    return {
        panel,
        enter() {
            if (active < 0) show(0);
        },
        move(offset:number) {
            if (active < 0) return false;
            const next = active + offset;
            if (buttons[next]) show(next);
            return true;
        },
        leave() {
            if (active >= 0) show();
        },
    };
}
