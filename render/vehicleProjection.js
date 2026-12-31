// LightPS and MirrorPS do not read normals on these opaque vehicle materials.
// RearPS and the main view still need every hard edge. Keep unrecognized
// materials (including reflective glazing) on the original stream.
const opaque = new Set([0, 1, 3, 4, 5, 11, 18, 19, 21, 22, 23, 24, 25, 32, 33]);
const stride = 12;

function positionHash(words, offset) {
    const x = Math.imul(words[offset], 16777619);
    const xy = Math.imul(x ^ words[offset + 1], 16777619);
    const hash = xy ^ words[offset + 2];
    return hash ^ (hash >>> 16);
}

// Compare raw bits. Material and UV fields also select deformation pivots
// in Crush.hlsli, so equal positions alone do not guarantee a shared seam.
function sameCorner(words, a, b) {
    for (let i = 0; i < 3; i++) {
        if (words[a + i] !== words[b + i]) return false;
    }
    for (let i = 6; i < stride; i++) {
        if (words[a + i] !== words[b + i]) return false;
    }
    return true;
}

// Called once during model upload. The new indices reference the existing
// vertex buffer in exactly the same triangle order, with no extra downloads.
export function vehicleProjectionIndices(vertices, indices) {
    const words = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
    const values = new Float32Array(words.buffer, words.byteOffset, words.length);
    const count = words.length / stride;
    const remap = new Uint32Array(count);
    const slots = new Int32Array(2 ** Math.ceil(Math.log2(count * 2))).fill(-1);
    const mask = slots.length - 1;
    let unique = 0;
    for (let i = 0; i < count; i++) {
        const offset = i * stride;
        if (!opaque.has(values[offset + 9])) return null;
        let slot = positionHash(words, offset) & mask;
        while (slots[slot] !== -1 && !sameCorner(words, offset, slots[slot] * stride)) {
            slot = (slot + 1) & mask;
        }
        if (slots[slot] === -1) {
            slots[slot] = i;
            unique++;
        }
        remap[i] = slots[slot];
    }
    if (unique === count) return null;
    const result = new Uint32Array(indices.length);
    for (let i = 0; i < indices.length; i++) result[i] = remap[indices[i]];
    return result;
}
