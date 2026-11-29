/** Pack full-scale panel bounds with a 10 mm edge margin and 10 mm part clearance. */
export function packFabricationSheets(unrolled, widthM, heightM) {
    const margin = 0.01;
    const gap = 0.01;
    const sheetGap = 0.08;
    const epsilon = 1e-8;
    const sheets = [];
    const free = [];
    const bars = [];
    const oversized = [];
    const usableW = widthM - 2 * margin;
    const usableH = heightM - 2 * margin;
    const addSheet = () => {
        const sheetIndex = sheets.length;
        const x = sheetIndex * (widthM + sheetGap);
        sheets.push({ sheetIndex, widthM, heightM, bbox2D: [x, 0, x + widthM, heightM] });
        free.push({ sheetIndex, x: x + margin, y: margin, w: usableW, h: usableH });
    };
    const parts = unrolled.bars.map(bar => {
        const [x, y, right, top] = bar.bbox2D;
        return { bar, x, y, w: right - x, h: top - y };
    }).sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));

    for (const part of parts) {
        const orientations = [
            { w: part.w, h: part.h, rotated: false },
            { w: part.h, h: part.w, rotated: true }
        ].filter(rect => rect.w <= usableW + epsilon && rect.h <= usableH + epsilon);
        if (!orientations.length) {
            oversized.push({ edgeIndex: part.bar.edgeIndex, widthM: part.w, heightM: part.h });
            continue;
        }
        let choice;
        free.forEach((space, index) => {
            for (const rect of orientations) {
                if (rect.w > space.w + epsilon || rect.h > space.h + epsilon) continue;
                const waste = space.w * space.h - rect.w * rect.h;
                if (!choice || waste < choice.waste - epsilon) choice = { index, rect, waste };
            }
        });
        if (!choice) {
            addSheet();
            choice = { index: free.length - 1, rect: orientations[0] };
        }
        const { rect } = choice;
        const [space] = free.splice(choice.index, 1);
        const right = space.w - rect.w - gap;
        const above = space.h - rect.h - gap;
        if (right > epsilon) {
            free.push({ ...space, x: space.x + rect.w + gap, w: right, h: rect.h });
        }
        if (above > epsilon) {
            free.push({ ...space, y: space.y + rect.h + gap, h: above });
        }
        const toSheet = (x, y) => rect.rotated
            ? [space.x + part.h - (y - part.y), space.y + x - part.x]
            : [space.x + x - part.x, space.y + y - part.y];
        bars.push({
            ...part.bar,
            sheetIndex: space.sheetIndex,
            bbox2D: [space.x, space.y, space.x + rect.w, space.y + rect.h],
            quads2D: part.bar.quads2D.map(quad => quad.map(([x, y]) => toSheet(x, y))),
            holes2D: (part.bar.holes2D || []).map(hole => {
                const [x, y] = toSheet(hole.x, hole.y);
                return { ...hole, x, y };
            })
        });
    }
    if (!sheets.length) addSheet();
    bars.sort((a, b) => a.edgeIndex - b.edgeIndex);
    return {
        ...unrolled, bars, sheets, oversized,
        barCount: bars.length,
        sheetCount: sheets.length,
        laserBedSizeM: [widthM, heightM],
        totalUnrolledSurfaceAreaM2: bars.reduce((sum, bar) => sum + (bar.areaM2 || 0), 0)
    };
}
