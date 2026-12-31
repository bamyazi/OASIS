// The headlamp depth atlas is independent of the camera, weather and
// animation clock. On the grid and during pause, reuse it until a light or
// casting car moves. The atlas stays allocated across scene resizes.
const lampCount = 10;
const lampStart = 160;
const headlightDepth = 6;
const instanceFloats = 28;

export class LampShadows {
    constructor() {
        this.lights = new Float32Array(lampCount * 16);
        this.casters = new Float32Array(lampCount * 17);
        this.used = -1;
    }

    changed(frame, data, batches) {
        // Only retain copies. The frame and instance arrays are WASM views
        // whose storage is pinned only for the duration of the draw.
        const lights = frame.subarray(lampStart, lampStart + this.lights.length);
        let dirty = false;
        for (let i = 0; i < lights.length; i++) {
            if (lights[i] !== this.lights[i]) dirty = true;
        }
        if (dirty) this.lights.set(lights);

        let cursor = 0;
        for (let i = 0; i < batches.length; i += 4) {
            if (batches[i + 3] !== headlightDepth) continue;
            const first = batches[i + 1];
            const end = first + batches[i + 2];
            for (let car = first; car < end; car++) {
                const mesh = batches[i];
                if (this.casters[cursor] !== mesh) dirty = true;
                this.casters[cursor++] = mesh;
                const start = car * instanceFloats;
                for (let j = start; j < start + 16; j++) {
                    if (this.casters[cursor] !== data[j]) dirty = true;
                    this.casters[cursor++] = data[j];
                }
            }
        }
        if (cursor !== this.used) dirty = true;
        this.used = cursor;
        return dirty;
    }
}
