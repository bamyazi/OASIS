// Native viewports and texture dimensions, in logical game pixels.
export function texture2D(gl, w, h, format, filter = gl.LINEAR) {
    const target = gl.TEXTURE_2D;
    const texture = gl.createTexture();
    gl.bindTexture(target, texture);
    gl.texStorage2D(target, 1, format, w, h);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {target, texture};
}

function target(gl, width, height, depthOnly = false, depth = null) {
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    const image = depthOnly
        ? texture2D(gl, width, height, gl.DEPTH_COMPONENT32F, gl.NEAREST)
        : texture2D(gl, width, height, gl.RGBA16F);
    const attachment = depthOnly ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, image.texture, 0);
    if (depthOnly) {
        gl.drawBuffers([gl.NONE]);
        gl.readBuffer(gl.NONE);
    }
    if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error("Unsupported WebGL framebuffer format");
    return {buffer, image, width, height};
}

function comparison(gl) {
    const sampler = gl.createSampler();
    gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(sampler, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return sampler;
}

export function createTargets(gl) {
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float"))
        throw new Error("The browser needs WebGL 2 with HDR render targets.");
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, 1600, 900);
    // Only reduced scenes need a second depth buffer. At full size the
    // reflection and main passes can share the same storage.
    const reflectionDepth = gl.createRenderbuffer();
    const views = {
        lamps:target(gl, 1792, 2880, true),
        shadow:target(gl, 2048, 2048, true),
        reflection:target(gl, 1600, 900, false, depth),
        scene:target(gl, 1600, 900, false, depth),
        glow:target(gl, 400, 225),
        screen:{buffer:null, width:1600, height:900}
    };
    const filter = comparison(gl);
    const images = {
        shadowMap:views.shadow.image,
        lampDepth:views.lamps.image,
        comparison:{...views.lamps.image, sampler:filter},
        scaledDepth:{...views.shadow.image, sampler:filter},
        mirrorMap:views.reflection.image,
        scene:views.scene.image,
        glow:views.glow.image,
        wheelMap:texture2D(gl, 2048, 2048, gl.R8),
        skinNodes:texture2D(gl, 64, 61, gl.RGBA32F, gl.NEAREST)
    };
    function resize(scale) {
        const width = 1600 * scale;
        const height = 900 * scale;
        // Tone-map at the same resolution as the world, then let the
        // browser upscale the result behind the independent 900p HUD.
        gl.canvas.width = width;
        gl.canvas.height = height;
        views.screen.width = width;
        views.screen.height = height;
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, width, height);
        // Bindings hold references to the image objects. Replace their
        // storage without invalidating sampler lists or the static maps.
        function replace(view, w, h, attachment) {
            if (view.width === w && view.height === h) return;
            const next = target(gl, w, h, !attachment, attachment);
            gl.deleteFramebuffer(view.buffer);
            gl.deleteTexture(view.image.texture);
            view.buffer = next.buffer;
            view.width = w;
            view.height = h;
            view.image.texture = next.image.texture;
        }
        replace(views.scene, width, height, depth);
        // Wet roads and water already filter the planar image. Keep the
        // resolution budget on the cars and the surface in front of them.
        const reflected = scale === 1 ? 1 : scale >= .9 ? .7 : .6;
        const w = 1600 * reflected;
        const h = 900 * reflected;
        if (scale !== 1 && views.reflection.width !== w) {
            gl.bindRenderbuffer(gl.RENDERBUFFER, reflectionDepth);
            gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h);
        }
        replace(views.reflection, w, h, scale === 1 ? depth : reflectionDepth);
        const shadow = scale === 1 ? 2048 : scale >= .9 ? 1536 : scale >= .8 ? 1280 : 1024;
        replace(views.shadow, shadow, shadow, null);
        images.scaledDepth.texture = views.shadow.image.texture;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return {views, images, resize};
}
