// Use the original local extents for scaled and rotated instanced props.
// Packed track geometry already has spatial cells. Cloth and particles have
// their own displacement and are deliberately left out of this pass.
export function localExtents(vertices) {
    const values = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.length / 4);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < values.length; i += 12) {
        if (values[i + 9] === 46) return null;
        x = Math.max(x, Math.abs(values[i]));
        y = Math.max(y, Math.abs(values[i + 1]));
        z = Math.max(z, Math.abs(values[i + 2]));
    }
    return {x, y, z};
}

const body = {x:-4, y:-4, z:-4, maxX:4, maxY:4, maxZ:4};
const box = {...body};
const stride = 28;

function bounds(extent, data, i) {
    if (!extent) return body;
    const {x, y, z} = extent;
    box.maxX = Math.abs(data[i]) * x + Math.abs(data[i+4]) * y + Math.abs(data[i+8]) * z + .25;
    box.maxY = Math.abs(data[i+1]) * x + Math.abs(data[i+5]) * y + Math.abs(data[i+9]) * z + .25;
    box.maxZ = Math.abs(data[i+2]) * x + Math.abs(data[i+6]) * y + Math.abs(data[i+10]) * z + .25;
    box.x = -box.maxX;
    box.y = -box.maxY;
    box.z = -box.maxZ;
    return box;
}

// Preserve draw order and keep contiguous visible runs instanced. Avoid
// splitting a draw across tiny gaps where the extra GL calls cost more.
export function drawVisible(mesh, data, first, count, buffer, visible, part) {
    const extent = mesh.extent;
    const gap = mesh.count >= 1800 ? 0 : 4;
    const end = first + count;
    let range = part;
    let start = -1;
    let last = -1;
    for (let i = first; i < end; i++) {
        const m = i * stride;
        const area = bounds(extent, data, m);
        if (!visible(area, data[m+12], data[m+13], data[m+14])) continue;
        // DrawList.SetTraffic assigns skin 1 to the player and later
        // slots to rivals. Use the original instance before skin cleanup.
        const next = part?.traffic && data[m+26] > 1 ? part.traffic : part;
        if (start !== -1 && (i > last + 1 + gap || range !== next)) {
            mesh.draw(start, last - start + 1, buffer, null, range);
            start = -1;
        }
        range = next;
        if (start === -1) start = i;
        last = i;
    }
    if (start !== -1) mesh.draw(start, last - start + 1, buffer, null, range);
}
