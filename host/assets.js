export async function request(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(path + " (" + response.status + ")");
    return response;
}

// Packs use internal gzip framing so ordinary static servers need no
// content-encoding overrides, even when served under a path prefix.
export async function unpack(name) {
    const source = await request("./data/" + encodeURIComponent(name) + ".bin");
    const stream = source.body.pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer();
}

export async function loadFiles(game, catalog, progress) {
    let next = 0;
    let done = 0;
    async function load() {
        while (next < catalog.files.length) {
            const i = next++;
            const bytes = new Uint8Array(await unpack("asset-" + i));
            game.Install(catalog.files[i], bytes);
            progress(++done / catalog.files.length);
        }
    }
    await Promise.all(Array.from({length: 4}, load));
}
