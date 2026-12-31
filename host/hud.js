const rad = Math.PI / 180;
const css = c => "#" + ((c >>> 0).toString(16).padStart(8, "0").slice(2)) + (c >>> 24).toString(16).padStart(2, "0");

export function createHud(canvas) {
    const ctx = canvas.getContext("2d");
    ctx.lineJoin = "round";

    function text(label, x, y, size, color, display, align) {
        ctx.save();
        ctx.translate(x, y);
        ctx.font = display
            ? size + 'px Impact, "Arial Black", sans-serif'
            : 'bold ' + size + 'px "Segoe UI", Arial, sans-serif';
        ctx.textBaseline = "top";
        ctx.fillStyle = css(color);
        if (display) ctx.transform(1, 0, -.16, 1, size * .165, 0);
        // Match the top bearings used by DrawString in the native Canvas.
        const top = display ? size * .12 + Math.max(0, size - 80) * .055 : size * .26;
        ctx.fillText(label, align ? -align * ctx.measureText(label).width : 0, top);
        ctx.restore();
    }

    function arc(a, i) {
        const [x, y, w, h, start, sweep] = a.slice(i, i + 6);
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, start * rad, (start + sweep) * rad);
    }

    function shape(op, color, end, angle, width, a) {
        const [x, y, w, h, s] = a;
        let paint = css(color);
        ctx.beginPath();
        switch (op) {
            case "clear": return ctx.clearRect(0, 0, canvas.width, canvas.height);
            case "save": return ctx.save();
            case "restore": return ctx.restore();
            case "translate": return ctx.translate(x, y);
            case "rotate": return ctx.rotate(x * rad);
            case "scale": return ctx.scale(x, y);
            case "rect":
            case "gradient": ctx.rect(x, y, w, h); break;
            case "slab":
                ctx.moveTo(x + s, y);
                ctx.lineTo(x + w + s, y);
                ctx.lineTo(x + w, y + h);
                ctx.lineTo(x, y + h);
                break;
            case "roundLine":
            case "line":
            case "polygon":
                ctx.moveTo(x, y);
                for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
                if (op === "polygon") ctx.closePath();
                break;
            case "clip":
            case "ellipse":
                ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
                if (op === "clip") return ctx.clip();
                break;
            case "rounded": ctx.roundRect(x, y, w, h, s); break;
            case "arc": arc(a, 0); break;
            case "arcs":
                for (let i = 0; i < a.length; i += 6) arc(a, i);
                ctx.closePath();
                break;
            default: throw new Error("Unknown HUD operation " + op);
        }
        if (op === "gradient" || end && color !== end) {
            const dx = Math.cos(angle * rad) * w;
            const dy = Math.sin(angle * rad) * (op === "arcs" ? 116 : h);
            paint = ctx.createLinearGradient(x, y, x + dx, y + dy);
            paint.addColorStop(0, css(color));
            paint.addColorStop(1, css(end));
        }
        if (width > 0) {
            ctx.lineCap = op === "roundLine" ? "round" : "butt";
            ctx.strokeStyle = paint;
            ctx.lineWidth = width;
            ctx.stroke();
        } else {
            ctx.fillStyle = paint;
            ctx.fill();
        }
    }
    return { text, shape };
}
