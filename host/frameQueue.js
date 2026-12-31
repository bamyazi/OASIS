// Keep the CPU busy preparing one frame while the GPU finishes the last.
// Yield to input and audio when the GPU falls behind. Never wait on the
// main thread or drop a frame after advancing the simulation.
export class FrameQueue {
    constructor(gl) {
        this.gl = gl;
        this.pending = [];
    }

    submitted() {
        const gl = this.gl;
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!fence) return;
        this.pending.push(fence);
        gl.flush();
    }

    ready() {
        const gl = this.gl;
        while (this.pending.length) {
            const first = this.pending[0];
            if (gl.clientWaitSync(first, 0, 0) === gl.TIMEOUT_EXPIRED)
                return this.pending.length < 2;
            gl.deleteSync(first);
            this.pending.shift();
        }
        return true;
    }

    // A timer retry begins at the actual GPU release time. When returning
    // to animation callbacks, preserve their steady spacing but align their
    // older timestamps to that same clock. Otherwise one frame can advance
    // by zero ticks and the next by twice the normal amount.
    sample(stamp, now) {
        if (stamp === undefined) {
            this.offset = undefined;
            return now;
        }
        this.offset ??= now - stamp;
        return stamp + this.offset;
    }

    reset() {
        this.offset = undefined;
        for (const fence of this.pending) this.gl.deleteSync(fence);
        this.pending.length = 0;
    }
}
