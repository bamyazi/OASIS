import { dotnet } from "./_framework/dotnet.js";
import { createAudio } from "./host/audio.js";
import { FrameQueue } from "./host/frameQueue.js";
import { FrameClock } from "./host/frameClock.js";
import { bindInput } from "./host/input.js";
import { createHud } from "./host/hud.js";
import { request, loadFiles } from "./host/assets.js";
import { createRenderer } from "./render/renderer.js";

const panel = document.querySelector("#loading");
const message = document.querySelector("#status");
const progress = document.querySelector("progress");
const reload = document.querySelector("button");
const storageKey = "oasis-racing.profile";
reload.onclick = () => location.reload();

function loading(label, value) {
    panel.hidden = false;
    message.textContent = label;
    progress.value = value;
}
function stop(reason) {
    panel.hidden = false;
    message.textContent = reason;
    reload.hidden = false;
    progress.hidden = true;
}
function fail(error) {
    console.error(error);
    stop(error.message || String(error));
}
function storage(value) {
    try {
        if (value === undefined) return localStorage.getItem(storageKey) || "";
        localStorage.setItem(storageKey, value);
    } catch {
        document.querySelector("#warning").hidden = false;
        return "";
    }
}

async function startEngine(boot, catalog, report) {
    const runtime = await boot;
    const name = runtime.getConfig().mainAssemblyName;
    const game = (await runtime.getAssemblyExports(name)).Overtide.Web.Host.Program;
    const audio = createAudio(runtime);
    const hud = createHud(document.querySelector("#hud"));
    await loadFiles(game, catalog, report);
    return {runtime, audio, hud, game, name};
}

async function start() {
    const catalog = await (await request("./data/catalog.json")).json();
    document.title = catalog.title;
    document.querySelector("h1").textContent = catalog.title.toUpperCase();
    loading("STARTING ENGINE", 8);
    const boot = dotnet.create();
    const started = performance.now();
    let files = 0;
    function compiling(ready, count) {
        if (files < 1 || ready === count) return;
        const elapsed = Math.round((performance.now() - started) / 1000);
        loading("COMPILING SHADERS   " + ready + " / " + count + "   ·   " + elapsed + " S", 45 + 24 * ready / count);
    }
    const [renderer, {runtime, audio, hud, game, name}] = await Promise.all([
        createRenderer(document.querySelector("#world"), boot, catalog, compiling),
        startEngine(boot, catalog, fraction => {
            files = fraction;
            loading(fraction < 1 ? "LOADING SOUND AND VEHICLES" : "PREPARING GRAPHICS", 12 + fraction * 33);
        })
    ]);
    runtime.setModuleImports("game", {gpu:renderer.api, audio, hud, save:storage});
    await runtime.runMain(name, []);
    loading("PREPARING GRID", 70);
    game.Start(storage());
    let running = true;
    let active = document.hasFocus() && !document.hidden;
    const queue = new FrameQueue(renderer.gl);
    const clock = new FrameClock();
    audio.start(() => {
        if (running && active) game.MixAudio();
    }, fail);
    const poll = bindInput(game, audio, value => {
        active = value;
        queue.reset();
        clock.reset();
    });

    async function frame(now) {
        if (!running) return;
        if (active || !panel.hidden) {
            poll();
            const route = game.Update(clock.advance(now));
            if (route < 0) {
                running = false;
                queue.reset();
                game.Stop();
                audio.close?.();
                stop("SESSION ENDED");
                reload.textContent = "PLAY AGAIN";
                return;
            }
            const library = renderer.library;
            if (route !== library.route) {
                loading(catalog.routes[route], 78);
                await library.changeRoute(route);
                clock.reset();
            }
            game.Draw();
            if (library.missing.size) {
                loading("PREPARING VEHICLES", 92);
                await library.loadModels();
                game.Draw();
                clock.reset();
            }
            queue.submitted();
            panel.hidden = true;
        }
        requestAnimationFrame(tick);
    }
    function tick(now) {
        if (active && !queue.ready()) {
            setTimeout(tick, 2);
            return;
        }
        frame(queue.sample(now, performance.now())).catch(fail);
    }
    requestAnimationFrame(tick);
}

start().catch(fail);
