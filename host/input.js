const keys = {Enter:13, NumpadEnter:13, Escape:27, Space:32, ArrowLeft:37, ArrowUp:38,
    ArrowRight:39, ArrowDown:40, Digit1:49, Digit2:50, Digit3:51, F11:122};
for (const k of "ACDEFPQRSW") keys["Key" + k] = k.charCodeAt(0);

export function bindInput(game, audio, onFocus) {
    function key(event) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        const code = keys[event.code];
        if (!code) return;
        if (code !== 122) event.preventDefault();
        if (!event.repeat) game.Key(code, event.type === "keydown");
    }
    function focus() {
        const active = document.hasFocus() && !document.hidden;
        game.Focus(active);
        if (active) audio.resume?.();
        else audio.suspend?.();
        onFocus(active);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", focus);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("pagehide", game.Save);

    const buttonMap = [4096,8192,16384,32768,256,512,0,0,0,16,0,0,1,2,4,8];
    let connected = false;
    return function poll() {
        const pad = navigator.getGamepads?.().find(p => p?.mapping === "standard");
        if (!pad) {
            if (connected) game.Pad(-1, 0, 0, 0, 0);
            connected = false;
            return;
        }
        connected = true;
        let buttons = 0;
        for (let i = 0; i < buttonMap.length; i++) {
            if (pad.buttons[i]?.pressed) buttons |= buttonMap[i];
        }
        if (buttons) audio.resume?.();
        game.Pad(buttons, Math.round(pad.axes[0] * 32767), Math.round(-pad.axes[1] * 32767),
            Math.round(pad.buttons[7].value * 255), Math.round(pad.buttons[6].value * 255));
    };
}
