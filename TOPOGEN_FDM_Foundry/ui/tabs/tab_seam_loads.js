import * as THREE from 'three';
import { traceSeamLoads } from '../../core/pq_seam_load_paths.mjs';
import { $, actions, appState, CORE } from '../state/workbench_state.js';
import { clearGroup, makeFatLineSegments, makeFatMaterial, requestRender, viewport } from '../display/viewport_scene.js';
import { applyOutlinerVisibility } from '../display/display_hud.js';
import { renderTubularMesh } from './tab4_pq_mesh.js';

const overlay = new THREE.Group();
const palette = ['#1d4ed8', '#67e8f9', '#fbbf24', '#ef4444'];
const colors = palette.map(color => new THREE.Color(color));
const stops = [0, 0.5, 0.75, 1];
const gradient = 'linear-gradient(90deg, ' + palette.map((color, i) => color + ' ' + (stops[i] * 100) + '%').join(', ') + ')';
const fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
let result;
let appliedN;
let analyzedSolid;
let labels = [];
const labelPoint = new THREE.Vector3();
const labelOffsets = [[0, -10], [0, 12], [0, -25], [0, 27], [28, -10], [-28, -10], [28, 12], [-28, 12]];

function labelSegment(a, b, transfer) {
    const label = transfer > 0 && transfer < 0.01 ? '<0.01 N' : fmt.format(transfer) + ' N';
    labels.push({ a, b, label });
}

function drawTransferLabels(ctx, w, h) {
    if (appState.activeTabId !== 'tab-seam-loads' || !overlay.parent?.visible ||
        !$('seam-load-values').checked || !labels.length) return;
    const { camera } = viewport;
    const dark = document.documentElement.dataset.theme === 'dark';
    const occupied = new Set();
    const matrix = overlay.matrixWorld;
    ctx.save();
    ctx.font = '600 10px Poppins, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { a, b, label } of labels) {
        labelPoint.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).applyMatrix4(matrix).project(camera);
        if (Math.abs(labelPoint.x) > 1 || Math.abs(labelPoint.y) > 1 || Math.abs(labelPoint.z) > 1) continue;
        const x = (labelPoint.x + 1) * w / 2;
        const y = (1 - labelPoint.y) * h / 2;
        const half = ctx.measureText(label).width / 2 + 4;
        let cx, cy;
        for (const [dx, dy] of labelOffsets) {
            cx = THREE.MathUtils.clamp(x + dx, half, w - half);
            cy = THREE.MathUtils.clamp(y + dy, 8, h - 8);
            const cells = [];
            for (let row = Math.floor((cy - 7) / 14); row <= Math.floor((cy + 7) / 14); row++) {
                for (let col = Math.floor((cx - half) / 24); col <= Math.floor((cx + half) / 24); col++) {
                    cells.push(row + ':' + col);
                }
            }
            if (cells.some(cell => occupied.has(cell))) continue;
            cells.forEach(cell => occupied.add(cell));
            break;
        }
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = dark ? '#a4a9b8' : '#64748b';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.fillStyle = dark ? 'rgba(33,34,42,0.96)' : 'rgba(255,255,255,0.94)';
        ctx.fillRect(cx - half, cy - 7, half * 2, 14);
        ctx.fillStyle = dark ? '#f4f0ed' : '#0f172a';
        ctx.fillText(label, cx, cy);
    }
    ctx.restore();
}


function applyPanelStyle() {
    if (appState.activeTabId !== 'tab-seam-loads') return;
    const slider = $('seam-panel-opacity');
    const wire = $('seam-panel-wireframe').checked;
    const opacity = slider.valueAsNumber / 100;
    slider.disabled = wire;
    $('seam-panel-opacity-value').textContent = wire ? '0%' : slider.value + '%';
    for (const mesh of viewport.tubeGroup.children) {
        if (!mesh.userData.isTubeSurface) continue;
        mesh.visible = !appState.wireframeOn && !wire && opacity > 0;
        if (opacity > 0 && opacity < 1) {
            if (!mesh.material.userData.seamPanelMaterial) {
                mesh.userData.seamPanelSource = mesh.material;
                mesh.material = mesh.material.clone();
                mesh.material.userData.seamPanelMaterial = true;
                mesh.material.userData.disposeOnClear = true;
                mesh.material.transparent = true;
                mesh.material.depthWrite = false;
                mesh.material.forceSinglePass = true;
            }
            mesh.material.opacity = opacity;
        } else if (mesh.material.userData.seamPanelMaterial) {
            mesh.material.dispose();
            mesh.material = mesh.userData.seamPanelSource;
        }
    }
}

