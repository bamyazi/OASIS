// A depth image has separate raw and comparison samplers. Give each
// pairing a distinct texture unit, shared across all programs.
function samplerImage(images, name) {
    if (name === "tex_lampDepth_lampFilter") return images.comparison;
    if (name === "tex_scaledDepth_SPIRV_Cross_DummySampler") return images.shadowMap;
    return images[name.split("_")[1]];
}

export function bindings(gl, programs, images) {
    const passes = {};
    const slots = new Map();
    // Slot zero is scratch space for allocations and frame uploads.
    const limit = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
    for (const [name, handle] of Object.entries(programs)) {
        gl.useProgram(handle);
        for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); ++i) {
            const uniform = gl.getActiveUniform(handle, i).name;
            if (!uniform.startsWith("tex_")) continue;
            const image = samplerImage(images, uniform);
            if (!image) throw new Error("Unbound texture " + uniform);
            if (!slots.has(image)) {
                const slot = slots.size + 1;
                if (slot >= limit) throw new Error("Too many WebGL sampler bindings");
                slots.set(image, slot);
            }
            gl.uniform1i(gl.getUniformLocation(handle, uniform), slots.get(image));
        }
        passes[name] = () => {
            gl.useProgram(handle);
        };
    }

    // Texture handles remain valid across camera and program switches.
    // Resizing replaces render targets in place, so refresh after it.
    function refresh() {
        for (const [image, slot] of slots) {
            gl.activeTexture(gl.TEXTURE0 + slot);
            gl.bindTexture(image.target, image.texture);
            gl.bindSampler(slot, image.sampler ?? null);
        }
        gl.activeTexture(gl.TEXTURE0);
    }
    refresh();
    return {passes, refresh};
}
