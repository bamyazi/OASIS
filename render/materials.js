import { request } from "../host/assets.js";

async function loadLayer(gl, texture, name, layer, w, h, hdr) {
    if (name.endsWith(".png.bin")) return;
    const response = await request("./materials/" + name);
    const target = gl.TEXTURE_2D_ARRAY;
    if (hdr) {
        const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
        const words = new Uint16Array(await new Response(stream).arrayBuffer());
        gl.bindTexture(target, texture);
        gl.texSubImage3D(target, 0, 0, 0, layer, w, h, 1, gl.RGBA, gl.HALF_FLOAT, words);
        return;
    }
    const image = await createImageBitmap(await response.blob(), {
        colorSpaceConversion:"none", premultiplyAlpha:"none"
    });
    gl.bindTexture(target, texture);
    gl.texSubImage3D(target, 0, 0, 0, layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
}

async function cutoutLevels(gl, texture, name, layer, size) {
    const response = await request("./materials/" + name);
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const pixels = new Uint8Array(await new Response(stream).arrayBuffer());
    const target = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(target, texture);
    let offset = 0;
    for (let level = 0; size >= 1; level++, size /= 2) {
        gl.texSubImage3D(target, level, 0, 0, layer, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels, offset);
        offset += size * size * 4;
    }
    if (offset !== pixels.length) throw new Error("Incomplete mip chain " + name);
}

async function materialArray(gl, name, files) {
    const texture = gl.createTexture();
    const target = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(target, texture);
    const hdr = name === "panorama";
    const w = hdr ? 2048 : Number(name.slice(3));
    const h = hdr ? 1024 : w;
    const levels = hdr ? 1 : 1 + Math.log2(w);
    gl.texStorage3D(target, levels, hdr ? gl.RGBA16F : gl.RGBA8, w, h, files.length);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, hdr ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (hdr) {
        gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else {
        const filter = gl.getExtension("EXT_texture_filter_anisotropic");
        if (filter) gl.texParameterf(target, filter.TEXTURE_MAX_ANISOTROPY_EXT,
            Math.min(8, gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }
    // Keep decoded images short-lived even on machines with shared GPU memory.
    let index = 0;
    async function load() {
        while (index < files.length) {
            const layer = index++;
            await loadLayer(gl, texture, files[layer], layer, w, h, hdr);
        }
    }
    await Promise.all([load(), load(), load()]);
    gl.bindTexture(target, texture);
    if (!hdr) gl.generateMipmap(target);
    // Use the native alpha-aware mipmaps after the GPU builds the opaque layers.
    for (const [layer, file] of files.entries()) {
        if (file.endsWith(".png.bin")) await cutoutLevels(gl, texture, file, layer, w);
    }
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Could not upload material array " + name);
    return {target, texture};
}

export async function materials(gl) {
    const manifest = await (await request("./materials/textures.json")).json();
    const entries = {};
    for (const [name, files] of Object.entries(manifest))
        entries[name] = await materialArray(gl, name, files);
    return entries;
}
