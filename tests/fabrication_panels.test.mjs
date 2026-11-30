import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fabricationPanelAssignments, classifyPanelSeams } from '../app/core/pq_seam_load_paths.mjs';

const solid = {
    vertices: [],
    quads: [[0,1,4,3], [1,2,5,4], [2,6,7,5]],
    triangles: [],
    barQuadGrids: [[[0,1]], [[2]]]
};
const displayLoops = {
    quadToLoopId: [0,1,2],
    loops: [0,1,2].map(qIdx => ({ steps: [{qIdx, enterSide:0}], isClosed:false }))
};

test('one fabrication bar stays one panel despite display loop splits', () => {
    const {panel} = fabricationPanelAssignments(solid, displayLoops);
    assert.deepEqual([...panel.values()], [0,0,1]);
    const result = classifyPanelSeams(solid, displayLoops, () => 0);
    assert.deepEqual(result.seams.map(edge => edge.id), ['2:5']);
    assert.ok(!result.seams.some(edge => edge.id === '1:4'));
});

test('unexported faces do not become extra fabrication panels', () => {
    const partial = {...solid, barQuadGrids:[[[0,1]]]};
    assert.equal(fabricationPanelAssignments(partial, displayLoops).panel.has(2), false);
    assert.equal(classifyPanelSeams(partial, displayLoops, () => 0).panel.get(2), null);
});

test('host mesh assignments follow the loop steps used by the fabrication exporter', () => {
    const host = {...solid, isHostMeshTile:true};
    const settings = {quadToLoopId:[9,8,7], loops:[
        {steps:[{qIdx:0},{qIdx:1}], isClosed:false},
        {steps:[{qIdx:2}], isClosed:false}
    ]};
    assert.deepEqual([...fabricationPanelAssignments(host, settings).panel.values()], [0,0,1]);
    assert.deepEqual(classifyPanelSeams(host, settings, () => 0).seams.map(edge => edge.id), ['2:5']);
});

test('shared unwrap closures remain seams while open branch rims are excluded', () => {
    const result = classifyPanelSeams(solid, displayLoops, () => 1);
    assert.deepEqual(result.seams.map(edge => edge.id).sort(), ['1:4','2:5']);
    assert.ok(result.seams.every(edge => edge.faces.length === 2));
});
