// Zero is the showroom shader path. When a driver's skin is neutral and
// there is no paint transfer, skip the lattice fetches in every camera.
// Use an upload copy so the managed frame stays intact for other consumers.
export class VehicleSkin {
    constructor() {
        this.clean = new Uint8Array(10);
        this.staging = new Float32Array(0);
    }

    prepare(data, batches, models, nodes, impacts) {
        for (let car = 0; car < this.clean.length; car++) {
            const start = car * 52 * 4;
            let clean = true;
            for (let j = start; clean && j < start + 52 * 4; j++) clean = nodes[j] === 0;
            for (let j = 0; clean && j < 4; j++) clean = impacts[car * 16 + j * 4 + 3] === 0;
            this.clean[car] = clean;
        }
        if (this.staging.length < data.length) this.staging = new Float32Array(data.length * 2);
        const output = this.staging.subarray(0, data.length);
        output.set(data);
        for (let i = 0; i < batches.length; i += 4) {
            if (batches[i] < 1 || batches[i] > models) continue;
            const first = batches[i + 1];
            const end = first + batches[i + 2];
            for (let j = first; j < end; j++) {
                const fx = j * 28 + 24;
                if (output[fx] !== 1 && output[fx] !== 4) continue;
                const driver = (output[fx + 2] - 1) / 52;
                if (this.clean[driver]) output[fx + 2] = 0;
            }
        }
        return output;
    }
}
