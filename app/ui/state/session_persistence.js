/**
 * TOPOGEN Foundry — Project Save/Load Window & Auto-Save Session Persistence
 * (ui/state/session_persistence.js)
 */

import * as THREE from 'three';
import { appState, actions, $ } from './workbench_state.js';

const AUTOSAVE_KEY = 'topogen_lab_autosave_v1';
const SAVED_LIST_KEY = 'topogen_lab_saved_projects_v1';
const AUTOSAVE_ENABLED_KEY = 'topogen_lab_autosave_enabled_v1';

function toPlainVerts(verts) {
    if (!Array.isArray(verts)) return [];
    return verts.map(v => ({
        x: Number(v.x ?? v[0] ?? 0),
        y: Number(v.y ?? v[1] ?? 0),
        z: Number(v.z ?? v[2] ?? 0)
    }));
}

function toVec3List(verts) {
    if (!Array.isArray(verts)) return [];
    return verts.map(v => new THREE.Vector3(
        Number(v.x ?? v[0] ?? 0),
        Number(v.y ?? v[1] ?? 0),
        Number(v.z ?? v[2] ?? 0)
    ));
}

export function serializeProjectPayload(projectName = 'seamform_project') {
    const fl = appState.faceLoopState || {};
    const solid = appState.lastSolidData;
    const hostGraph = appState.lastHostGraph;
    const fdmRes = appState.lastFDMResult;

    return {
        schema: 'topogen.project.v1',
        name: String(projectName || 'seamform_project'),
        savedAt: new Date().toISOString(),
        activeTabId: appState.activeTabId || 'tab-tiles',
        currentTilePreset: appState.currentTilePreset,
        currentAlgorithm: appState.currentAlgorithm,
        GRID_X: appState.GRID_X,
        GRID_Y: appState.GRID_Y,
        GRID_Z: appState.GRID_Z,
        tubeState: { ...appState.tubeState },
        faceLoopState: {
            selectedLoopIdx: fl.selectedLoopIdx ?? 0,
            showUnrolled3D: Boolean(fl.showUnrolled3D),
            sheetSize: { ...fl.sheetSize },
            seamMode: fl.seamMode || 'auto',
            seamOffset: Number(fl.seamOffset) || 0,
            showSeam3D: fl.showSeam3D !== false,
            barSeamCols: { ...(fl.barSeamCols || {}) },
            loopSeamOffsets: { ...(fl.loopSeamOffsets || {}) },
            holes: { ...(fl.holes || { enabled: true, diameterMm: 4.0, spacingMm: 20, count: 2 }) }
        },
        lastHostGraph: hostGraph ? {
            vertices: toPlainVerts(hostGraph.vertices),
            edges: Array.isArray(hostGraph.edges) ? hostGraph.edges.map(e => [...e]) : [],
            anchors: Array.isArray(hostGraph.anchors) ? [...hostGraph.anchors] : []
        } : null,
        lastFDMResult: fdmRes ? {
            vertices: toPlainVerts(fdmRes.vertices),
            edges: Array.isArray(fdmRes.edges) ? fdmRes.edges.map(e => [...e]) : [],
            anchors: Array.isArray(fdmRes.anchors) ? [...fdmRes.anchors] : [],
            q: Array.isArray(fdmRes.q) ? [...fdmRes.q] : undefined
        } : null,
        lastSolidData: solid ? {
            vertices: toPlainVerts(solid.vertices),
            quads: Array.isArray(solid.quads) ? solid.quads.map(q => [...q]) : [],
            triangles: Array.isArray(solid.triangles) ? solid.triangles.map(t => [...t]) : [],
            barQuadGrids: solid.barQuadGrids || undefined,
            barStripSpecs: solid.barStripSpecs || undefined,
            barMidRingSpecs: solid.barMidRingSpecs || undefined,
            longitudinalSubdivLevels: solid.longitudinalSubdivLevels ?? 0,
            isHostMesh: Boolean(solid.isHostMesh),
            source: solid.source || undefined
        } : null
    };
}

