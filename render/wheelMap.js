// The texture is shared by all mirrors and the main camera. The managed
// window marks tile-aligned rectangles, with 2048 bytes between rows.
const size = 2048;

export class WheelMap {
    constructor(gl, texture) {
        this.gl = gl;
        this.texture = texture;
        this.invalidate();
    }

    invalidate() {
        this.full = true;
    }

    upload(bytes, source, x, y, width, height) {
        if (!source) {
            this.invalidate();
            return;
        }
        if (this.full || width === undefined) {
            x = 0;
            y = 0;
            width = size;
            height = size;
        }
        if (!width || !height) return;
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        if (width !== size) gl.pixelStorei(gl.UNPACK_ROW_LENGTH, size);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, width, height,
            gl.RED, gl.UNSIGNED_BYTE, bytes, source + y * size + x);
        if (width !== size) gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
        this.full = false;
    }
}
