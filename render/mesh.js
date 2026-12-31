import { localExtents } from "./visibility.js";
import { vehicleDetail } from "./vehicleDetail.js";

// Vertex and Instance are laid out by Graphics/DrawList.cs. Matrix4x4
// rows become GLSL columns, including translation in the fourth column.
const vertexSize = 48;
export const instanceSize = 112;

export class Mesh {
    constructor(gl, surfaces, vertices, indices = null, cells = null, traffic = null) {
        this.gl = gl;
        this.cells = cells;
        this.extent = !indices && vertices.byteLength >= 48 * 96 ? localExtents(vertices) : null;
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
        if (split.sorted) {
            this.sorted = gl.createBuffer();
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.sorted);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, split.sorted, gl.STATIC_DRAW);
        }
        if (indices) {
            this.index = gl.createBuffer();
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        }
        for (let i = 4; i < 11; i++) {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribDivisor(i, 1);
        }
        gl.bindVertexArray(null);
    }

    draw(first, count, instances, visible, part) {
        const gl = this.gl;
        gl.bindVertexArray(this.vao);
        // The frame buffer is orphaned in place. The VAO can keep its
        // instance pointers across cameras and frames with the same offset.
        if (first !== this.firstInstance) {
            gl.bindBuffer(gl.ARRAY_BUFFER, instances);
            for (let i = 0; i < 7; i++)
                gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, instanceSize, first * instanceSize + 16 * i);
            this.firstInstance = first;
        }
        if (this.sorted) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part ? this.sorted : this.index || null);
        if (!part && !this.index) return gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, count);
        const cells = part ? part.cells : this.cells;
        let offset = part ? part.first : 0;
        if (!cells) {
            gl.drawElementsInstanced(gl.TRIANGLES, part ? part.count : this.count, gl.UNSIGNED_INT, offset * 4, count);
            return;
        }
        let length = 0;
        for (const cell of cells) {
            if (visible(cell)) {
                length += cell.count;
                continue;
            }
            if (length) gl.drawElements(gl.TRIANGLES, length, gl.UNSIGNED_INT, offset * 4);
            offset += length + cell.count;
            length = 0;
        }
        if (length) gl.drawElements(gl.TRIANGLES, length, gl.UNSIGNED_INT, offset * 4);
    }

    release() {
        this.compact?.release();
        this.gl.deleteVertexArray(this.vao);
        this.gl.deleteBuffer(this.buffer);
        if (this.sorted) this.gl.deleteBuffer(this.sorted);
        if (this.index) this.gl.deleteBuffer(this.index);
    }
}

// Each cell contains whole triangles. Use a conservative AABB test against
// the actual view matrix so wide bridges and mountains survive near culling.
export function frustum(vp) {
    const planes = [];
    for (let i = 0; i < 3; i++) {
        for (const sign of [-1, 1]) {
            const a = vp[3] + sign * vp[i];
            const b = vp[7] + sign * vp[i + 4];
            const c = vp[11] + sign * vp[i + 8];
            const d = vp[15] + sign * vp[i + 12];
            planes.push({a, b, c, d});
        }
    }
    return (cell, x = 0, y = 0, z = 0) => {
        for (const {a,b,c,d} of planes) {
            if ((a >= 0 ? cell.maxX : cell.x) * a + (b >= 0 ? cell.maxY : cell.y) * b
                + (c >= 0 ? cell.maxZ : cell.z) * c + d + x * a + y * b + z * c < 0) return false;
        }
        return true;
    };
}

export function readPack(gl, surfaces, bytes, scenery, traffic) {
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
        const mesh = new Mesh(gl, surfaces, vertices, indices, scenery ? cells : null, traffic);
        const detail = !scenery && vehicleDetail(vertices, indices);
        if (detail) mesh.compact = new Mesh(gl, surfaces, detail.vertices, detail.indices);
        result.push(mesh);
    }
    return result;
}
