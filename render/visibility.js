// Use the original local extents for scaled and rotated instanced props.
// Packed track geometry already has spatial cells. Cloth and particles have
// their own displacement and are deliberately left out of this pass.
export function localExtents(vertices, vehicle = false) {
    const values = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < values.length; i += 12) {
        if (values[i + 9] === 46) return null;
        x = Math.max(x, Math.abs(values[i]));
        y = Math.max(y, Math.abs(values[i + 1]));
        z = Math.max(z, Math.abs(values[i + 2]));
        if (vehicle && values[i + 11] === 2) {
            // wristTurn can rotate the glove through any angle about the grip.
            const radius = Math.hypot(Math.abs(values[i]) - .18, values[i + 1] + .014);
            x = Math.max(x, radius + .18);
            y = Math.max(y, radius + .014);
        }
    }
    if (!vehicle) return {x, y, z};
    // Crush.hlsli bounds sheetTravel on each axis. A crossmember can tilt
    // by .09 per metre and two impact zones per axis can push by .058 each.
    const tilt = .09 * x;
    const crease = 2 * .058;
    const bent = {x:x + .125 + crease, y:y + .068 + tilt, z:z + .232 + tilt + crease};
    return {x, y, z, bent};
}

const body = {x:-4, y:-4, z:-4, maxX:4, maxY:4, maxZ:4};
const box = {...body};
const stride = 28;

function bounds(extent, data, i) {
    if (!extent) return body;
    const {x, y, z} = extent.bent && data[i+26] > 0 ? extent.bent : extent;
    const margin = extent.bent ? .01 : .25;
    box.maxX = Math.abs(data[i]) * x + Math.abs(data[i+4]) * y + Math.abs(data[i+8]) * z + margin;
    box.maxY = Math.abs(data[i+1]) * x + Math.abs(data[i+5]) * y + Math.abs(data[i+9]) * z + margin;
    box.maxZ = Math.abs(data[i+2]) * x + Math.abs(data[i+6]) * y + Math.abs(data[i+10]) * z + margin;
    box.x = -box.maxX;
    box.y = -box.maxY;
    box.z = -box.maxZ;
    return box;
}

// Preserve draw order and keep contiguous visible runs instanced. Avoid
// splitting a draw across tiny gaps where the extra GL calls cost more.
export function drawVisible(mesh, data, first, count, buffer, visible, part, original = data) {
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
        const next = part?.traffic && original[m+26] > 1 ? part.traffic : part;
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
