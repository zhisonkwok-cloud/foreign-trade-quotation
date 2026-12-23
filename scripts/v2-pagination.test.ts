import test from 'node:test';
import assert from 'node:assert/strict';
import { spreadsheetPageBreaks } from '../src/utils/documentLayout';

test('a nearly full first page moves all four total rows together',()=>{
  const heights=[399,28,94,28,28,28,28,26,22];
  const breaks=spreadsheetPageBreaks(heights,2,[{start:2,end:3},{start:4,end:7}]);
  assert.deepEqual(breaks,[3]);
});

test('200 varying-height product rows retain totals, headings and signature groups at full size',()=>{
  const heights=[200,28,...Array.from({length:200},(_,i)=>[35,94,180,400][i%4]),28,28,28,28,26,38,26,22,22];
  const groups=[{start:2,end:3},{start:203,end:206},{start:207,end:208},{start:209,end:211}];
  const breaks=spreadsheetPageBreaks(heights,2,groups);
  assert.ok(breaks.length>40);
  for(const group of groups)assert.ok(!breaks.some(after=>after>=group.start&&after<group.end));
  let start=0;
  for(const [page,end] of [...breaks,heights.length].entries()){
    const height=heights.slice(start,end).reduce((sum,value)=>sum+value,0)+(page?28:0);
    assert.ok(height<=530,`Page ${page+1} exceeds printable height`);
    start=end;
  }
  assert.equal(start,heights.length);
});
