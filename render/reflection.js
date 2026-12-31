// MirrorPS clips below 0.06 m in world space. Keep 1 cm of slack at
// the boundary. The caller uses this stream only for static track cells
// translated down or left at their original height.
export const reflectionFloor = .05;

function belowFloor(data, vertex) {
    const offset = vertex * 12;
    const material = data[offset + 9];
    // Moving water and cloth can cross the plane after upload.
    return material !== 10 && material !== 34 && material !== 46
        && data[offset + 1] < reflectionFloor;
}

function clipped(data, indices, i) {
    return belowFloor(data, indices[i])
        && belowFloor(data, indices[i + 1])
        && belowFloor(data, indices[i + 2]);
}

// Avoid even a temporary copy on elevated routes. Most track packs
// remove too few triangles to justify a second GPU index stream.
function countClipped(data, indices, cells) {
    let removed = 0;
    let i = 0;
    for (const cell of cells) {
        const end = i + cell.count;
        if (cell.y >= reflectionFloor) {
            i = end;
            continue;
        }
        for (; i < end; i += 3) {
            if (clipped(data, indices, i)) removed += 3;
        }
    }
    return removed;
}

export function reflectedIndices(vertices, indices, cells) {
    const data = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
    const removed = countClipped(data, indices, cells);
    if (removed < indices.length * .05) return null;
    const output = new Uint32Array(indices.length - removed);
    const ranges = [];
    let cursor = 0;
    let i = 0;
    for (const cell of cells) {
        const start = cursor;
        const end = i + cell.count;
        for (; i < end; i += 3) {
            if (clipped(data, indices, i)) continue;
            output[cursor++] = indices[i];
            output[cursor++] = indices[i + 1];
            output[cursor++] = indices[i + 2];
        }
        if (cursor > start) ranges.push({...cell, count:cursor - start});
    }
    return {indices:output, cells:ranges};
}
