import {test} from 'node:test';
import assert from 'node:assert/strict';
import {computeStripConnectionHoles2D} from '../app/core/unroll_patterns.mjs';
const opts={diameterMm:4,spacingMm:20,count:50,offsetMm:4};
const rectangle=(nx,ny,w=.12,h=.04)=>Array.from({length:nx*ny},(_,i)=>{
 const x=i%nx,y=Math.floor(i/nx);
 return [[x*w/nx,y*h/ny],[(x+1)*w/nx,y*h/ny],[(x+1)*w/nx,(y+1)*h/ny],[x*w/nx,(y+1)*h/ny]];
});
const sorted=holes=>holes.map(h=>[+h.x.toFixed(8),+h.y.toFixed(8),h.r]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
test('short end edges do not compress hole spacing and all holes clear the outline',()=>{
 const holes=computeStripConnectionHoles2D(rectangle(1,1),opts);
 assert.ok(holes.length>0);
 for(const h of holes){
  assert.equal(h.r,.002);
  assert.ok(Math.min(h.x,.12-h.x,h.y,.04-h.y)>=.0024-1e-9);
 }
 for(let i=0;i<holes.length;i++) for(let j=i+1;j<holes.length;j++)
  assert.ok(Math.hypot(holes[i].x-holes[j].x,holes[i].y-holes[j].y)>=.02-1e-9);
});
test('subdivision preserves physical hole diameter and placement',()=>{
 assert.deepEqual(sorted(computeStripConnectionHoles2D(rectangle(1,1),opts)),sorted(computeStripConnectionHoles2D(rectangle(24,8),opts)));
});
test('a panel too narrow for the requested diameter receives no undersized holes',()=>{
 assert.deepEqual(computeStripConnectionHoles2D(rectangle(1,1,.1,.003),opts),[]);
});
test('disabled holes produce no cuts',()=>{
 assert.deepEqual(computeStripConnectionHoles2D(rectangle(1,1),{...opts,enabled:false}),[]);
});
