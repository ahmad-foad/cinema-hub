// Share a link: the phone's share sheet, or a copied link on a computer.
//
// Interface:
//   shareLink({ title, text, url }) -> Promise<"shared" | "copied" | "failed">
//   copyText(text) -> Promise<boolean>
//   wireShareButton(button, getData)   the label (its <span>) says "Link copied" for two seconds

export async function shareLink(data) {
    if (navigator.share && navigator.canShare?.(data) !== false && matchMedia("(pointer: coarse)").matches) {
        try { await navigator.share(data); } catch { /* closed the sheet */ }
        return "shared";
    }
    return (await copyText(data.url)) ? "copied" : "failed";
}

export function wireShareButton(button, getData) {
    const label = button.querySelector("span");
    const usual = label.textContent;
    let timer;
    button.addEventListener("click", async () => {
        const outcome = await shareLink(getData());
        if (outcome === "shared") return;
        label.textContent = outcome === "copied" ? "Link copied" : "Copy failed";
        clearTimeout(timer);
        timer = setTimeout(() => { label.textContent = usual; }, 2000);
    });
}

export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Older browsers, or the clipboard API refused: copy through a hidden field.
        const field = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
        field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.append(field);
        field.select();
        const ok = document.execCommand("copy");
        field.remove();
        return ok;
    }
}
