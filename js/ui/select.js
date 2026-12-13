// A select menu worthy of the rest of the site: a glass panel that grows out of its trigger,
// a highlight that glides between options, counts beside each choice, and full keyboard control.
//
// Interface:
//   enhanceSelect(select, { columns })  -> { refresh() }
//
// The native <select> stays in the page as the source of truth (forms, URLs and change listeners keep
// working); it's only hidden. Picking an option sets select.value and fires a bubbling "change".
// An <option data-count="12"> shows "12" beside it; a count of 0 is dimmed but still selectable.
// Call refresh() after changing options, values or counts from outside.

let uid = 0;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const check = `<svg class="mn-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`;
const chevron = `<svg class="mn-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>`;
const escape = (text = "") =>
    String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function enhanceSelect(select, { columns = 1 } = {}) {
    const id = `mn-${++uid}`;
    const field = select.closest("label");
    const caption = field?.querySelector(":scope > span");
    if (caption && !caption.id) caption.id = `${id}-caption`;

    // The trigger goes before the select, so the surrounding <label> now points at it.
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "mn-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", `${id}-list`);
    trigger.innerHTML = `<span class="mn-value" id="${id}-value"></span>${chevron}`;
    if (caption) trigger.setAttribute("aria-labelledby", `${caption.id} ${id}-value`);
    select.before(trigger);
    select.classList.add("mn-native");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    // The panel lives in the top layer (popover), so no parent's blur or overflow can clip it.
    const panel = document.createElement("div");
    panel.className = "mn-panel";
    panel.id = `${id}-panel`;
    panel.setAttribute("popover", "auto");
    panel.innerHTML = `<div class="mn-glide" aria-hidden="true"></div>
        <ul class="mn-list" id="${id}-list" role="listbox" tabindex="-1" style="--columns:${columns}"></ul>`;
    document.body.append(panel);
    const list = panel.querySelector(".mn-list");
    const glide = panel.querySelector(".mn-glide");
    if (caption) list.setAttribute("aria-labelledby", caption.id);

    let active = -1;
    let typed = "";
    let typedAt = 0;
    const items = () => [...list.children];

    function render() {
        const options = [...select.options];
        // Columns fill top to bottom, so the arrow keys and the alphabet both read naturally.
        list.style.setProperty("--rows", String(Math.ceil(options.length / columns)));
        list.innerHTML = options.map((o, i) => {
            const count = o.dataset.count;
            const selected = o.selected;
            return `<li class="mn-option${count === "0" ? " is-empty" : ""}" role="option" id="${id}-opt-${i}"
                    aria-selected="${selected}" data-index="${i}">
                    ${check}<span class="mn-label">${escape(o.textContent)}</span>
                    ${count != null ? `<span class="mn-count">${escape(count)}</span>` : ""}
                </li>`;
        }).join("");
    }

    function refresh() {
        const current = select.options[select.selectedIndex];
        trigger.querySelector(".mn-value").textContent = current?.textContent || "";
        // A filter that's doing something gets a quiet amber edge, so you can see what's narrowing the list.
        trigger.classList.toggle("is-set", select.selectedIndex > 0 && select.dataset.neutral !== "all");
        if (panel.matches(":popover-open")) render();
    }

    /* ----- Position: under the trigger, or above it when there isn't room ----------------- */

    function place() {
        const r = trigger.getBoundingClientRect();
        const width = Math.max(r.width, columns > 1 ? 380 : 220);
        const left = Math.min(Math.max(12, r.left), innerWidth - width - 12);
        panel.style.width = `${Math.min(width, innerWidth - 24)}px`;
        panel.style.left = `${Math.max(12, left)}px`;
        const below = innerHeight - r.bottom - 16;
        const above = r.top - 16;
        const height = Math.min(list.scrollHeight + 12, 420);
        const flip = below < Math.min(height, 260) && above > below;
        panel.style.maxHeight = `${Math.max(160, flip ? above - 8 : below - 8)}px`;
        panel.style.top = flip ? "" : `${r.bottom + 8}px`;
        panel.style.bottom = flip ? `${innerHeight - r.top + 8}px` : "";
        // Grow out of the trigger: the transform origin sits at the trigger's middle.
        const originX = r.left + r.width / 2 - Math.max(12, left);
        panel.style.transformOrigin = `${originX}px ${flip ? "100%" : "0"}`;
        panel.classList.toggle("is-above", flip);
    }

    /* ----- The highlight that glides between options ---------------------------------------- */

    function moveGlide(index, { instant = false } = {}) {
        const el = items()[index];
        if (!el) { glide.style.opacity = "0"; return; }
        const box = el.getBoundingClientRect();
        const host = panel.getBoundingClientRect();
        glide.style.width = `${box.width}px`;
        glide.style.height = `${box.height}px`;
        glide.classList.toggle("is-instant", instant || reduceMotion.matches);
        const x = box.left - host.left - panel.clientLeft + panel.scrollLeft;
        const y = box.top - host.top - panel.clientTop + panel.scrollTop;
        glide.style.transform = `translate(${x}px, ${y}px)`;
        glide.style.opacity = "1";
    }

    function setActive(index, { scroll = true, instant = false } = {}) {
        const all = items();
        if (!all.length) return;
        active = Math.max(0, Math.min(index, all.length - 1));
        all.forEach((el, i) => el.classList.toggle("is-active", i === active));
        list.setAttribute("aria-activedescendant", all[active].id);
        if (scroll) all[active].scrollIntoView({ block: "nearest" });
        moveGlide(active, { instant });
    }

    /* ----- Open, close, choose ------------------------------------------------------------------ */

    function open() {
        render();
        panel.showPopover();
    }
    function close({ focus = true } = {}) {
        if (panel.matches(":popover-open")) panel.hidePopover();
        if (focus) trigger.focus({ preventScroll: true });
    }
    function choose(index) {
        if (index !== select.selectedIndex) {
            select.selectedIndex = index;
            select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        refresh();
        close();
    }

    panel.addEventListener("toggle", (event) => {
        const isOpen = event.newState === "open";
        trigger.setAttribute("aria-expanded", String(isOpen));
        trigger.classList.toggle("is-open", isOpen);
        if (isOpen) {
            place();
            setActive(Math.max(0, select.selectedIndex), { instant: true });
            list.focus({ preventScroll: true });
            addEventListener("resize", onViewportChange);
            addEventListener("scroll", onViewportChange, { passive: true });
        } else {
            removeEventListener("resize", onViewportChange);
            removeEventListener("scroll", onViewportChange);
        }
    });
    // The page moved under an open menu: keep it attached to its trigger.
    let frame = 0;
    function onViewportChange() {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
            const r = trigger.getBoundingClientRect();
            if (r.bottom < 0 || r.top > innerHeight) close({ focus: false });
            else place();
        });
    }

    // A press outside an open popover closes it before our handler runs; remember when, so a press on
    // the trigger itself reads as "close" rather than "close, then open again".
    let closedAt = 0;
    panel.addEventListener("toggle", (event) => { if (event.newState === "closed") closedAt = performance.now(); });
    const toggle = () => {
        if (panel.matches(":popover-open")) close();
        else if (performance.now() - closedAt > 250) open();
    };

    // Mouse: respond on press, not on release. Touch keeps the click, so a scroll that starts on it isn't a tap.
    let pressed = false;
    trigger.addEventListener("pointerdown", (event) => {
        panel.classList.remove("is-keyboard");
        if (event.button !== 0 || event.pointerType === "touch") return;
        event.preventDefault();
        pressed = true;
        toggle();
    });
    trigger.addEventListener("click", () => {
        if (pressed) { pressed = false; return; }
        toggle();
    });
    trigger.addEventListener("keydown", (event) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            panel.classList.add("is-keyboard");
            open();
        }
    });

    list.addEventListener("pointermove", (event) => {
        panel.classList.remove("is-keyboard");
        const el = event.target.closest(".mn-option");
        if (el && Number(el.dataset.index) !== active) setActive(Number(el.dataset.index), { scroll: false });
    });
    list.addEventListener("click", (event) => {
        const el = event.target.closest(".mn-option");
        if (el) choose(Number(el.dataset.index));
    });

    list.addEventListener("keydown", (event) => {
        panel.classList.add("is-keyboard");
        const count = items().length;
        const rows = Math.ceil(count / columns);
        const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: columns > 1 ? rows : 0, ArrowLeft: columns > 1 ? -rows : 0 }[event.key];
        if (step !== undefined) {
            event.preventDefault();
            if (step) setActive(active + step);
        } else if (event.key === "Home" || event.key === "PageUp") {
            event.preventDefault();
            setActive(0);
        } else if (event.key === "End" || event.key === "PageDown") {
            event.preventDefault();
            setActive(count - 1);
        } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            choose(active);
        } else if (event.key === "Escape") {
            event.preventDefault();
            close();
        } else if (event.key === "Tab") {
            close({ focus: false });
            trigger.focus({ preventScroll: true });
        } else if (event.key.length === 1 && /\S/.test(event.key)) {
            // Type to jump: "h" for Horror, "hi" for History.
            const now = performance.now();
            typed = now - typedAt > 700 ? event.key.toLowerCase() : typed + event.key.toLowerCase();
            typedAt = now;
            const labels = [...select.options].map((o) => o.textContent.toLowerCase());
            const hit = labels.findIndex((l, i) => i !== 0 && l.startsWith(typed));
            if (hit >= 0) setActive(hit);
        }
    });

    select.addEventListener("change", refresh);
    refresh();
    return { refresh };
}
