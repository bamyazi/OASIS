// Reflections and narrow rear mirrors only resolve a few pixels per panel.
// Collapse sub-pixel triangles once on load. Keep UVs, normals, skinning and
// material IDs on each side of a seam, but weld their positions together.
export function vehicleDetail(vertices, indices) {
    if (indices.length < 12000) return null;
    const source = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.length / 4);
    const stride = 12;
    const points = new Uint32Array(source.length / stride);
    const clusters = new Map();
    // Car-local positions in metres. A 6 cm cell is narrower than a
    // shadow texel at the reduced shadow resolution.
    for (let i = 0; i < points.length; i++) {
        const offset = i * stride;
        const x = Math.round(source[offset] / .06);
        const y = Math.round(source[offset + 1] / .06);
        const z = Math.round(source[offset + 2] / .06);
        const key = x + 256 * (y + 256 * z);
        if (!clusters.has(key)) clusters.set(key, offset);
        points[i] = clusters.get(key);
    }

    const faces = new Uint32Array(indices.length);
    let count = 0;
    for (let i = 0; i < indices.length; i += 3) {
        const a = points[indices[i]];
        const b = points[indices[i + 1]];
        const c = points[indices[i + 2]];
        if (a === b || b === c || a === c) continue;
        faces[count++] = indices[i];
        faces[count++] = indices[i + 1];
        faces[count++] = indices[i + 2];
    }
    if (count === 0 || count > indices.length * .75) return null;

    const compact = new Float32Array(Math.min(source.length, count * stride));
    const remap = new Int32Array(points.length).fill(-1);
    let size = 0;
    for (let i = 0; i < count; i++) {
        const old = faces[i];
        if (remap[old] === -1) {
            const offset = old * stride;
            const point = points[old];
            const start = size * stride;
            for (let j = 0; j < 3; j++) compact[start + j] = source[point + j];
            for (let j = 3; j < stride; j++) compact[start + j] = source[offset + j];
            remap[old] = size++;
        }
        faces[i] = remap[old];
    }
    return {
        vertices:new Uint8Array(compact.buffer, 0, size * stride * 4),
        indices:faces.subarray(0, count)
    };
}
