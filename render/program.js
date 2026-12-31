import { request } from "../host/assets.js";

// Match the entry pairs in Renderer/Pipelines.cpp. All sources are generated
// from the native HLSL during publishing.
const shared = {
    lamps: ["HeadlampVS", null],
    shadow: ["LightVS", "LightPS"],
    rigidShadow: ["RigidLightVS", "LightPS"],
    reflection: ["MirrorVS", "MirrorPS"],
    rigidReflection: ["RigidMirrorVS", "MirrorPS"],
    left: ["LeftVS", "RearPS"],
    right: ["RightVS", "RearPS"],
    rear: ["RearVS", "RearPS"],
    rigidRear: ["RigidRearVS", "RearPS"],
    rigidBody: ["RigidWorldVS", "VehiclePS"],
    rigidTrim: ["RigidWorldVS", "WorldPS"],
    rearEffects: ["RearVS", "RearEffectPS"],
    sky: ["ScreenVS", "SkyPS"],
    effects: ["WorldVS", "EffectPS"],
    glow: ["ScreenVS", "GlowPS"],
    composite: ["PresentVS", "FinalPS"]
};

async function compile(gl, name) {
    const vertex = name?.endsWith("VS");
    const shader = gl.createShader(vertex ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER);
    let text = "#version 300 es\nvoid main(){}";
    if (name) {
        const entry = name === "PresentVS" ? "ScreenVS" : name;
        text = await (await request("./shaders/" + entry + ".glsl")).text();
        // Render targets use DirectX row order. Only presentation flips to the browser.
        if (name === "PresentVS") text = text.replace("gl_Position.y = -gl_Position.y;", "");
    }
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return [name, shader];
}

export async function programs(gl, report) {
    const groups = await (await request("./shaders/surfaces.json")).json();
    const passes = {};
    for (const name of Object.keys(groups)) passes[name] = ["WorldVS", name];
    passes.surface = ["WorldVS", "WorldPS"];
    Object.assign(passes, shared);
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const names = new Set(Object.values(passes).flat());
    const shaders = new Map(await Promise.all(Array.from(names, name => compile(gl, name))));
    const result = {};
    for (const [pass, entries] of Object.entries(passes)) {
        const handle = gl.createProgram();
        for (const name of entries) gl.attachShader(handle, shaders.get(name));
        gl.linkProgram(handle);
        result[pass] = handle;
    }
    if (parallel) {
        const handles = Object.values(result);
        let pending = handles;
        while (pending.length) {
            if (gl.isContextLost()) throw new Error("Lost WebGL during compilation");
            pending = pending.filter(handle => !gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR));
            report(handles.length - pending.length, handles.length);
            if (pending.length) await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    for (const [name, shader] of shaders) {
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw new Error(name + " " + gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
    }
    for (const [pass, handle] of Object.entries(result)) {
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS))
            throw new Error(pass + " " + gl.getProgramInfoLog(handle));
        for (const [block, binding] of [["Frame", 0], ["LampSelection", 1]]) {
            const index = gl.getUniformBlockIndex(handle, block);
            if (index !== gl.INVALID_INDEX) gl.uniformBlockBinding(handle, index, binding);
        }
    }
    return {handles:result, groups};
}
