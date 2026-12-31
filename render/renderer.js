import { FramePacing } from "./pacing.js";
import { Surfaces } from "./surfaces.js";
import { Library, trafficIndices } from "./library.js";
import { programs } from "./program.js";
import { bindings } from "./bindings.js";
import { materials } from "./materials.js";
import { createTargets } from "./targets.js";
import { pipeline } from "./pipeline.js";
import { Frame } from "./frame.js";

export async function createRenderer(canvas, runtimeTask, catalog, report) {
    const gl = canvas.getContext("webgl2", {alpha:false, antialias:false, powerPreference:"high-performance"});
    if (!gl) throw new Error("WebGL 2 is required. Enable hardware acceleration or try another browser.");
    const {views, images, resize} = createTargets(gl);
    // Full geometry and native render targets are the public default.
    const native = new URLSearchParams(location.search).get("quality") !== "adaptive";
    const pacing = native ? null : new FramePacing();
    const [{handles, groups}, maps, runtime, traffic] = await Promise.all([
        programs(gl, report), materials(gl), runtimeTask, native ? new Map() : trafficIndices(catalog)
    ]);
    const library = new Library(gl, runtime, catalog, new Surfaces(groups), traffic, native);
    const {passes, refresh} = bindings(gl, handles, {...images, ...maps});
    const frame = new Frame(gl, library, images);
    const draw = pipeline(gl, views, passes, frame);
    function render(...args) {
        if (gl.isContextLost()) throw new Error("Lost the WebGL graphics context. Reload to restart.");
        const bytes = runtime.localHeapViewU8();
        // FrameData.Motion.y distinguishes live racing from menus and tours.
        const camera = new Float32Array(bytes.buffer, args[0], 80);
        const racing = camera[73] === 0;
        const wetNight = camera[59] > .5 && camera[67] > 0;
        const scale = pacing?.sample(performance.now(), racing, wetNight);
        if (scale) {
            resize(scale);
            refresh();
        }
        const scene = frame.upload(bytes, views.scene, ...args);
        if (scene) draw(scene);
    }
    return {gl, library, api: {
        upload: library.upload.bind(library),
        model: library.model.bind(library),
        scene: () => library.metadata,
        release: () => library.release(),
        render
    }};
}
