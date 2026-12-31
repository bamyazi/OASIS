// WorldPS samples one of two atlas tiles on material 23, according to
// the sign of local X. Detached mirrors keep the same material and pose
// convention, so check every glass instance, including the other cars.
export function mirrorGlass(vertices) {
    const values = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
    let bounds;
    for (let i = 0; i < values.length; i += 12) {
        if (values[i + 9] !== 23) continue;
        const x = values[i];
        const y = values[i + 1];
        const z = values[i + 2];
        const side = x < 0 ? "left" : "right";
        if (!bounds) {
            bounds = {side, x, y, z, maxX:x, maxY:y, maxZ:z};
            continue;
        }
        if (bounds.side !== side) bounds.side = "both";
        bounds.x = Math.min(bounds.x, x);
        bounds.y = Math.min(bounds.y, y);
        bounds.z = Math.min(bounds.z, z);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.maxY = Math.max(bounds.maxY, y);
        bounds.maxZ = Math.max(bounds.maxZ, z);
    }
    return bounds;
}

function inView(b, m, i, frame, visible) {
    const x = (b.x + b.maxX) * .5;
    const y = (b.y + b.maxY) * .5;
    const z = (b.z + b.maxZ) * .5;
    const cx = x * m[i] + y * m[i+4] + z * m[i+8] + m[i+12];
    const cy = x * m[i+1] + y * m[i+5] + z * m[i+9] + m[i+13];
    const cz = x * m[i+2] + y * m[i+6] + z * m[i+10] + m[i+14];
    // Sheet travel is bounded by (.125, .068, .232) metres in Crush.hlsli.
    // Neutral skins are already marked by VehicleSkin.prepare.
    const pad = m[i+26] > 0 ? .35 : .01;
    const dx = b.maxX - x + pad;
    const dy = b.maxY - y + pad;
    const dz = b.maxZ - z + pad;
    function radius(axis) {
        return Math.abs(m[i+axis]) * dx + Math.abs(m[i+axis+4]) * dy + Math.abs(m[i+axis+8]) * dz;
    }
    const maxX = radius(0);
    const maxY = radius(1);
    const maxZ = radius(2);
    const distance = Math.hypot(frame[48] - cx, frame[49] - cy, frame[50] - cz);
    if (distance > 1.86 + Math.hypot(maxX, maxY, maxZ)) return false;
    return visible({x:-maxX, y:-maxY, z:-maxZ, maxX, maxY, maxZ}, cx, cy, cz);
}

export function wingMirrors(frame, instances, batches, meshes, visible) {
    // Wet asphalt and the showroom use additional filtered atlas reads.
    if (frame[67] > 0 || frame[73] !== 0) return {left:true, right:true};
    const views = {left:false, right:false};
    for (let i = 0; i < batches.length; i += 4) {
        const glass = meshes.get(batches[i]).glass;
        if (!glass || views[glass.side]) continue;
        const first = batches[i + 1];
        const end = first + batches[i + 2];
        for (let j = first; j < end; j++) {
            if (!inView(glass, instances, j * 28, frame, visible)) continue;
            if (glass.side === "both") return {left:true, right:true};
            views[glass.side] = true;
            break;
        }
    }
    return views;
}

// WorldPS leaves a one-pixel margin in logical coordinates. Rounding
// at reduced resolution can bring a bilinear tap into the adjacent tile.
export function atlasTiles(views, width) {
    const scale = width / 1600;
    const split = Math.round(448 * scale);
    return {
        left:views.left || (views.right && 449 * scale < split + .51),
        right:views.right || (views.left && 447 * scale > split - .51)
    };
}