function addColor(rgb, value, peak) {
    const fraction = peak > 0 ? THREE.MathUtils.clamp(value / peak, 0, 1) : 0;
    const i = fraction <= stops[1] ? 0 : fraction <= stops[2] ? 1 : 2;
    const { r, g, b } = colors[i].clone().lerp(colors[i + 1], (fraction - stops[i]) / (stops[i + 1] - stops[i]));
    rgb.push(r, g, b, r, g, b);
}

function updateLegend(id, peak) {
    $('seam-' + id + '-mid').textContent = fmt.format(peak / 2) + ' N';
    $('seam-' + id + '-max').textContent = fmt.format(peak) + ' N';
    $('seam-' + id + '-ramp').style.background = peak > 0 ? gradient : palette[0];
}


function reset(message) {
    result = null;
    labels = [];
    requestRender();
    clearGroup(overlay);
    overlay.removeFromParent();
    $('seam-load-status').textContent = message;
    $('seam-load-results').hidden = true;
}

function drawLines(positions, weight, color, order, colors = null) {
    if (!positions.length) return;
    const material = makeFatMaterial(color, weight, {
        depthTest: false, depthWrite: false, vertexColors: Boolean(colors), toneMapped: false, disposeOnClear: true
    });
    const lines = makeFatLineSegments(positions, material, colors);
    lines.renderOrder = order;
    overlay.add(lines);
}

function showResult() {
    if (!result) return;
    clearGroup(overlay);
    viewport.tubeGroup.add(overlay);
    labels = [];
    requestRender();
    const showSeams = $('seam-load-transfers').checked;
    $('seam-edge-legend').hidden = !showSeams;
    $('seam-load-picker').hidden = !showSeams;
    const selected = showSeams ? result.seams.find(seam => seam.id === $('seam-load-edge').value) : null;
    const showPaths = $('seam-load-paths').checked;
    $('seam-path-legend').hidden = !showPaths;
    if (showPaths) {
        const positions = [], rgb = [];
        const peak = result.paths.reduce((max, path) => Math.max(max, path.transfer), 0);
        for (const { a, b, transfer } of result.paths) {
            if (transfer <= appliedN * 0.01) continue;
            positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
            addColor(rgb, transfer, peak);
            labelSegment(a, b, transfer);
        }
        drawLines(positions, 2, 0xffffff, 30, rgb);
        updateLegend('path', peak);
    }
    if (showSeams) {
        const peak = result.seams[0]?.transfer || 0;
        updateLegend('edge', peak);
        const positions = [], rgb = [];
        for (const seam of result.seams) {
            if (seam === selected) continue;
            const { start: a, end: b } = seam;
            positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
            addColor(rgb, seam.transfer, peak);
            labelSegment(a, b, seam.transfer);
        }
        drawLines(positions, 3, 0xffffff, 31, rgb);
        if (selected) {
            const { start: a, end: b } = selected;
            const highlight = [a.x, a.y, a.z, b.x, b.y, b.z];
            const rgb = [];
            addColor(rgb, selected.transfer, peak);
            labelSegment(a, b, selected.transfer);
            drawLines(highlight, 8, 0xffffff, 32);
            drawLines(highlight, 5, 0xffffff, 33, rgb);
        }
    }
    for (const { point, height } of result.loadPoints) {
        const { x, y, z } = point;
        const size = height * 0.13;
        drawLines([
            x, y, z + size * 1.5, x, y, z,
            x, y, z, x - size * 0.27, y, z + size * 0.43,
            x, y, z, x + size * 0.27, y, z + size * 0.43,
            x, y, z, x, y + size * 0.27, z + size * 0.43,
            x, y, z, x, y - size * 0.27, z + size * 0.43
        ], 4, 0xc02670, 34);
    }

    const detail = $('seam-load-detail');
    detail.replaceChildren();
    if (!selected) return;
    const coord = p => '(' + [p.x, p.y, p.z].map(v => fmt.format(v)).join(', ') + ') m';
    const addDetail = text => {
        const row = document.createElement('p');
        row.textContent = text;
        detail.append(row);
    };
    addDetail(fmt.format(selected.transfer) + ' N equivalent transfer · ' +
        fmt.format(selected.transfer / appliedN * 100) + '% of top load');
    addDetail(result.provisional ? 'Candidate edge between imported faces' : selected.from === selected.to ? 'Stitched closure of strip ' + selected.from :
        'Between strips ' + selected.from + ' and ' + selected.to);
    addDetail('Edge from ' + coord(selected.start) + ' to ' + coord(selected.end));
    const countAt = vertex => result.seams.filter(seam => seam.a === vertex || seam.b === vertex).length;
    addDetail('Seam segments at each end · ' + countAt(selected.a) + ' and ' + countAt(selected.b));
}

