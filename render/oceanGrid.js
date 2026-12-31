// OceanSurface builds a square grid of independent quads. Share corners
// within the GPU's vertex cache. Material 10 reads world-space waves, and
// only shoreline material 34 uses the per-quad UVs in Water.hlsli.
const stride = 12;
const tileSize = 16;
const corners = [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]];

// Swell.hlsli has five bands. The sum of the first two height limits
// peaks at envelope=1. The remaining factors (shelter
// and distance fades) can only reduce the displacement.
const crest = (.94 * 1.12 + .58 * .75 + .36 + .36 + .141) * 1.1475;
export function waveHeight(rain) {
    return crest * (.91 + .24 * rain) + .01;
}

export function oceanGrid(vertices) {
    const source = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
    if (source[9] !== 10) return null;
    const side = Math.sqrt(source.length / (stride * 6));
    if (!Number.isInteger(side) || side < tileSize) return null;

    const points = new Float32Array((side + 1) ** 2 * stride);
    const indices = new Uint32Array(side * side * 6);
    const cells = [];
    let cursor = 0;
    for (let x = 0; x < side; x += tileSize) {
        for (let z = 0; z < side; z += tileSize) {
            const tile = indexTile(source, points, indices, cursor, side, x, z);
            if (!tile) return null;
            cells.push(tile);
            cursor += tile.count;
        }
    }
    return {vertices:new Uint8Array(points.buffer), indices, cells};
}

function indexTile(source, points, indices, start, side, x, z) {
    const endX = Math.min(side, x + tileSize);
    const endZ = Math.min(side, z + tileSize);
    const height = waveHeight(1);
    const bounds = {
        x:Infinity, y:-height, z:Infinity,
        maxX:-Infinity, maxY:height, maxZ:-Infinity, count:0
    };
    for (let i = x; i < endX; i++) {
        for (let j = z; j < endZ; j++) {
            let offset = (i * side + j) * 6 * stride;
            for (const [dx, dz] of corners) {
                const index = (i + dx) * (side + 1) + j + dz;
                if (!copyCorner(source, offset, points, index * stride)) return null;
                bounds.x = Math.min(bounds.x, source[offset]);
                bounds.z = Math.min(bounds.z, source[offset + 2]);
                bounds.maxX = Math.max(bounds.maxX, source[offset]);
                bounds.maxZ = Math.max(bounds.maxZ, source[offset + 2]);
                indices[start + bounds.count] = index;
                bounds.count++;
                offset += stride;
            }
        }
    }
    return bounds;
}

function copyCorner(source, offset, points, target) {
    if (source[offset + 9] !== 10 || source[offset + 1] !== 0) return false;
    if (points[target + 9] === 0) {
        for (let k = 0; k < stride; k++) points[target + k] = source[offset + k];
        return true;
    }
    // Fall back to the original stream if a corner has distinct attributes.
    for (let k = 0; k < 10; k++) {
        if (points[target + k] !== source[offset + k]) return false;
    }
    return true;
}
