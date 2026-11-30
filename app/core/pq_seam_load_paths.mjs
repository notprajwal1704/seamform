const key = (a, b) => a < b ? a + ':' + b : b + ':' + a;

// Match buildUnrolledPatterns: graph panels use bar grids; host panels use loop steps.
// Display loop colours may split a bar and must not define fabrication boundaries.
export function fabricationPanelAssignments(solid, settings = {}) {
    const panel = new Map();
    const surfaceOnly = solid.isHostMeshTile || !solid.barQuadGrids?.some(grid => grid?.length);
    if (!surfaceOnly) {
        solid.barQuadGrids.forEach((grid, id) => {
            for (const row of grid || []) {
                for (const face of row || []) if (solid.quads[face]) panel.set(face, id);
            }
        });
    } else {
        (settings.loops || []).forEach((loop, id) => {
            for (const step of loop.steps || []) {
                if (solid.quads[step.qIdx]) panel.set(step.qIdx, id);
            }
        });
    }
    return { panel, surfaceOnly };
}

export function classifyPanelSeams(solid, settings, resolveColumn) {
    const { vertices, quads, barQuadGrids } = solid;
    const { panel, surfaceOnly } = fabricationPanelAssignments(solid, settings);
    const cut = new Set();
    if (!surfaceOnly) {
        barQuadGrids.forEach((grid, i) => {
            if (!grid?.[0]?.length) return;
            const col = resolveColumn(vertices, quads, grid, { ...settings, barIndex: i });
            for (const row of grid) {
                const face = quads[row[col]];
                if (face) cut.add(key(face[0], face[3]));
            }
        });
    } else {
        settings.loops?.forEach((loop, i) => {
            if (!loop.isClosed || !loop.steps.length) return;
            const count = loop.steps.length;
            const offset = Math.trunc(settings.loopSeamOffsets?.[i] ?? settings.seamOffset ?? 0);
            const step = loop.steps[((offset % count) + count) % count];
            const face = quads[step.qIdx];
            if (face) cut.add(key(face[step.enterSide], face[(step.enterSide + 1) % 4]));
        });
    }
    const provisional = surfaceOnly && panel.size === 0;
    const polygons = quads.concat(solid.triangles || []);
    polygons.forEach((_, face) => {
        if (!panel.has(face)) panel.set(face, provisional ? face : null);
    });
    // Only shared edges can separate adjoining panels. Open rims are excluded.
    const edges = new Map();
    polygons.forEach((ids, face) => ids.forEach((a, i) => {
        const b = ids[(i + 1) % ids.length];
        if (a === b) return;
        const id = key(a, b);
        if (!edges.has(id)) edges.set(id, { id, a, b, faces: [] });
        edges.get(id).faces.push(face);
    }));
    const seams = [...edges.values()].filter(edge => {
        if (edge.faces.length !== 2 || edge.faces[0] === edge.faces[1]) return false;
        const [a, b] = edge.faces.map(face => panel.get(face));
        return cut.has(edge.id) || (a !== null && b !== null && a !== b);
    });
    return { panel, cut, polygons, surfaceOnly, provisional, seams };
}