function analyze() {
    reset('Tracing load paths…');
    appliedN = $('seam-load-force').valueAsNumber;
    if (!Number.isFinite(appliedN) || appliedN <= 0) {
        reset('Enter a positive downward force in newtons.');
        return;
    }
    try {
        const solid = appState.lastSolidData || actions.solidifyActiveGraph({ keepCamera: true });
        if (!solid) { reset('Build the PQ mesh first.'); return; }
        analyzedSolid = solid;
        result = traceSeamLoads(solid, appState.faceLoopState, CORE.resolveBarSeamColumn, appliedN,
            $('seam-contact-band').value / 100, $('seam-contact-scope').value);
        if (result.error) { reset(result.error); return; }
        applyOutlinerVisibility();
        result.seams.sort((a, b) => b.transfer - a.transfer);
        const select = $('seam-load-edge');
        select.replaceChildren(new Option('All seam segments', ''));
        result.seams.forEach((seam, i) => {
            select.add(new Option('Segment ' + (i + 1) + ' · ' + fmt.format(seam.transfer) + ' N', seam.id));
        });
        const peak = result.seams[0]?.transfer ?? 0;
        const supported = Math.max(0, appliedN - result.unsupportedN);
        $('seam-load-status').textContent = result.seams.length + (result.provisional ? ' candidate mesh edges' : ' stitched segments') + ' · Peak ' + fmt.format(peak) +
            ' N · ' + fmt.format(supported) + ' of ' + fmt.format(appliedN) + ' N connected to the base' +
            (result.unmatchedCuts ? ' · ' + result.unmatchedCuts + ' unmatched cut edges' : '') +
            (result.pointTop || result.pointBottom ? ' · Vertex contact used' : '') +
            (result.perPiece ? ' · Each disconnected piece supported separately' : '');
        $('seam-load-results').hidden = false;
        showResult();
    } catch (error) {
        console.error('PQ seam load paths failed', error);
        reset('Could not trace load paths on this PQ mesh.');
    }
}

