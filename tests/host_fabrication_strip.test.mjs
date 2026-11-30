import {test} from 'node:test';
import assert from 'node:assert/strict';
import {walkMeshFaceLoops} from '../app/core/pq_face_loops.mjs';
import {V3} from '../app/core/math_tiles.mjs';
import {packFabricationSheets} from '../app/core/fabrication_sheet_pack.mjs';

test('rotated quad ordering does not detach part of a host fabrication strip', () => {
    const vertices=[];
    for(let y=0;y<2;y++) for(let x=0;x<5;x++) vertices.push(new V3(x,y,0));
    const quads=[[0,1,6,5],[1,2,7,6],[7,2,3,8],[3,4,9,8]];
    const solid={vertices,quads,isHostMeshTile:true,
        quadInheritedColors:{longitudinal:[1,1,2,1]},
        quadParentLoopIds:{longitudinal:[0,0,1,0]}};
    const result=walkMeshFaceLoops(vertices,quads,'longitudinal',{
        solidData:solid,rebuildHostPanels:true
    });
    assert.equal(result.loops.length,1);
    assert.deepEqual(result.loops[0].quadIndices,[0,1,2,3]);
    const qs=result.loops[0].unrolled2D.quads2D;
    assert.equal(qs.length,4);
    // Every consecutive quad retains the same shared edge after unfolding.
    for(let i=1;i<qs.length;i++) {
        assert.deepEqual(qs[i].pts[0],qs[i-1].pts[3]);
        assert.deepEqual(qs[i].pts[1],qs[i-1].pts[2]);
    }
    const u=result.loops[0].unrolled2D;
    const packed=packFabricationSheets({bars:[{edgeIndex:0,bbox2D:[u.minX,u.minY,u.maxX,u.maxY],
        quads2D:qs.map(q=>q.pts.map(p=>[p.x,p.y]))}]},6,6);
    assert.equal(packed.bars.length,1);
    assert.equal(packed.bars[0].quads2D.length,4);
    // Repeating refresh must keep the repaired panel, rather than restore old splits.
    assert.equal(walkMeshFaceLoops(vertices,quads,'longitudinal',{
        solidData:solid,rebuildHostPanels:true
    }).loops.length,1);
});