export function traceSeamLoads(solid, settings, resolveColumn, loadN, contactBand = 0.01, contactScope = 'auto') {
    const { vertices } = solid;
    const { panel, cut, polygons, surfaceOnly, provisional, seams: classifiedSeams } = classifyPanelSeams(solid, settings, resolveColumn);
    const seamIds = new Set(classifiedSeams.map(edge => edge.id));
    if (panel.size === 0) return { error: 'No mesh faces found. Build the PQ mesh first.' };

    const faces = [];
    const edges = new Map();
    let top = -Infinity;
    let bottom = Infinity;
    for (const [face, piece] of panel) {
        const index = faces.length;
        const ids = polygons[face];
        const points = ids.map(id => vertices[id]);
        const center = points[0].clone().set(0, 0, 0);
        for (const point of points) {
            center.add(point);
            top = Math.max(top, point.z);
            bottom = Math.min(bottom, point.z);
        }
        center.multiplyScalar(1 / points.length);
        faces.push({ center, piece, points, links: [], topContact: 0, grounded: false });
        ids.forEach((a, i) => {
            const b = ids[(i + 1) % ids.length];
            if (a === b) return;
            const id = key(a, b);
            if (!edges.has(id)) edges.set(id, { id, a, b, faces: [] });
            edges.get(id).faces.push(index);
        });
    }
    if (top - bottom < 1e-7) return { error: 'The mesh needs separate top and bottom contact zones.' };

    const links = [];
    const used = new Set();
    for (const edge of edges.values()) {
        const a = vertices[edge.a], b = vertices[edge.b];
        const length = a.distanceTo(b);
        if (length < 1e-9) continue;
        if (edge.faces.length !== 2) continue;
        const [u, v] = edge.faces;
        if (u === v) continue;
        const seam = seamIds.has(edge.id);
        if (seam) used.add(edge.id);
        // Scalar conductance is proportional to edge width over travel distance.
        const g = length / Math.max(1e-7, faces[u].center.distanceTo(faces[v].center));
        const link = { ...edge, u, v, seam, g };
        links.push(link);
        faces[u].links.push(link);
        faces[v].links.push(link);
    }

    const groups = [];
    const seen = new Set();
    for (let i = 0; i < faces.length; i++) {
        if (seen.has(i)) continue;
        const group = [i];
        seen.add(i);
        for (let j = 0; j < group.length; j++) {
            const here = group[j];
            for (const link of faces[here].links) {
                const other = link.u === here ? link.v : link.u;
                if (!seen.has(other)) { seen.add(other); group.push(other); }
            }
        }
        groups.push(group);
    }
    const perPiece = groups.length > 1 && (contactScope === 'piece' || (contactScope === 'auto' && surfaceOnly));
    const contactGroups = perPiece ? groups : [faces.map((_, i) => i)];
    const loadPoints = [];
    let pointTop = false;
    let pointBottom = false;
    for (const group of contactGroups) {
        let high = -Infinity;
        let low = Infinity;
        for (const i of group) {
            for (const p of faces[i].points) {
                high = Math.max(high, p.z);
                low = Math.min(low, p.z);
            }
        }
        if (high - low < 1e-7) continue;
        const band = (high - low) * contactBand;
        for (const i of group) {
            const face = faces[i];
            face.points.forEach((a, j) => {
                const b = face.points[(j + 1) % face.points.length];
                if (Math.min(a.z, b.z) >= high - band) face.topContact += a.distanceTo(b);
                if (Math.max(a.z, b.z) <= low + band) face.grounded = true;
            });
        }
        const vertexTop = !group.some(i => faces[i].topContact > 0);
        const vertexBase = !group.some(i => faces[i].grounded);
        pointTop ||= vertexTop;
        pointBottom ||= vertexBase;
        const loadPoint = faces[group[0]].center.clone().set(0, 0, high);
        let total = 0;
        for (const i of group) {
            const face = faces[i];
            if (vertexTop) {
                // Keep point-contact contributions in the same length units as rim contacts.
                const perimeter = face.points.reduce((sum, p, j) => sum + p.distanceTo(face.points[(j + 1) % face.points.length]), 0);
                face.topContact = face.points.filter(p => p.z >= high - band).length * perimeter / face.points.length;
            }
            if (vertexBase) face.grounded = face.points.some(p => p.z <= low + band);
            total += face.topContact;
            loadPoint.x += face.center.x * face.topContact;
            loadPoint.y += face.center.y * face.topContact;
        }
        if (total > 0) {
            loadPoint.x /= total;
            loadPoint.y /= total;
            loadPoints.push({ point: loadPoint, height: high - low });
        }
    }

    // Find the surface connected to the supported bottom contact.
    const queue = [];
    const reachable = new Uint8Array(faces.length);
    faces.forEach((face, i) => {
        if (face.grounded) { reachable[i] = 1; queue.push(i); }
    });
    for (let i = 0; i < queue.length; i++) {
        const here = queue[i];
        for (const link of faces[here].links) {
            const other = link.u === here ? link.v : link.u;
            if (!reachable[other]) { reachable[other] = 1; queue.push(other); }
        }
    }
    const width = faces.reduce((sum, face) => sum + face.topContact, 0);
    if (!width || !queue.length) return { error: 'No top or bottom contact edges found on the fabrication strips.' };
    const indices = queue.filter(i => !faces[i].grounded);
    const rhs = new Float64Array(faces.length);
    let unsupportedN = 0;
    faces.forEach((face, i) => {
        if (!face.topContact) return;
        const fraction = face.topContact / width;
        if (reachable[i]) rhs[i] = loadN * fraction;
        else unsupportedN += loadN * fraction;
    });

    // Solve the grounded weighted graph Laplacian with Jacobi-preconditioned CG.
    const potential = new Float64Array(faces.length);
    const residual = rhs.slice();
    const diagonal = faces.map(face => face.links.reduce((sum, link) => sum + link.g, 0));
    const direction = new Float64Array(faces.length);
    const product = new Float64Array(faces.length);
    const dot = (a, b) => indices.reduce((sum, i) => sum + a[i] * b[i], 0);
    for (const i of indices) direction[i] = residual[i] / diagonal[i];
    let energy = dot(residual, direction);
    const target = Math.max(1e-16, energy * 1e-14);
    for (let step = 0; energy > target && step < Math.min(2500, indices.length + 10); step++) {
        for (const i of indices) {
            product[i] = diagonal[i] * direction[i];
            for (const link of faces[i].links) product[i] -= link.g * direction[link.u === i ? link.v : link.u];
        }
        const denominator = dot(direction, product);
        if (!(denominator > 0)) break;
        const alpha = energy / denominator;
        let next = 0;
        for (const i of indices) {
            potential[i] += alpha * direction[i];
            residual[i] -= alpha * product[i];
            next += residual[i] ** 2 / diagonal[i];
        }
        const beta = next / energy;
        for (const i of indices) direction[i] = residual[i] / diagonal[i] + beta * direction[i];
        energy = next;
    }
    if (energy > target) return { error: 'Load-path calculation did not converge on this mesh.' };

    const seams = [];
    const paths = [];
    for (const link of links) {
        const flow = link.g * (potential[link.u] - potential[link.v]);
        const [from, to] = flow >= 0 ? [link.u, link.v] : [link.v, link.u];
        const transfer = Math.abs(flow);
        if (!link.seam) paths.push({ a: vertices[link.a], b: vertices[link.b], transfer });
        if (link.seam) {
            seams.push({
                ...link, transfer,
                from: faces[from].piece + 1, to: faces[to].piece + 1,
                start: vertices[link.a], end: vertices[link.b]
            });
        }
    }
    const unmatchedCuts = [...cut].filter(id => !used.has(id)).length;
    return { seams, paths, unsupportedN, loadPoints, perPiece, unmatchedCuts, pointTop, pointBottom, provisional };
}
