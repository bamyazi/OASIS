// Each track or ocean mesh owns its scratch space. Material and reflection
// passes keep at most one range per original cell, so no resizing is needed.
export class CellDraws {
    constructor(gl, cellCount) {
        this.gl = gl;
        const extension = gl.getExtension("WEBGL_multi_draw");
        this.multi = typeof extension?.multiDrawElementsWEBGL === "function" ? extension : null;
        this.counts = new Int32Array(cellCount);
        this.offsets = new Int32Array(cellCount);
    }

    // Collect contiguous runs before touching the VAO. The input offsets
    // are index counts, while both WebGL entry points take byte offsets.
    collect(cells, first, visible) {
        let size = 0;
        let length = 0;
        let cursor = first;
        for (let i = 0; i < cells.length; i++) {
            const cell = cells[i];
            if (visible(cell)) {
                if (!length) this.offsets[size] = cursor * Uint32Array.BYTES_PER_ELEMENT;
                length += cell.count;
            } else if (length) {
                this.counts[size++] = length;
                length = 0;
            }
            cursor += cell.count;
        }
        if (length) this.counts[size++] = length;
        this.size = size;
        return size;
    }

    submit() {
        const {gl, multi, counts, offsets, size} = this;
        if (size > 1 && multi) {
            multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offsets, 0, size);
            return;
        }
        for (let i = 0; i < size; i++) {
            gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, offsets[i]);
        }
    }
}
