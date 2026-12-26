import type { Address } from "../common/Types";
import type { Reason } from "../solver/Reason";
import { reasonLabels } from "./ReasonText";
export { describeReason } from "./ReasonText";

export function reasonPanel(rows:Reason[], step:number, address:(id:number) => Address, select:(reason?:Reason) => void) {
    const panel = document.createElement("section");
    panel.className = "reasonPanel";
    panel.setAttribute("aria-label","判定の詳細");
    const header = document.createElement("header");
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "確定後に戻す";
    reset.disabled = true;
    header.append(step + "手目の判定",reset);
    const help = document.createElement("p");
    help.textContent = "各行を選ぶと確定直前の盤面に根拠を表示";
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
        const button = document.createElement("button");
        button.type = "button";
        button.className = "reasonRow";
        button.dataset.kind = reason.kind;
        button.setAttribute("aria-pressed","false");
        const index = document.createElement("span");
        index.textContent = String(i+1);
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
