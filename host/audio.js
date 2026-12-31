// The C# mixers still synthesize every sample. Web Audio plays scheduled
// blocks independently of the display refresh and graphics driver.
export function createAudio(runtime) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return { enabled: () => false, start() {} };
    const ctx = new Audio({sampleRate: 48000, latencyHint: "interactive"});
    const buses = Array.from({length: 3}, () => {
        const output = ctx.createGain();
        output.connect(ctx.destination);
        return {output, next: 0, playing: new Set()};
    });

    function available(channel) {
        if (ctx.state !== "running") return 0;
        const ahead = Math.max(0, buses[channel].next - ctx.currentTime);
        // Music can queue further ahead. Keep driving feedback responsive.
        const target = channel === 0 ? .3 : .155;
        return Math.max(0, Math.ceil((target - ahead) * 48000 / 1024));
    }
    function enqueue(channel, pointer, length) {
        if (ctx.state !== "running") return;
        const frames = length / 2;
        const pcm = runtime.localHeapViewI16();
        const buffer = ctx.createBuffer(2, frames, channel === 2 ? 44100 : 48000);
        for (let ch = 0; ch < 2; ch++) {
            const target = buffer.getChannelData(ch);
            const start = (pointer >>> 1) + ch;
            for (let i = 0; i < frames; i++) target[i] = pcm[start + i * 2] / 32768;
        }
        const bus = buses[channel];
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(bus.output);
        source.onended = () => bus.playing.delete(source);
        bus.playing.add(source);
        const when = channel === 2 ? ctx.currentTime : Math.max(ctx.currentTime + .004, bus.next);
        source.start(when);
        bus.next = when + buffer.duration;
    }
    function reset(channel) {
        const bus = buses[channel];
        for (const node of bus.playing) node.stop();
        bus.playing.clear();
        bus.next = 0;
    }
    function gain(channel, value) {
        buses[channel].output.gain.value = value;
    }
    function resume() {
        if (ctx.state === "suspended") ctx.resume().catch(console.warn);
    }
    let timer;
    function start(mix, fail) {
        // Use the same JS thread as the race so the mixer always reads a
        // complete physics step, including while a new track downloads.
        timer = setInterval(() => {
            if (ctx.state !== "running") return;
            try {
                mix();
            } catch (error) {
                clearInterval(timer);
                fail(error);
            }
        }, 20);
    }
    function close() {
        clearInterval(timer);
        window.removeEventListener("pointerdown", resume);
        window.removeEventListener("keydown", resume);
        return ctx.close();
    }
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    return {enabled: () => ctx.state !== "closed", enqueue, available, gain, reset,
        suspend: () => ctx.suspend(), resume, start, close};
}
