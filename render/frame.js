import { LampShadows } from "./lampShadows.js";
import { VehicleSkin } from "./vehicleSkin.js";
import { WheelMap } from "./wheelMap.js";
import { frustum, instanceSize } from "./mesh.js";
import { drawVisible } from "./visibility.js";
import { waveHeight } from "./oceanGrid.js";
import { reflectionFloor } from "./reflection.js";
import { wingMirrors } from "./wingMirrors.js";

// Match both gates in Crush.deform after neutral skins have been removed.
// Wheels, wrist rotation, waves and cloth still use the same transforms.
function needsSkin(instances, first, amount) {
    const end = (first + amount) * 28;
    for (let i = first * 28 + 24; i < end; i += 28) {
        const kind = instances[i];
        if ((kind === 1 || kind === 4) && instances[i + 2] > 0) return true;
    }
    return false;
}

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
        this.tracks = new WheelMap(gl, images.wheelMap.texture);
        this.lamps = new LampShadows();
        this.selection = new Uint32Array(4);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.constants);
        gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.emitter);
    }

    upload(bytes, scene, frame, items, n, groups, count, prints, left, top, width, height) {
        const batches = new Int32Array(bytes.buffer, groups, count * 4);
        const meshes = this.library.meshes;
        for (let i = 0; i < batches.length; i += 4) {
            if (!meshes.has(batches[i])) this.library.missing.add(batches[i]);
        }
        if (this.library.missing.size) {
            // A skipped draw may contain changes absent from the next rectangle.
            this.tracks.invalidate();
            return null;
        }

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
        const skin = new Float32Array(bytes.buffer, skinStart, 64 * 61 * 4);
        const impacts = new Float32Array(bytes.buffer, skinEnd, 160);
        const instances = this.vehicles.prepare(data, batches, this.library.models.size, skin, impacts);
        gl.bufferData(gl.ARRAY_BUFFER, instances, gl.STREAM_DRAW);
        const rows = this.vehicles.changedRows(skin);
        if (rows) {
            gl.bindTexture(gl.TEXTURE_2D, this.images.skinNodes.texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, rows, gl.RGBA, gl.FLOAT, skin);
        }
        this.tracks.upload(bytes, prints, left, top, width, height);
        const f = new Float32Array(bytes.buffer, frame, 16384);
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
                skinned:needsSkin(instances, first, amount),
                // MirrorPS clips below 6 cm. Use the actual tide translation
                // because the showroom moves the entire backdrop vertically.
                reflected:!mesh.ocean || y + waveHeight(f[67]) >= reflectionFloor,
                reflection:y <= 0 ? mesh.reflection : null,
                draw:(visible, part, mode) => {
                    const secondary = mode && mode !== "surface";
                    const model = secondary && mesh.compact ? mesh.compact : mesh;
                    if (mode === "shadow" || mode === "reflection") part = model.projection ?? part;
                    if (cull && visible) {
                        drawVisible(model, instances, first, amount, this.instances, visible, part, data);
                        return;
                    }
                    const cells = mesh.cells && (x || y || z ? cell => visible(cell, x, y, z) : visible);
                    model.draw(first, amount, this.instances, cells, part);
                }
            });
        }
        const refreshLamps = f[59] > .5 && this.lamps.changed(f, data, batches);
        const wings = f[83] > .5 ? wingMirrors(f, instances, batches, meshes, frustum(f)) : null;
        return {draws, f, refreshLamps, wings};
    }

    lamp(index) {
        this.selection[0] = index;
        const gl = this.gl;
        gl.bindBuffer(gl.UNIFORM_BUFFER, this.emitter);
        gl.bufferData(gl.UNIFORM_BUFFER, this.selection, gl.STREAM_DRAW);
    }
}
