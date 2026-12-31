import { frustum } from "./mesh.js";
import { lampView } from "./lampView.js";
import { atlasTiles } from "./wingMirrors.js";

// Use the same pixels and primitive order for both vertex programs.
const rigidPass = {
    shadow:"rigidShadow",
    reflection:"rigidReflection",
    rear:"rigidRear",
    VehiclePS:"rigidBody",
    surface:"rigidTrim"
};

// Keep camera, viewport and pass ordering aligned with Renderer/Frame.cpp.
export function pipeline(gl, views, programs, frame) {
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);

    function region(x, y, width, height) {
        gl.viewport(x, y, width, height);
        gl.scissor(x, y, width, height);
    }

    function mirrorRegion(view, x, y, width, height) {
        const scale = view.width / 1600;
        region(Math.round(x * scale), Math.round(y * scale),
            Math.round(width * scale), Math.round(height * scale));
    }

    function begin(view, color = null) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, view.buffer);
        region(0, 0, view.width, view.height);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        if (color) clear(color);
        else gl.clear(gl.DEPTH_BUFFER_BIT);
    }

    function clear(color) {
        gl.clearColor(color[0], color[1], color[2], color[3]);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }

    function fullscreen(program) {
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(null);
        program();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Opaque surfaces populate depth first. Draw the sky at the far
    // plane so covered pixels skip the cloud shader. Glass and particles
    // still need the sky in place before their blending pass.
    function sky() {
        gl.depthRange(1, 1);
        gl.depthMask(false);
        gl.bindVertexArray(null);
        programs.sky();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
        gl.depthRange(0, 1);
    }

    function headlamps(draws, f) {
        begin(views.lamps);
        programs.lamps();
        const casters = draws.filter(group => group.pass === 6);
        for (let i = 0; i < 20; i++) {
            const visible = lampView(f, i);
            if (!visible) continue;
            region(i % 2 * 896, Math.floor(i / 2) * 288, 896, 288);
            frame.lamp(i);
            for (const group of casters) group.draw(visible);
        }
    }

    function opaque(draws, visible, f) {
        // Keep these gates in step with SurfacePrograms.DryDaylight.
        const dryDay = f[59] === 0 && f[67] === 0 && f[73] <= .5 &&
            f[158] === 0 && f[159] === 0;
        // Let the player's body or cockpit occlude the expensive road
        // and terrain shaders. Keep ordering within each material intact.
        const buckets = new Map([["VehiclePS", []]]);
        function add(name, group, part) {
            if (!buckets.has(name)) buckets.set(name, []);
            buckets.get(name).push({group, part});
        }
        for (const group of draws) {
            if (group.pass > 1) continue;
            const mesh = group.mesh;
            if (mesh.parts) {
                for (const part of mesh.parts) add(part.name, group, part);
            } else add(mesh.surface, group);
        }
        for (const [name, batch] of buckets) {
            if (!batch.length) continue;
            const material = name === "RoadPS" && dryDay ? "DayRoadPS" : name;
            let active;
            for (const {group, part} of batch) {
                const program = group.skinned ? material : rigidPass[material] ?? material;
                if (active !== program) programs[program]();
                active = program;
                group.draw(visible, part);
            }
        }
    }

    function geometry(draws, matrix, mode, f) {
        const visible = frustum(matrix);
        const main = mode === "surface";
        const rear = mode === "rear";
        let effects = false;
        let active;
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        if (main) {
            opaque(draws, visible, f);
            sky();
        }
        for (const {pass, draw, reflected, reflection, skinned} of draws) {
            if (mode === "reflection" && !reflected) continue;
            if (main && pass <= 1) continue;
            if (pass === 6 || (mode === "shadow" && pass !== 1)) continue;
            if (pass === 2 && !main) continue;
            if (pass === 5 && !rear) continue;
            if (pass === 4 && !main && !rear) continue;
            if (!effects && ((main && pass >= 2) || (rear && pass >= 4))) {
                effects = true;
                gl.enable(gl.BLEND);
                gl.depthMask(false);
                if (main) programs.effects();
                else programs.rearEffects();
            }
            if (!main && !effects) {
                const program = skinned ? mode : rigidPass[mode] ?? mode;
                if (active !== program) programs[program]();
                active = program;
            }
            draw(visible, mode === "reflection" ? reflection : null, mode);
        }
    }

    function needsReflection(draws, f) {
        // Match Camera and the wetness sources in Pavement, WetAsphalt,
        // Mud and Water. Wing mirrors use their own viewports below.
        const showroom = f[73] > .5;
        const rain = f[67] > 0;
        const dampSoil = f[74] === 4 || f[74] === 6;
        return showroom || rain || dampSoil || draws.some(group => group.mesh.water);
    }

    return function render({draws, f, refreshLamps, wings}) {
        const inside = f[83] > .5;
        const horizon = f.subarray(60, 64);
        if (refreshLamps) headlamps(draws, f);
        begin(views.shadow);
        geometry(draws, f.subarray(32, 48), "shadow");

        const planar = needsReflection(draws, f);
        if (planar || inside) begin(views.reflection, [0, 0, 0, 0]);
        if (planar) {
            const reflected = f.slice(0, 16);
            for (let i = 4; i < 8; ++i) reflected[i] *= -1;
            geometry(draws, reflected, "reflection");
        }
        if (inside) {
            const tiles = atlasTiles(wings, views.reflection.width);
            if (tiles.left) {
                mirrorRegion(views.reflection, 0, 0, 448, 224);
                clear(horizon);
                geometry(draws, f.subarray(104, 120), "left");
            }
            if (tiles.right) {
                mirrorRegion(views.reflection, 448, 0, 448, 224);
                clear(horizon);
                geometry(draws, f.subarray(120, 136), "right");
            }
        }
        begin(views.scene);
        geometry(draws, f.subarray(0, 16), "surface", f);
        if (f[73] === 0) {
            if (inside) mirrorRegion(views.scene, 600, 33, 400, 94);
            else mirrorRegion(views.scene, 520, 27, 560, 106);
            gl.depthMask(true);
            clear(horizon);
            geometry(draws, f.subarray(84, 100), "rear");
        }
        begin(views.glow);
        fullscreen(programs.glow);
        begin(views.screen);
        fullscreen(programs.composite);
    };
}
