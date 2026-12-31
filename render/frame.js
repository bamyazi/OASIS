import { LampShadows } from "./lampShadows.js";
import { VehicleSkin } from "./vehicleSkin.js";
import { instanceSize } from "./mesh.js";
import { drawVisible } from "./visibility.js";

// FrameUpload is pinned by C# only during render(). No view of WASM memory
// survives a frame or crosses an await.
export class Frame {
    constructor(gl, library, images) {
        this.gl = gl;
        this.library = library;
        this.images = images;
        this.block = new Uint8Array(2336);
        this.conditions = new Float32Array(this.block.buffer, 68 * 4, 2);
        this.constants = gl.createBuffer();
        this.emitter = gl.createBuffer();
        this.instances = gl.createBuffer();
        this.vehicles = new VehicleSkin();
        this.lamps = new LampShadows();
        this.selection = new Uint32Array(4);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.constants);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.emitter);
    }

    upload(bytes, scene, frame, items, n, groups, count, prints) {
        const batches = new Int32Array(bytes.buffer, groups, count * 4);
        const meshes = this.library.meshes;
        for (let i = 0; i < batches.length; i += 4) {
            if (!meshes.has(batches[i])) this.library.missing.add(batches[i]);
        }
        if (this.library.missing.size) return null;

        const gl = this.gl;
        const data = new Float32Array(bytes.buffer, items, n * (instanceSize / 4));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
        gl.bindBuffer(gl.UNIFORM_BUFFER, this.constants);
        // Split the skin nodes out of FrameUpload for the mobile uniform limit.
        const skinStart = frame + 1280;
        const skinEnd = skinStart + 3848 * 16;
        this.block.set(bytes.subarray(frame, skinStart));
        this.block.set(bytes.subarray(skinEnd, skinEnd + 1056), 1280);
        this.conditions[0] = 1 / scene.width;
        this.conditions[1] = 1 / scene.height;
        gl.bufferData(gl.UNIFORM_BUFFER, this.block, gl.STREAM_DRAW);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.images.skinNodes.texture);
        const skin = new Float32Array(bytes.buffer, skinStart, 64 * 61 * 4);
        const impacts = new Float32Array(bytes.buffer, skinEnd, 160);
        const instances = this.vehicles.prepare(data, batches, this.library.models.size, skin, impacts);
        gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STREAM_DRAW);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 61, gl.RGBA, gl.FLOAT, skin);
        if (prints) {
            gl.bindTexture(gl.TEXTURE_2D, this.images.wheelMap.texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, 2048, gl.RED, gl.UNSIGNED_BYTE, bytes, prints);
        }
        const draws = [];
        for (let i = 0; i < batches.length; i += 4) {
            const mesh = meshes.get(batches[i]);
            const first = batches[i + 1];
            const vehicle = batches[i] > 0 && batches[i] <= this.library.models.size;
            const amount = batches[i + 2];
            const offset = first * (instanceSize / 4) + 12;
            const x = data[offset], y = data[offset + 1], z = data[offset + 2];
            const pass = batches[i + 3];
            const cull = vehicle || (pass <= 1 && mesh.extent && amount * mesh.count >= 6000);
            draws.push({
                pass,
                mesh,
                draw:(visible, part, secondary) => {
                    // The main camera always gets the original silhouette, even
                    // if another instance of this model enters or leaves view.
                    const model = secondary && mesh.compact ? mesh.compact : mesh;
                    if (cull && visible) {
                        drawVisible(model, data, first, amount, this.instances, visible, part);
                        return;
                    }
                    const cells = mesh.cells && (cell => visible(cell, x, y, z));
                    model.draw(first, amount, this.instances, cells, part);
                }
            });
        }
        const f = new Float32Array(bytes.buffer, frame, 16384);
        const refreshLamps = f[59] > .5 && this.lamps.changed(f, data, batches);
        return {draws, f, refreshLamps};
    }

    lamp(index) {
        this.selection[0] = index;
        const gl = this.gl;
        gl.bindBuffer(gl.UNIFORM_BUFFER, this.emitter);
        gl.bufferData(gl.UNIFORM_BUFFER, this.selection, gl.STREAM_DRAW);
    }
}