function syncPqControlsFromState() {
    const fl = appState.faceLoopState;
    for (const [id, key] of [['sheet-width-mm', 'widthMm'], ['sheet-height-mm', 'heightMm']]) {
        const input = $(id);
        if (input) input.value = fl.sheetSize[key];
    }
    const setVal = (id, val) => { const el = $(id); if (el) el.value = String(val); };
    const setText = (id, txt) => { const el = $(id); if (el) el.textContent = String(txt); };
    const setChk = (id, on) => { const el = $(id); if (el) el.checked = Boolean(on); };

    setVal('sel-unroll-seam-mode', fl.seamMode || 'auto');
    setVal('rng-unroll-seam-offset', fl.seamOffset || 0);
    setText('val-unroll-seam-offset', fl.seamOffset || 0);
    setChk('chk-unroll-show-seam', fl.showSeam3D !== false);

    if (fl.holes) {
        setChk('chk-unroll-holes', fl.holes.enabled !== false);
        setVal('rng-unroll-hole-diam', fl.holes.diameterMm ?? 4.0);
        setText('val-unroll-hole-diam', `${Number(fl.holes.diameterMm ?? 4.0).toFixed(1)}mm`);
        setVal('rng-unroll-hole-spacing', fl.holes.spacingMm ?? 20);
        setText('val-unroll-hole-spacing', `${fl.holes.spacingMm ?? 20}mm`);
        setVal('rng-unroll-hole-count', fl.holes.count ?? 2);
        setText('val-unroll-hole-count', fl.holes.count ?? 2);
        setVal('rng-unroll-hole-offset', fl.holes.offsetMm ?? 4.0);
        setText('val-unroll-hole-offset', `${Number(fl.holes.offsetMm ?? 4.0).toFixed(1)}mm`);
    }

    const unrollBtn = $('btn-toggle-unroll-3d');
    const unrollState = $('unroll-3d-state');
    if (unrollBtn) unrollBtn.classList.toggle('seg-on', Boolean(fl.showUnrolled3D));
    if (unrollState) unrollState.textContent = fl.showUnrolled3D ? 'ON' : 'OFF';
}

export function restoreProjectPayload(payload, { switchToSavedTab = true } = {}) {
    if (!payload || typeof payload !== 'object') return false;

    if (payload.tubeState) Object.assign(appState.tubeState, payload.tubeState);
    if (payload.currentTilePreset) appState.currentTilePreset = payload.currentTilePreset;
    if (payload.currentAlgorithm) appState.currentAlgorithm = payload.currentAlgorithm;

    if (payload.faceLoopState) {
        const fl = appState.faceLoopState;
        fl.selectedLoopIdx = payload.faceLoopState.selectedLoopIdx ?? 0;
        fl.showUnrolled3D = Boolean(payload.faceLoopState.showUnrolled3D);
        for (const [key, fallback] of [['widthMm', 600], ['heightMm', 900]]) {
            const value = payload.faceLoopState.sheetSize?.[key];
            fl.sheetSize[key] = Number.isFinite(value) && value >= 21 ? value : fallback;
        }
        fl.seamMode = payload.faceLoopState.seamMode || 'auto';
        fl.seamOffset = Number(payload.faceLoopState.seamOffset) || 0;
        fl.showSeam3D = payload.faceLoopState.showSeam3D !== false;
        fl.barSeamCols = { ...(payload.faceLoopState.barSeamCols || {}) };
        fl.loopSeamOffsets = { ...(payload.faceLoopState.loopSeamOffsets || {}) };
        if (payload.faceLoopState.holes) {
            fl.holes = { ...fl.holes, ...payload.faceLoopState.holes };
        }
    }

    if (payload.lastHostGraph) {
        appState.lastHostGraph = {
            vertices: toVec3List(payload.lastHostGraph.vertices),
            edges: payload.lastHostGraph.edges || [],
            anchors: payload.lastHostGraph.anchors || []
        };
    }

    if (payload.lastFDMResult) {
        appState.lastFDMResult = {
            vertices: toVec3List(payload.lastFDMResult.vertices),
            edges: payload.lastFDMResult.edges || [],
            anchors: payload.lastFDMResult.anchors || [],
            q: payload.lastFDMResult.q
        };
    }

    if (payload.lastSolidData && Array.isArray(payload.lastSolidData.vertices) && payload.lastSolidData.vertices.length > 0) {
        const s = payload.lastSolidData;
        appState.lastSolidData = {
            vertices: toVec3List(s.vertices),
            quads: s.quads || [],
            triangles: s.triangles || [],
            barQuadGrids: s.barQuadGrids,
            barStripSpecs: s.barStripSpecs,
            barMidRingSpecs: s.barMidRingSpecs,
            longitudinalSubdivLevels: s.longitudinalSubdivLevels ?? 0,
            isHostMesh: Boolean(s.isHostMesh),
            source: s.source
        };
    }

    if (switchToSavedTab && payload.activeTabId && actions.switchTab) {
        actions.switchTab(payload.activeTabId);
    }

    syncPqControlsFromState();

    if (appState.lastSolidData && actions.renderTubularMesh) {
        if (actions.walkAndRefreshFaceLoops) {
            actions.walkAndRefreshFaceLoops(appState.lastSolidData, { unrollAll: true });
        }
        actions.renderTubularMesh(appState.lastSolidData, { skipUnroll3D: !appState.faceLoopState.showUnrolled3D });
        if (appState.faceLoopState.showUnrolled3D && actions.renderUnrolledStrips3D) {
            actions.renderUnrolledStrips3D();
        }
    }
    if (actions.updateSimUI) actions.updateSimUI();
    return true;
}

