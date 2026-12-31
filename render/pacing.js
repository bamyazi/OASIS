// Match the desktop where possible. Keep the common race sizes close
// together and reserve the last step for sustained misses of the 30 Hz budget.
const levels = [1, .9, .8, .72];
const windowMs = 550;

export class FramePacing {
    constructor() {
        this.level = 0;
        this.racing = false;
        this.slowMenus = 0;
        this.reset(0);
    }

    reset(now) {
        this.last = now;
        this.frames = 0;
        this.elapsed = 0;
        this.slowWindows = 0;
        this.headroom = 0;
        this.stalled = false;
    }

    sample(now, racing, wetNight = false) {
        const dt = now - this.last;
        if (racing !== this.racing) {
            // A consistently heavy showroom leaves little room for ten
            // cars. Resize once behind the loading screen in that case.
            const grid = racing && (this.level >= 2 || this.slowMenus >= 2);
            this.racing = racing;
            this.slowMenus = 0;
            this.reset(now);
            // Wet night grids combine all twenty lamps with reflections.
            // On a loaded GPU choose the lower tier before the first pose.
            const startLevel = wetNight ? 3 : 2;
            if (grid && this.level < startLevel) {
                this.level = startLevel;
                return levels[this.level];
            }
            return;
        }
        // A route download breaks the measurement window, but keep the
        // last complete menu samples for the upcoming grid.
        if (dt <= 0 || (dt > 200 && !this.stalled)) {
            this.reset(now);
            this.stalled = dt > 200;
            return;
        }
        this.stalled = dt > 200;
        this.last = now;
        // A loaded GPU can miss several frames in a row. Count persistent
        // stalls without letting one blocked frame dominate a normal window.
        this.elapsed += Math.min(dt, 100);
        this.frames++;
        if (this.elapsed < windowMs) return;

        const average = this.elapsed / this.frames;
        if (!racing) this.slowMenus = average > 19 ? this.slowMenus + 1 : 0;
        const threshold = this.level < 2 ? 29 : 1000 / 30;
        this.slowWindows = average > threshold ? this.slowWindows + 1 : 0;
        this.headroom = average < 21 ? this.headroom + this.elapsed : 0;
        this.elapsed = 0;
        this.frames = 0;

        // Shed load early during a heavy starting grid. Protect a stable
        // 720p picture from short spikes and avoid hunting between sizes.
        const required = this.level < 2 ? 2 : 4;
        if (this.slowWindows >= required && this.level < levels.length - 1) {
            this.level++;
        } else if (this.headroom >= 4500 && this.level > 0) {
            this.level--;
        } else {
            return;
        }
        this.reset(now);
        return levels[this.level];
    }
}
