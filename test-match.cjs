'use strict';
const fs = require('node:fs'), path=require('node:path'), test=require('node:test'), assert=require('node:assert/strict');
const app = fs.readFileSync(path.join(__dirname,'match.html'),'utf8');
const load = id => app.split('<script id="'+id+'">')[1].split('</script>')[0];
const {catalog:c,sample:s,ocrSample:o}=Function(load('engine')+'\n'+load('demo')+'\nreturn {catalog, sample, ocrSample};')();
const left='sku,name,price\r\nAX,Alpha,18.12';
const right='sku,name,price,description,base_image\nAX,Alpha,18.1200,Item,/a.jpg';
const codes=(src=left,shop=right)=>c.inspect(src,shop).checked.flatMap(r=>r.findings.map(x=>x.kind+':'+x.field));
function fails(left,right,expected,side) {
  assert.throws(()=>c.inspect(left,right),e=>e.reason===expected && e.role===side);
}
test('paired sample has seven reviewed SKUs and eight distinct observations',()=>{
 const r=c.inspect(s.supplier,s.store);
 assert.deepEqual([r.supplier,r.store,r.skipped,r.checked.length],[12,13,1,13]);
 assert.deepEqual(r.checked.filter(x=>x.findings.length).map(x=>x.sku),['ARC-101','ARC-102','ARC-103','ARC-104','ARC-105','ARC-112','ARC-119']);
 assert.deepEqual(codes(s.supplier,s.store),['difference:price','difference:mpn','difference:capacity','blank:description','blank:base_image','duplicate:sku','missing:sku','extra:sku']);
 const d=c.parse(c.report(r)); assert.equal(d.rows.length,14);
 assert.equal(d.rows[0].fields.supplier_value,'84.95'); assert.equal(d.rows[0].fields.store_value,'849.50');
 assert.equal(d.rows[1].fields.supplier_value,'00028-V');assert.equal(d.rows[5].fields.store_line,'6, 13');
});
test('UTF-8 BOM, escaped quotes, commas, embedded line breaks and origin line numbers',()=>{
 const q=c.csv([['sku','name','price'],['AA','Ổ "SSD",\ntrắng','0.00'],['AB','Ổ 2','1']]);
 const a=c.parse(q);assert.equal(a.rows[0].fields.name,'Ổ "SSD",\ntrắng');assert.equal(a.rows[1].line,4);
 assert.deepEqual(c.parse(c.csv([['a','b'],['a','']])).rows[0].fields.b,'');
});
test('fixed-point prices keep four places and ignore trailing zeros',()=>{
 assert.deepEqual(codes(),[]); assert.deepEqual(codes(left,right.replace('18.1200','18.1201')),['difference:price']);
 for (const v of ['','-1','1e3','1.00009','NaN','USD19.12','0x12','Infinity'])assert.deepEqual(codes(left,right.replace('18.1200',v)),['invalid:price']);
 assert.deepEqual(codes(left.replace('18.12','0'),right.replace('18.1200','0.0000')),[]);
});
test('supplier unit_usd, preserving leading zeros and additional attributes',()=>{
 const m='sku,mpn,name,unit_usd\nAX,0007,Alpha,18.12';
 assert.deepEqual(codes(m,right),['blank:mpn']);
 const custom='sku,name,price,description,base_image,additional_attributes,mpn\nAX,Alpha,18.1200,Item,/a.jpg,"mpn=0007,capacity=12",0007';
 assert.deepEqual(codes(m,custom),[]);assert.deepEqual(codes(m,custom.replace('mpn=0007','mpn=7')),['conflict:mpn']);
 assert.deepEqual(codes(m,right.replace('name,','name,mpn,').replace('Alpha,','Alpha,7,')),['difference:mpn']);
});
test('a repeated record blocks price comparison on both sides',()=>{
 assert.deepEqual(codes(left+'\nAX,Alpha,99.99'),['duplicate:sku']);
 assert.deepEqual(codes(left,right+'\nAX,Alpha,0.00,Item,/a.jpg'),['duplicate:sku']);
});
test('scope, case variants, missing images and non-simple items',()=>{
 assert.deepEqual(codes(left,right.replace('AX,','ax,')),['ambiguous:sku']);
 assert.deepEqual(codes(left,left),['omitted:description','omitted:base_image']);
 assert.deepEqual(codes(left,right.replace('sku,','sku,product_type,').replace('AX,','AX,bundle,')),['unsupported:product_type']);
 const other=right.replace('sku,','sku,store_view_code,').replace('AX,','AX,vi_vn,');
 fails(left,other,'scope','store');
 const result=c.inspect(left,other+'\nAX,,Alpha,18.12,Item,/a.jpg');assert.equal(result.skipped,1);assert.equal(result.checked[0].findings.length,0);
});
test('bad input, bad column counts and unsupported encodings never produce a report',()=>{
 for(const [a,b] of [['sku,sku,name,price\nAA,AX,Alpha,1','header'],['foo\nvalue','required'],['sku,name,price','empty'],[left+'\nB,F','columns'],[left+'"','quote'],[left+'\n"AA,aa,9.9','quote'],[left.replace('Alpha','"Alpha"x'),'quote'],[left+'\x00','encoding'],[left.replace('AX,',' ,'),'id'],['sku,name,unit_usd,price\nAX,A,1,2','prices']])fails(a,right,b,'supplier');
 fails(left,'abc\n1','required','store');
});
test('export neutralizes spreadsheet formulas while preserving harmless punctuation',()=>{
 const r=c.inspect('sku,name,price,ref\n=7+8,+COUNTA(A2),1,  @test','sku,name,price,description,base_image\n=7+8,-12,1,desc,img');
 const fields=c.parse(c.report(r)).rows[0].fields;
 assert.deepEqual([fields.sku,fields.supplier_value,fields.store_value,fields.source_ref],["'=7+8","'+COUNTA(A2)","'-12","'  @test"]);
});
test('row and file limits, near-boundary run',()=>{
 const sup=['sku,name,price'],shop=['sku,name,price,description,base_image'];
 for(let i=0;i<5000;i++){sup.push('S'+i+',N,1');shop.push('S'+i+',N,1.00,D,I');}
 const r=c.inspect(sup.join('\n'),shop.join('\n'));
 assert.equal(r.checked.length,5000);assert.equal(r.checked.some(x=>x.findings.length),false);
 fails(sup.join('\n')+'\nS5001,N,1',right,'size','supplier');fails('a'.repeat(c.maxSize+1),right,'size','supplier');
});
test('no network or local persistence in the comparison code',()=>{
 assert.match(app,/connect-src 'none'/);
 assert.doesNotMatch(load('ui')+load('engine'), /innerHTML|localStorage|sessionStorage|XMLHttpRequest|\bfetch\s*\(|sendBeacon|indexedDB/);
});

test('the OCR case isolates the lost digit and preserves the other 23 SKUs',()=>{
 const r=c.inspect(o.supplier,o.store);
 assert.equal(r.checked.length,24);
 const wrong=r.checked.filter(x=>x.findings.length);
 assert.equal(wrong.length,1);
 assert.equal(wrong[0].sku,'CAT-3735');
 assert.equal(wrong[0].sourceLines,'20');
 assert.deepEqual(wrong[0].findings,[{kind:'difference',field:'qty',expected:'11',actual:'1'}]);
 const fixed=o.store.replace('Blue marker,15.50,1,','Blue marker,15.50,11,');
 assert.deepEqual(codes(o.supplier,fixed),[]);
});
test('quantity checks run only when both inputs supply the fields',()=>{
 const a='sku,name,price,quantity\nAX,Alpha,18.12,0.5';
 const b=right.replace('sku,','sku,qty,').replace('AX,','AX,0.5000,');
 assert.deepEqual(codes(a,b),[]);assert.deepEqual(codes(a,right),[]);
 assert.deepEqual(codes(a,b.replace('0.5000','unknown')),['invalidQty:qty']);
 assert.deepEqual(codes(a,b.replace('0.5000','0')),['difference:qty']);
});
