import { request, unpack } from "../host/assets.js";
import { Mesh, readPack } from "./mesh.js";

// The optional pack contains only indices into the corresponding body mesh.
// Load alongside the other assets, then let each model use its own slice.
export async function trafficIndices(catalog) {
    const entries = new Map();
    if (!catalog.traffic) return entries;
    const data = new Uint32Array(await unpack(catalog.traffic));
    let start = 0;
    while (start < data.length) {
        const id = data[start++];
        const count = data[start++];
        if (!count || count % 3 || start + count > data.length || !catalog.cars[id - 1])
            throw Error("Invalid traffic pack");
        entries.set(id, data.subarray(start, start + count));
        start += count;
    }
    return entries;
}

export class Library {
    constructor(gl, runtime, catalog, surfaces, traffic, native) {
        this.traffic = traffic;
        this.native = native;
        this.surfaces = surfaces;
        this.gl = gl;
        this.runtime = runtime;
        this.models = new Map(catalog.cars.map((name, id) => [name, id + 1]));
        this.next = this.models.size + 1;
        this.meshes = new Map();
        this.missing = new Set();
        this.route = -1;
    }

    model(name) {
        const id = this.models.get(name);
        if (!id) throw new Error("Unknown car mesh " + name);
        return id;
    }

    upload(pointer, count) {
        const view = this.runtime.localHeapViewU8();
        const id = this.next++;
        this.meshes.set(id, new Mesh(this.gl, this.surfaces, view.subarray(pointer, pointer + count * 48)));
        return id;
    }

    async changeRoute(id) {
        if (id === this.route) return;
        const [bytes, data] = await Promise.all([unpack("route-" + id),
            request("./data/scene-" + id + ".json").then(r => r.json())]);
        this.meshes.get(-1)?.release();
        this.meshes.get(-2)?.release();
        const [road, land] = readPack(this.gl, this.surfaces, bytes, true);
        this.meshes.set(-1, road);
        this.meshes.set(-2, land);
        this.route = id;
        this.metadata = JSON.stringify({Road:-1, Land:-2, Lights:data.lights, Vents:data.vents});
    }

    async loadModels() {
        const queue = [...this.models].filter(([, id]) => this.missing.has(id));
        this.missing.clear();
        async function next(lib) {
            while (queue.length) {
                const [name, id] = queue.pop();
                const [mesh] = readPack(lib.gl, lib.surfaces, await unpack(name), false, {
                    traffic:lib.traffic?.get(id),
                    compact:!lib.native
                });
                lib.meshes.set(id, mesh);
            }
        }
        await Promise.all(Array.from({length: 4}, () => next(this)));
    }

    release() {
        for (const mesh of this.meshes.values()) mesh.release();
        this.meshes.clear();
    }
}
