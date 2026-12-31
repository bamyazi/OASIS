// Bind only sampled images. In particular, the reflection pass cannot
// sample its own output, and the lamp atlas has two different sampler types.
function samplerImage(images, name) {
    if (name === "tex_lampDepth_lampFilter") return images.comparison;
    if (name === "tex_scaledDepth_SPIRV_Cross_DummySampler") return images.shadowMap;
    return images[name.split("_")[1]];
}

export function bindings(gl, programs, images) {
    const passes = {};
    for (const [name, handle] of Object.entries(programs)) {
        gl.useProgram(handle);
        const inputs = [];
        for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); ++i) {
            const uniform = gl.getActiveUniform(handle, i).name;
            if (!uniform.startsWith("tex_")) continue;
            const image = samplerImage(images, uniform);
            if (!image) throw new Error("Unbound texture " + uniform);
            gl.uniform1i(gl.getUniformLocation(handle, uniform), inputs.length);
            inputs.push(image);
        }
        passes[name] = () => {
            gl.useProgram(handle);
            inputs.forEach(({target, texture, sampler}, slot) => {
                gl.activeTexture(gl.TEXTURE0 + slot);
                gl.bindTexture(target, texture);
                gl.bindSampler(slot, sampler || null);
            });
        };
    }
    return passes;
}
