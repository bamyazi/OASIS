// The alpha component of a Vertex is a material number shared by the three
// corners. Split only the opaque draw. Shadow, mirror and blended passes
// retain their original order, vertex buffers and spatial culling.
export class Surfaces {
    constructor(groups) {
        this.names = ["surface", ...Object.keys(groups)];
        this.bucket = new Uint8Array(256);
        for (const [key, ids] of Object.entries(groups)) {
            for (const id of ids) this.bucket[id] = this.names.indexOf(key);
        }
    }

    // Main-camera rivals share the same vertex and index buffers as the
    // player's body. Only the range passed to the draw call changes.
    appendTraffic(split, vertices, indices) {
        const subset = this.partition(vertices, indices, null);
        if (!split.sorted || !subset.sorted) return;
        const base = split.sorted.length;
        const combined = new Uint32Array(base + indices.length);
        combined.set(split.sorted);
        combined.set(subset.sorted, base);
        split.sorted = combined;
        for (const part of split.parts) {
            const range = subset.parts.find(candidate => candidate.name === part.name);
            if (range) part.traffic = {...range, first:base + range.first};
        }
    }

    partition(vertices, indices, cells) {
        const data = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
        const length = indices ? indices.length : data.length / 12;
        const totals = new Uint32Array(this.names.length);
        const buckets = new Uint8Array(length / 3);
        for (let i = 0; i < length; i += 3) {
            const index = indices ? indices[i] : i;
            const bucket = this.bucket[data[index * 12 + 9]] || 0;
            totals[bucket] += 3;
            buckets[i / 3] = bucket;
        }
        const single = totals.indexOf(length);
        if (single >= 0) return {name:this.names[single]};

        // One extra index buffer for mixed meshes. Each material keeps
        // the same cell bounds so culling still skips entire stretches.
        const sorted = new Uint32Array(length);
        const parts = [];
        let cursor = 0;
        for (let bucket = 0; bucket < totals.length; bucket++) {
            if (totals[bucket] === 0) continue;
            const ranges = [];
            const first = cursor;
            let i = 0;
            for (const cell of cells || [{count:length}]) {
                const start = cursor;
                const end = i + cell.count;
                for (; i < end; i += 3) {
                    if (buckets[i / 3] !== bucket) continue;
                    sorted[cursor++] = indices ? indices[i] : i;
                    sorted[cursor++] = indices ? indices[i + 1] : i + 1;
                    sorted[cursor++] = indices ? indices[i + 2] : i + 2;
                }
                if (cells && cursor > start) ranges.push({...cell, count:cursor - start});
            }
            parts.push({name:this.names[bucket], first, count:cursor - first, cells:cells ? ranges : null});
        }
        return {parts, sorted};
    }
}
