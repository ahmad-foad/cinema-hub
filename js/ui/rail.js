// A horizontal shelf you can throw. Touch uses native scrolling; with a mouse you can
// grab it, and on release it keeps your speed, projects where the flick would land,
// and settles on the nearest poster. Past either end it rubber-bands instead of stopping dead.
//
// Interface:
//   enhanceRail(shelf)   shelf contains .rail (the scroller), .rail-track, and optional
//                        [data-rail-prev] / [data-rail-next] buttons.

import { spring, project, rubberband } from "../motion.js";

export function enhanceRail(shelf) {
    const scroller = shelf.querySelector(".rail");
    const track = shelf.querySelector(".rail-track");
    const prev = shelf.querySelector("[data-rail-prev]");
    const next = shelf.querySelector("[data-rail-next]");

    let glide = null;      // spring moving scrollLeft
    let settle = null;     // spring returning the rubber band
    let drag = null;
    let suppressClick = false;

    const maxScroll = () => scroller.scrollWidth - scroller.clientWidth;

    function stopMotion() {
        glide?.stop();
        glide = null;
    }

    function snapPoints() {
        const padding = parseFloat(getComputedStyle(scroller).scrollPaddingInlineStart) || 0;
        return [...track.children].map((card) => Math.min(card.offsetLeft - padding, maxScroll()));
    }

    function nearest(points, value) {
        return points.reduce((best, p) => (Math.abs(p - value) < Math.abs(best - value) ? p : best), 0);
    }

    function setOverscroll(px) {
        track.style.transform = px ? `translate3d(${px}px,0,0)` : "";
    }

    function updateButtons() {
        if (!prev || !next) return;
        prev.disabled = scroller.scrollLeft <= 2;
        next.disabled = scroller.scrollLeft >= maxScroll() - 2;
    }

    scroller.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        stopMotion();
        settle?.stop();
        const current = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41 || 0;
        drag = {
            id: event.pointerId,
            startX: event.clientX,
            startScroll: scroller.scrollLeft - current,
            active: false,
            samples: [{ x: event.clientX, t: event.timeStamp }],
        };
    });

    scroller.addEventListener("pointermove", (event) => {
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.startX;
        if (!drag.active) {
            if (Math.abs(dx) < 6) return; // small dead zone so clicks still work
            drag.active = true;
            scroller.setPointerCapture(event.pointerId);
            shelf.classList.add("is-dragging");
        }
        const desired = drag.startScroll - dx;
        const max = maxScroll();
        if (desired < 0) {
            scroller.scrollLeft = 0;
            setOverscroll(rubberband(-desired, scroller.clientWidth));
        } else if (desired > max) {
            scroller.scrollLeft = max;
            setOverscroll(-rubberband(desired - max, scroller.clientWidth));
        } else {
            scroller.scrollLeft = desired;
            setOverscroll(0);
        }
        drag.samples.push({ x: event.clientX, t: event.timeStamp });
        while (drag.samples.length > 2 && event.timeStamp - drag.samples[0].t > 80) drag.samples.shift();
    });

    function endDrag(event) {
        if (!drag || event.pointerId !== drag.id) return;
        const wasActive = drag.active;
        const first = drag.samples[0];
        const last = drag.samples[drag.samples.length - 1];
        const elapsed = Math.max(last.t - first.t, 1);
        const scrollVelocity = (-(last.x - first.x) / elapsed) * 1000; // px/s, in scroll direction
        drag = null;
        if (!wasActive) return;

        suppressClick = true;
        const overscroll = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41 || 0;

        if (overscroll) {
            settle = spring({
                from: overscroll, to: 0, response: 0.4, damping: 0.9,
                onUpdate: setOverscroll,
                onRest: () => shelf.classList.remove("is-dragging"),
            });
            return;
        }

        const from = scroller.scrollLeft;
        const target = nearest(snapPoints(), Math.max(0, Math.min(maxScroll(), from + project(scrollVelocity))));
        glide = spring({
            from, to: target, velocity: scrollVelocity, response: 0.55, damping: 1,
            onUpdate: (value) => { scroller.scrollLeft = value; },
            onRest: () => { glide = null; shelf.classList.remove("is-dragging"); },
        });
    }

    scroller.addEventListener("pointerup", endDrag);
    scroller.addEventListener("pointercancel", endDrag);

    // A drag that ends over a poster must not open it.
    scroller.addEventListener("click", (event) => {
        if (suppressClick) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick = false;
        }
    }, true);

    scroller.addEventListener("wheel", stopMotion, { passive: true });
    scroller.addEventListener("scroll", updateButtons, { passive: true });

    function page(direction) {
        stopMotion();
        const points = snapPoints();
        const goal = scroller.scrollLeft + direction * scroller.clientWidth * 0.85;
        const target = nearest(points, Math.max(0, Math.min(maxScroll(), goal)));
        shelf.classList.add("is-dragging");
        glide = spring({
            from: scroller.scrollLeft, to: target, response: 0.5, damping: 1,
            onUpdate: (value) => { scroller.scrollLeft = value; },
            onRest: () => { glide = null; shelf.classList.remove("is-dragging"); },
        });
    }

    prev?.addEventListener("click", () => page(-1));
    next?.addEventListener("click", () => page(1));
    new ResizeObserver(updateButtons).observe(track);
    updateButtons();
}
