// Stable, non-repeating RGB colours indexed by fabrication panel ID.
const colours = [];
const used = new Set();
export function panelColor(id) {
    const index = Math.max(0, Math.trunc(id));
    while (colours.length <= index) {
        const n = colours.length;
        const h = (n * 0.618033988749895) % 1;
        const s = 0.58 + (n % 3) * 0.10, l = 0.48 + (Math.floor(n / 3) % 3) * 0.08;
        const a = s * Math.min(l, 1 - l);
        const channel = offset => {
            const k = (offset + h * 12) % 12;
            return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
        };
        let rgb = (channel(0) << 16) | (channel(8) << 8) | channel(4);
        while (used.has(rgb)) rgb = (rgb + 1) & 0xffffff;
        used.add(rgb); colours.push(rgb);
    }
    return colours[index];
}