export function isAutoSaveEnabled() {
    try {
        return localStorage.getItem(AUTOSAVE_ENABLED_KEY) !== 'false';
    } catch {
        return true;
    }
}

export function setAutoSaveEnabled(on) {
    try {
        localStorage.setItem(AUTOSAVE_ENABLED_KEY, on ? 'true' : 'false');
    } catch {}
}

export function autoSaveCurrentSession() {
    if (!isAutoSaveEnabled()) return false;
    if (!appState.lastSolidData && !appState.lastHostGraph) return false;
    try {
        const payload = serializeProjectPayload('autosave');
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
        return true;
    } catch {
        return false;
    }
}

export function tryRestoreAutoSavedSession() {
    if (!isAutoSaveEnabled()) return false;
    try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (!raw) return false;
        const payload = JSON.parse(raw);
        return restoreProjectPayload(payload, { switchToSavedTab: true });
    } catch {
        return false;
    }
}

function getSavedProjectsMap() {
    try {
        const raw = localStorage.getItem(SAVED_LIST_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function setSavedProjectsMap(map) {
    try {
        localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(map));
        return true;
    } catch {
        return false;
    }
}

async function saveProjectToDiskFile(name) {
    const cleanName = String(name || 'seamform_project').trim().replace(/[^\w.-]+/g, '_') || 'seamform_project';
    const fileName = cleanName.endsWith('.json') ? cleanName : `${cleanName}.topogen.json`;
    const jsonText = JSON.stringify(serializeProjectPayload(cleanName), null, 2);

    if (typeof window.showSaveFilePicker === 'function') {
        try {
            const handle = await window.showSaveFilePicker({
                suggestedName: fileName,
                types: [{ description: 'Seamform Project JSON', accept: { 'application/json': ['.json'] } }]
            });
            const writable = await handle.createWritable();
            await writable.write(jsonText);
            await writable.close();
            return true;
        } catch (err) {
            if (err && err.name === 'AbortError') return false;
        }
    }

    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}

export function initSessionPersistence() {
    // Periodic + unload auto-save so F5 never loses work
    setInterval(() => { autoSaveCurrentSession(); }, 3000);
    window.addEventListener('beforeunload', () => { autoSaveCurrentSession(); });

    // Build Save / Load Project Modal Window
    const modal = document.createElement('div');
    modal.id = 'save-project-modal';
    modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]';
    modal.innerHTML = `
        <div class="w-[380px] max-w-[92vw] bg-gray-900 border border-gray-700 rounded-lg shadow-2xl overflow-hidden text-gray-200 font-sans">
            <div class="flex items-center justify-between px-3 py-2 bg-gray-950 border-b border-gray-800">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">Save &amp; Load Project</span>
                <button type="button" id="btn-close-save-modal" class="text-gray-400 hover:text-white text-sm px-1.5">&times;</button>
            </div>
            <div class="p-3 space-y-2.5 text-[10px]">
                <div class="flex items-center justify-between bg-gray-950/80 border border-gray-800 rounded px-2 py-1.5">
                    <span class="text-gray-300">Auto-save session on reload (<code class="text-cyan-400">F5</code>)</span>
                    <input type="checkbox" id="chk-autosave-enabled" class="accent-cyan-400 rounded cursor-pointer">
                </div>

                <div class="space-y-1">
                    <label class="block text-[9px] uppercase tracking-wider text-gray-400 font-semibold">Project / File Name</label>
                    <input type="text" id="inp-save-project-name" value="seamform_project" class="w-full bg-gray-950 border border-gray-700 rounded px-2 py-1 text-[10px] text-gray-100 focus:outline-none focus:border-cyan-500">
                </div>

                <div class="grid grid-cols-2 gap-1.5">
                    <button type="button" id="btn-save-disk-file" class="cad-btn cyan py-1.5 text-[9.5px] font-semibold">Save File (.json)…</button>
                    <button type="button" id="btn-load-disk-file" class="cad-btn py-1.5 text-[9.5px] font-semibold">Open File (.json)…</button>
                </div>

                <button type="button" id="btn-save-browser-slot" class="cad-btn accent w-full py-1.5 text-[9.5px] font-semibold">Save Snapshot to Browser</button>
                <input type="file" id="inp-load-project-file" accept=".json" class="hidden">

                <div class="pt-1 border-t border-gray-800 space-y-1">
                    <div class="flex items-center justify-between text-[9px] text-gray-400 uppercase tracking-wider font-semibold">
                        <span>Saved Browser Snapshots</span>
                        <button type="button" id="btn-clear-autosave" class="text-[8.5px] text-rose-400 hover:text-rose-300 underline font-normal normal-case">Clear Auto-Save</button>
                    </div>
                    <div id="saved-projects-list" class="max-h-36 overflow-y-auto space-y-1 bg-gray-950/70 border border-gray-800 rounded p-1.5">
                        <div class="text-gray-500 text-[9px] italic">No saved snapshots yet.</div>
                    </div>
                </div>

                <div id="save-modal-status" class="text-[9px] font-mono text-emerald-400 min-h-[1rem]"></div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    const statusEl = $('save-modal-status');
    const setStatus = (msg, ok = true) => {
        if (!statusEl) return;
        statusEl.textContent = msg;
        statusEl.className = `text-[9px] font-mono min-h-[1rem] ${ok ? 'text-emerald-400' : 'text-rose-400'}`;
    };

    const renderSavedList = () => {
        const listEl = $('saved-projects-list');
        if (!listEl) return;
        const map = getSavedProjectsMap();
        const entries = Object.entries(map).sort((a, b) => (b[1].savedAt || '').localeCompare(a[1].savedAt || ''));
        if (entries.length === 0) {
            listEl.innerHTML = '<div class="text-gray-500 text-[9px] italic">No saved snapshots yet.</div>';
            return;
        }
        listEl.innerHTML = '';
        for (const [key, item] of entries) {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-1.5 px-1.5 py-1 rounded bg-gray-900 border border-gray-800';
            const when = item.savedAt ? new Date(item.savedAt).toLocaleTimeString() : '';
            row.innerHTML = `
                <div class="min-w-0 flex-1">
                    <div class="text-[9.5px] text-gray-100 truncate font-medium">${key}</div>
                    <div class="text-[8px] text-gray-500 font-mono">${when}</div>
                </div>
                <button type="button" data-load-key="${key}" class="cad-btn cyan px-1.5 py-0.5 text-[8.5px]">Load</button>
                <button type="button" data-del-key="${key}" class="cad-btn px-1.5 py-0.5 text-[8.5px] text-rose-400">Del</button>
            `;
            listEl.appendChild(row);
        }
        listEl.querySelectorAll('[data-load-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                const k = btn.getAttribute('data-load-key');
                const m = getSavedProjectsMap();
                if (m[k] && restoreProjectPayload(m[k])) {
                    setStatus(`Loaded "${k}".`);
                    modal.classList.add('hidden');
                }
            });
        });
        listEl.querySelectorAll('[data-del-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                const k = btn.getAttribute('data-del-key');
                const m = getSavedProjectsMap();
                delete m[k];
                setSavedProjectsMap(m);
                renderSavedList();
                setStatus(`Deleted "${k}".`);
            });
        });
    };

    const openModal = () => {
        const chk = $('chk-autosave-enabled');
        if (chk) chk.checked = isAutoSaveEnabled();
        renderSavedList();
        setStatus('');
        modal.classList.remove('hidden');
    };
    const closeModal = () => modal.classList.add('hidden');

    actions.openSaveModal = openModal;

    $('btn-open-save-modal')?.addEventListener('click', openModal);
    $('btn-close-save-modal')?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    $('chk-autosave-enabled')?.addEventListener('change', (e) => {
        setAutoSaveEnabled(e.target.checked);
        if (e.target.checked) autoSaveCurrentSession();
        setStatus(e.target.checked ? 'Auto-save on reload enabled.' : 'Auto-save disabled.');
    });

    $('btn-save-disk-file')?.addEventListener('click', async () => {
        const name = $('inp-save-project-name')?.value || 'seamform_project';
        const ok = await saveProjectToDiskFile(name);
        if (ok) setStatus(`Saved "${name}.topogen.json" to disk.`);
    });

    $('btn-load-disk-file')?.addEventListener('click', () => {
        $('inp-load-project-file')?.click();
    });

    $('inp-load-project-file')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (restoreProjectPayload(parsed)) {
                autoSaveCurrentSession();
                setStatus(`Loaded "${file.name}".`);
                closeModal();
            } else {
                setStatus('Invalid project file.', false);
            }
        } catch (err) {
            setStatus(`Failed to load: ${err.message}`, false);
        } finally {
            e.target.value = '';
        }
    });

    $('btn-save-browser-slot')?.addEventListener('click', () => {
        const name = ($('inp-save-project-name')?.value || 'seamform_project').trim() || 'seamform_project';
        const map = getSavedProjectsMap();
        map[name] = serializeProjectPayload(name);
        if (setSavedProjectsMap(map)) {
            autoSaveCurrentSession();
            renderSavedList();
            setStatus(`Saved "${name}" in browser.`);
        } else {
            setStatus('Browser storage full — use "Save File (.json)" instead.', false);
        }
    });

    $('btn-clear-autosave')?.addEventListener('click', () => {
        try { localStorage.removeItem(AUTOSAVE_KEY); } catch {}
        setStatus('Auto-save cleared.');
    });

    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            openModal();
        }
    });
}