export function initSeamLoadsTab() {
    $('tab-seam-loads').innerHTML = `
        <label class="flex items-center gap-2 text-[11px]">
            Downward top force (N)
            <input id="seam-load-force" type="number" min="0" step="any" value="100" class="w-20 border rounded px-1">
        </label>
        <label class="flex items-center gap-2 text-[11px]">
            Top and base contact band
            <select id="seam-contact-band" class="border rounded px-1">
                <option value="1">1% of height</option>
                <option value="3">3% of height</option>
                <option value="5">5% of height</option>
                <option value="10">10% of height</option>
            </select>
        </label>
        <label class="flex items-center gap-2 text-[11px]">
            Contact scope
            <select id="seam-contact-scope" class="border rounded px-1">
                <option value="auto">Auto</option>
                <option value="assembly">Whole assembly</option>
                <option value="piece">Each disconnected piece</option>
            </select>
        </label>
        <button id="seam-load-run" class="px-2 py-1 rounded workbench-primary text-[11px]">Trace seam loads</button>
        <p class="text-[11px]">A geometry-based estimate of load transfer across stitched edges, from the top contact to the base. Resolving tension and compression requires panel and stitch properties.</p>
        <div class="border rounded p-2 space-y-1 text-[11px]">
            <label for="seam-panel-opacity" class="flex justify-between">Panel opacity
                <output id="seam-panel-opacity-value" for="seam-panel-opacity">35%</output>
            </label>
            <input id="seam-panel-opacity" type="range" min="0" max="100" value="35" class="w-full">
            <label class="block"><input id="seam-panel-wireframe" type="checkbox"> Wireframe only</label>
        </div>
        <p id="seam-load-status" role="status" class="text-[11px]"></p>
        <div id="seam-load-results" hidden>
            <label class="block text-[11px] mb-2"><input id="seam-load-values" type="checkbox" checked> Show line values (N)</label>
            <label class="block text-[11px] mb-2"><input id="seam-load-transfers" type="checkbox" checked> Show seam transfer lines</label>
            <div id="seam-edge-legend" class="mb-2 text-[11px]">Seam transfer · low to high
                <div id="seam-edge-ramp" class="h-2 rounded mt-1"></div>
                <div class="flex justify-between text-[10px]"><span>0 N</span><span id="seam-edge-mid"></span><span id="seam-edge-max"></span></div>
            </div>
            <label class="block text-[11px] mb-2"><input id="seam-load-paths" type="checkbox" checked> Show panel transfer on mesh edges</label>
            <div id="seam-path-legend" class="mb-2 text-[11px]">Panel-edge transfer · low to high
                <div id="seam-path-ramp" class="h-2 rounded mt-1"></div>
                <div class="flex justify-between text-[10px]"><span>0 N</span><span id="seam-path-mid"></span><span id="seam-path-max"></span></div>
            </div>
            <label id="seam-load-picker" class="block text-[11px]">Seam segment, ranked by transfer
                <select id="seam-load-edge" class="block w-full border rounded"></select>
            </label>
            <div id="seam-load-detail" class="text-[11px] mt-2 space-y-1"></div>
        </div>`;
    $('seam-panel-opacity').addEventListener('input', applyPanelStyle);
    $('seam-panel-wireframe').addEventListener('change', applyPanelStyle);
    actions.applySeamPanelStyle = applyPanelStyle;
    actions.detachSeamLoadOverlay = () => overlay.removeFromParent();
    actions.restoreSeamLoadOverlay = solid => {
        applyPanelStyle();
        if (result && analyzedSolid === solid) viewport.tubeGroup.add(overlay);
        else if (result) reset('Trace load paths on the updated mesh.');
    };
    $('seam-load-run').addEventListener('click', analyze);
    $('seam-load-force').addEventListener('input', () => reset('Trace the updated top load.'));
    $('seam-contact-band').addEventListener('change', () => reset('Trace with the updated contact band.'));
    $('seam-contact-scope').addEventListener('change', () => reset('Trace with the updated contact scope.'));
    $('seam-load-edge').addEventListener('change', showResult);
    $('seam-load-paths').addEventListener('change', showResult);
    $('seam-load-transfers').addEventListener('change', showResult);
    $('seam-load-values').addEventListener('change', () => requestRender());
    actions.drawSeamTransferLabels = drawTransferLabels;
    actions.enterSeamLoadsTab = () => {
        reset('');
        if (appState.lastSolidData) renderTubularMesh(appState.lastSolidData, { skipUnroll3D: true });
    };
    actions.leaveSeamLoadsTab = () => {
        reset('');
        if (appState.lastSolidData) renderTubularMesh(appState.lastSolidData);
    };
}
