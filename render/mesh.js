import { localExtents } from "./visibility.js";
import { vehicleDetail } from "./vehicleDetail.js";
import { vehicleProjectionIndices } from "./vehicleProjection.js";
import { oceanGrid } from "./oceanGrid.js";
import { reflectedIndices } from "./reflection.js";
import { mirrorGlass } from "./wingMirrors.js";
import { CellDraws } from "./cellDraws.js";

// Vertex and Instance are laid out by Graphics/DrawList.cs. Matrix4x4
// rows become GLSL columns, including translation in the fourth column.
const vertexSize = 48;
export const instanceSize = 112;

function indexBuffer(gl, indices) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return buffer;
}

export class Mesh {
    constructor(gl, surfaces, vertices, indices = null, cells = null, {traffic, projection} = {}) {
        this.gl = gl;
        const ocean = !indices && oceanGrid(vertices);
        if (ocean) {
            vertices = ocean.vertices;
            indices = ocean.indices;
            cells = ocean.cells;
        }
        this.ocean = !!ocean;
        this.cells = cells;
        if (cells) this.cellDraws = new CellDraws(gl, cells.length);
        if (indices && !cells) this.extent = localExtents(vertices, true);
        else if (!indices && vertices.byteLength >= 48 * 96) this.extent = localExtents(vertices);
        this.firstInstance = -1;
        this.count = indices ? indices.length : vertices.byteLength / vertexSize;
        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);
        this.buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
        for (const [slot, n, offset] of [[0,3,0], [1,3,12], [2,4,24], [3,2,40]]) {
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, n, gl.FLOAT, false, vertexSize, offset);
        }
        const split = surfaces.partition(vertices, indices, cells);
        if (traffic) surfaces.appendTraffic(split, vertices, traffic);
        this.parts = split.parts;
        this.surface = split.name;
        this.water = split.name === "WaterPS" || !!split.parts?.some(part => part.name === "WaterPS");
        if (split.name === "VehiclePS" || split.parts?.some(part => part.name === "VehiclePS"))
            this.glass = mirrorGlass(vertices);
        const reflected = cells && !ocean && reflectedIndices(vertices, indices, cells);
        if (reflected) {
            this.reflection = {index:indexBuffer(gl, reflected.indices), cells:reflected.cells, first:0};
        }
        if (projection) {
            this.projection = {index:indexBuffer(gl, projection), first:0, count:projection.length};
        }
        if (split.sorted) this.sorted = indexBuffer(gl, split.sorted);
        if (indices) this.index = indexBuffer(gl, indices);
        this.boundIndex = this.index ?? this.sorted;
        for (let i = 4; i < 11; i++) {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribDivisor(i, 1);
        }
        gl.bindVertexArray(null);
    }

    draw(first, count, instances, visible, part) {
        const cells = part ? part.cells : this.cells;
        const offset = part ? part.first : 0;
        if (cells && !this.cellDraws.collect(cells, offset, visible)) return;

        const gl = this.gl;
        gl.bindVertexArray(this.vao);
        // The frame buffer is orphaned in place. The VAO can keep its
        // instance pointers across cameras and frames with the same offset.
        if (first !== this.firstInstance || instances !== this.instanceBuffer) {
            gl.bindBuffer(gl.ARRAY_BUFFER, instances);
            for (let i = 0; i < 7; i++)
                gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, instanceSize, first * instanceSize + 16 * i);
            this.firstInstance = first;
            this.instanceBuffer = instances;
        }
        // Element buffer bindings belong to this VAO and survive camera
        // switches, even when another mesh has been drawn in between.
        const buffer = part ? part.index ?? this.sorted : this.index;
        if (buffer !== this.boundIndex) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer || null);
            this.boundIndex = buffer;
        }
        if (!part && !this.index) return gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, count);
        if (cells) return this.cellDraws.submit();
        gl.drawElementsInstanced(gl.TRIANGLES, part ? part.count : this.count, gl.UNSIGNED_INT, offset * 4, count);
    }

    release() {
        this.compact?.release();
        this.gl.deleteVertexArray(this.vao);
        this.gl.deleteBuffer(this.buffer);
        if (this.sorted) this.gl.deleteBuffer(this.sorted);
        if (this.reflection) this.gl.deleteBuffer(this.reflection.index);
        if (this.projection) this.gl.deleteBuffer(this.projection.index);
        if (this.index) this.gl.deleteBuffer(this.index);
    }
}

// Each cell contains whole triangles. Use a conservative AABB test against
// the actual view matrix so wide bridges and mountains survive near culling.
export function frustum(vp) {
    // One array per camera. Use doubles to preserve the original
    // JS plane tests at far-away cell boundaries.
    const planes = new Float64Array(6 * 4);
    let cursor = 0;
    for (let i = 0; i < 3; i++) {
        for (let sign = -1; sign <= 1; sign += 2) {
            planes[cursor++] = vp[3] + sign * vp[i];
            planes[cursor++] = vp[7] + sign * vp[i + 4];
            planes[cursor++] = vp[11] + sign * vp[i + 8];
            planes[cursor++] = vp[15] + sign * vp[i + 12];
        }
    }
    return (cell, x = 0, y = 0, z = 0) => {
        for (let i = 0; i < planes.length; i += 4) {
            const a = planes[i];
            const b = planes[i + 1];
            const c = planes[i + 2];
            const d = planes[i + 3];
            if ((a >= 0 ? cell.maxX : cell.x) * a + (b >= 0 ? cell.maxY : cell.y) * b
                + (c >= 0 ? cell.maxZ : cell.z) * c + d + x * a + y * b + z * c < 0) return false;
        }
        return true;
    };
}

export function readPack(gl, surfaces, bytes, scenery, {traffic, compact = false} = {}) {
    const ints = new Uint32Array(bytes);
    const floats = new Float32Array(bytes);
    let i = 0;
    const result = [];
    while (i < ints.length) {
        const size = ints[i++];
        const count = ints[i++];
        const cells = [];
        for (let j = 0; j < size; j++) {
            cells.push({x:floats[i++], y:floats[i++], z:floats[i++], maxX:floats[i++],
                maxY:floats[i++], maxZ:floats[i++], count:ints[i++]});
        }
        const length = ints[i++] * 12;
        const vertices = new Uint8Array(bytes, i * 4, length * 4);
        i += length;
        const indices = new Uint32Array(bytes, i * 4, count);
        i += count;
        const detail = !scenery && compact && vehicleDetail(vertices, indices);
        const projection = !scenery && !detail && vehicleProjectionIndices(vertices, indices);
        const mesh = new Mesh(gl, surfaces, vertices, indices, scenery ? cells : null, {traffic, projection});
        if (detail) mesh.compact = new Mesh(gl, surfaces, detail.vertices, detail.indices);
        result.push(mesh);
    }
    return result;
}
