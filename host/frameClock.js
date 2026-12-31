// Match Race.Step exactly, including the float rounding in Session.Drive.
// Edge's frame timestamps are rounded to fractions of a millisecond. Feeding
// them directly into a floor-based accumulator can turn a steady 60 Hz into
// alternating one- and three-step poses.
const ticksPerSecond = 120;
const step = Math.fround(1 / ticksPerSecond);

export class FrameClock {
    constructor() {
        this.reset();
    }

    reset() {
        this.previous = null;
        this.remainder = 0;
    }

    advance(now) {
        const previous = this.previous;
        if (previous !== null && now <= previous) return 0;
        this.previous = now;
        if (previous === null) return 0;

        // Keep the fractional tick for later frames. Bound time lost to
        // long stalls in the same way as the shared driving loop.
        const elapsed = Math.min(100, now - previous);
        const interval = elapsed * ticksPerSecond / 1000;
        const ticks = this.remainder + interval;
        // A short dead band prevents 59.94 Hz rounding noise from
        // repeatedly crossing a half-tick boundary in both directions.
        const nearest = Math.round(interval);
        const whole = Math.abs(ticks - nearest) < .55 ? nearest : Math.round(ticks);
        this.remainder = ticks - whole;
        return whole * step;
    }
}
