// Small motion toolkit: an interruptible spring and Apple's momentum projection.

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Spring described the Apple way: `response` (seconds, how fast) and `damping` (1 = no overshoot).
// Returns a handle whose `retarget(to, velocity?)` continues from the current value and velocity,
// so a new gesture never makes the motion jump.
export function spring({ from, to, velocity = 0, response = 0.4, damping = 1, onUpdate, onRest }) {
    const stiffness = (2 * Math.PI / response) ** 2;
    const friction = (4 * Math.PI * damping) / response;
    let value = from;
    let target = to;
    let v = velocity;
    let last = performance.now();
    let frame = 0;
    let stopped = false;

    function tick(now) {
        // Fixed small steps keep the integration stable on slow frames.
        let dt = Math.min((now - last) / 1000, 0.064);
        last = now;
        while (dt > 0) {
            const step = Math.min(dt, 1 / 240);
            const force = -stiffness * (value - target) - friction * v;
            v += force * step;
            value += v * step;
            dt -= step;
        }
        if (Math.abs(v) < 0.01 && Math.abs(value - target) < 0.01) {
            value = target;
            onUpdate(value);
            onRest?.();
            frame = 0;
            return;
        }
        onUpdate(value);
        frame = requestAnimationFrame(tick);
    }

    function start() {
        if (stopped || frame) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
    }

    if (reducedMotion()) {
        onUpdate(to);
        onRest?.();
    } else {
        start();
    }

    return {
        get value() { return value; },
        get velocity() { return v; },
        retarget(next, nextVelocity) {
            target = next;
            if (nextVelocity !== undefined) v = nextVelocity;
            if (reducedMotion()) { value = next; onUpdate(next); return; }
            start();
        },
        stop() {
            stopped = true;
            cancelAnimationFrame(frame);
            frame = 0;
        },
    };
}

// Where a flick would come to rest (Designing Fluid Interfaces, WWDC 2018). Velocity in px/s.
export function project(velocity, decelerationRate = 0.998) {
    return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Soft resistance past an edge: the further you pull, the less it follows.
export function rubberband(overshoot, dimension, constant = 0.55) {
    return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
