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

test('totals mode checks the three intentional edits in the 25-row example',()=>{
 const sample=Function(load('engine')+'\n'+load('demo')+'\nreturn lineSample;')();
 const checked=c.verifyTotals(sample);
 assert.equal(checked.checked.length,25);
 assert.deepEqual(checked.audit.filter(x=>x.kind!=='pass').map(r=>[r.line,r.sku,r.kind]),
  [['2','ART-4713','wrongTotal'],['8','ART-4851','wrongTotal'],['26','ART-5265','badTotal']]);
 assert.equal(checked.skipped,1);
 const csv=c.parse(c.report(checked));
 assert.equal(csv.rows.length,25);
 assert.deepEqual([csv.rows[0].fields.calculated_total_usd,csv.rows[0].fields.absolute_difference_usd],['1.25','12.50']);
 assert.equal(csv.rows[6].fields.calculated_total_usd,'1732.50');
 assert.equal(csv.rows[7].fields.calculated_total_usd,'0.00');
});
const one=(q,p,fee,iso='USD')=>'sku,name,quantity,unit_usd,total_usd,currency\r\nAX,Alpha,'+[q,p,fee,iso].join(',');
const checkOne=(...args)=>c.verifyTotals(one(...args)).audit[0];
test('fixed-point products are exact at eight fractional places and near the width limit',()=>{
 assert.equal(checkOne('0.0001','0.0001','0.00000001').kind,'pass');
 assert.equal(checkOne('0.1','0.2','0.0200').kind,'pass');
 assert.equal(checkOne('0.003','2','0.01').kind,'checkRounding');
 assert.equal(checkOne('0.003','2','0.006').kind,'pass');
 assert.equal(checkOne('3','33.33','100.00').kind,'wrongTotal');
 assert.equal(checkOne('0','250.5','0.0000').kind,'pass');
 assert.equal(checkOne('999999999999.9999','999999999999.9999','999999999999999800000000.00000001').kind,'pass');
});
test('invalid fields, missing columns and other currencies are never interpreted as zero',()=>{
 for(const x of ['-2','+0.00','2e3','1,25','4.12345','', '10kg','USD10']) {
  const v=x.includes(',')?'"'+x+'"':x;
  assert.equal(checkOne(v,'2','0').kind,'badCount');
  assert.equal(checkOne('1',v,'0').kind,'badUnit');
 }
 for (const bad of ['0.000000001','0x12','-1','', '1234567890123456789012345'])assert.equal(checkOne('0','0',bad).kind,'badTotal');
 for (const money of ['','vnd','EUR'])assert.equal(checkOne('1','10','10',money).kind,'checkCurrency');
 assert.equal(checkOne('1.0000','10','10.000',' usd ').kind,'pass');
 assert.throws(()=>c.verifyTotals(left),e=>e.reason==='required'&&e.field==='unit_usd');
 assert.throws(()=>c.inspect('sku,name,price,total_usd\nAX,A,1,1',right),e=>e.reason==='required'&&e.field==='unit_usd');
});
test('a wrong source total is visible even if store and supplier agree on price and quantity',()=>{
 const master=one('11','15.50','15.50');
 const shop='sku,name,qty,price,description,base_image\nAX,Alpha,11,15.50,D,/a.jpg';
 const x=c.inspect(master,shop);
 assert.deepEqual(codes(master,shop),['wrongTotal:total_usd']);
 const row=c.parse(c.report(x)).rows[0].fields;
 assert.deepEqual([row.supplier_line,row.supplier_value,row.store_line,row.store_value,row.calculated_total_usd],['2','15.50','','','170.50']);
 assert.deepEqual(codes(one('11','15.50','170.50'),shop),[]);
 assert.equal(c.parse(c.report(c.inspect(left,right))).header.length,8);
 assert.equal(c.parse(c.lineReport(x)).rows[0].fields.absolute_difference_usd,'155.00');
});
test('source arithmetic never merges repeated products or loses multi-line references',()=>{
 const rows='sku,name,quantity,unit_usd,total_usd,ref\nAX,"Al\npha",1,2,2,first\nBX,Bravo,1,3,3,second\nAX,Alpha,2,2,3,third';
 const r=c.verifyTotals(rows);
 assert.deepEqual(r.audit.map(x=>[x.sku,x.line,x.kind]),[['AX','2','pass'],['BX','4','pass'],['AX','5','wrongTotal']]);
 const compare=c.inspect(rows,right);
 assert.deepEqual(compare.checked[0].findings.map(x=>x.kind),['duplicate','wrongTotal']);
 const m=c.parse(c.report(compare)).rows[1].fields;
 assert.equal(m.supplier_line,'5');
 assert.equal(m.source_ref,'third');
 assert.equal(m.calculated_total_usd,'4.00');
});
test('the standalone export escapes formulas in all original text fields',()=>{
 const z=c.verifyTotals('sku,name,quantity,unit_usd,total_usd,ref\n=1+1,N,4,=40+2,@hello,-2');
 const f=c.parse(c.lineReport(z)).rows[0].fields;
 assert.deepEqual([f.sku,f.unit_usd,f.source_ref,f.reported_total_usd,f.calculated_total_usd],["'=1+1","'=40+2","'-2","'@hello",'']);
});

const moneyPair=(src,shop,unit='unit_usd',a='15.5',b='15.50')=>[
  c.csv([['sku','name',unit,...(src==null?[]:['currency'])],['P-07','Pen',a,...(src==null?[]:[src])]]),
  c.csv([['sku','name','price','description','base_image',...(shop==null?[]:['currency'])],
    ['P-07','Pen',b,'Sample','x.jpg',...(shop==null?[]:[shop])]])
];
test('equal digits with different declared currencies are flagged, including implicit unit_usd',()=>{
  for(const [a,b,k] of [['USD','VND','unit_usd'],[null,'EUR','unit_usd'],['eur','GBP','price']]){
    const [x,y]=moneyPair(a,b,k);
    assert.deepEqual(codes(x,y),['currencyConflict:currency']);
    const fields=c.parse(c.report(c.inspect(x,y))).rows[0].fields;
    assert.equal(fields.supplier_value,a===null?'USD':a);
    assert.equal(fields.store_value,b);
  }
});
test('never report a numerical price difference across two currencies',()=>{
  const [x,y]=moneyPair('USD','EUR','price','15.5','18000');
  assert.deepEqual(codes(x,y),['currencyConflict:currency']);
  assert.deepEqual(codes(x,y.replace('Pen','Pencil')),['currencyConflict:currency','difference:name']);
  assert.deepEqual(codes(...moneyPair('vnd',' VND ','price','16.9','15')),['difference:price']);
});
test('blank or malformed declarations are flagged and the USD field cannot be relabeled',()=>{
  for(const val of ['', 'EURO', 'US$', 'uſd', '=10+1', '€', ' USD VND ']){
    assert.deepEqual(codes(...moneyPair('USD',val)),['currencyInvalid:currency']);
    assert.deepEqual(codes(...moneyPair(val,'USD')),['currencyInvalid:currency']);
  }
  assert.deepEqual(codes(...moneyPair('EUR','EUR')),['currencyUnit:currency']);
  assert.equal(checkOne('1','3','3','uſd').kind,'checkCurrency');
});
test('legacy files without a currency column use the original numeric comparison',()=>{
  for(const row of [[null,null,'price'],['usd',null,'unit_usd'],[null,'usd','unit_usd'],[' eur ','EUR','price']])
    assert.deepEqual(codes(...moneyPair(...row)),[]);
  assert.deepEqual(codes(...moneyPair(null,null,'price','17','19')),['difference:price']);
});
test('the field and value in the two-file report identify the invalid input',()=>{
  for(const [a,b,v,field,input] of [['none','2','6','quantity','none'],['3','bad','6','unit_usd','bad'],['3','2','bad','total_usd','bad']]){
    const result=c.inspect(one(a,b,v),right);
    const found=c.parse(c.report(result)).rows.map(r=>r.fields).find(f=>/^bad/.test(f.finding));
    assert.equal(found.field,field);assert.equal(found.supplier_value,input);
    assert.equal(found.store_line,'');assert.equal(found.supplier_line,'2');
  }
});
test('currency conflicts are independent from source arithmetic, with safe CSV output',()=>{
  const store='sku,name,price,description,base_image,currency\nAX,Alpha,15.50,Test,/file.png,=1+1';
  const r=c.inspect(one('11','15.50','15.50'),store);
  assert.deepEqual(r.checked[0].findings.map(v=>v.kind),['currencyInvalid','wrongTotal']);
  const rows=c.parse(c.report(r)).rows.map(v=>v.fields);
  assert.equal(rows[0].store_value,"'=1+1");assert.equal(rows[1].calculated_total_usd,'170.50');
  assert.equal(rows[0].calculated_total_usd,'');
});
test('a repeated SKU retains currency findings for each original source line',()=>{
  const src='sku,name,quantity,unit_usd,total_usd,currency\nAX,Alpha,3,2,6,EUR\nAX,Alpha,4,3,12,GBP';
  const result=c.inspect(src,right);
  const warnings=c.parse(c.report(result)).rows.map(v=>v.fields).filter(x=>x.field==='currency');
  assert.deepEqual(warnings.map(v=>[v.supplier_line,v.supplier_value]),[['2','EUR'],['3','GBP']]);
  assert.equal(result.audit.filter(x=>x.kind==='checkCurrency').length,2);
});
test('a single source currency error produces only one finding and keeps the other fields',()=>{
  const src=one('5','18.12','90.60','EUR');
  const result=c.inspect(src,right);
  assert.deepEqual(result.checked[0].findings.map(q=>q.kind),['currencyUnit']);
  assert.equal(result.audit[0].kind,'checkCurrency');
});

const fixture = name => fs.readFileSync(path.join(__dirname, 'examples', 'magento2', name + '.csv'), 'utf8');
test('Magento 2 example detects six independent issues and ignores translated rows', () => {
 const src = fixture('supplier'), shop = fixture('products-before');
 const result = c.inspect(src, shop);
 assert.deepEqual([result.supplier, result.store, result.skipped], [8,8,2]);
 assert.deepEqual(result.checked.flatMap(r => r.findings.map(f => [r.sku,f.kind,f.field])), [
  ['000037','difference','price'], ['DR-41','difference','qty'],
  ['DR-42','difference','mpn'], ['DR-43','difference','capacity'],
  ['DR-44','blank','description'], ['DR-45','blank','base_image']
 ]);
 const report = c.parse(c.report(result)).rows.map(x => x.fields);
 assert.equal(report[0].sku,'000037');
 assert.equal(report[1].supplier_value,'11');
 assert.equal(report[1].store_value,'1.0000');
 assert.equal(report[2].supplier_value,'0042-A');
 assert.equal(report.filter(x => x.finding === 'pass').length,2);
});
test('reviewed default rows stay clean regardless of file and column order', () => {
 const changeOrder = txt => {
  const {header,rows} = c.parse(txt);
  header.reverse();
  return c.csv([header,...rows.reverse().map(({fields}) => header.map(k => fields[k]))]);
 };
 const src=fixture('supplier'),shop=fixture('products-after');
 for(const a of [src,changeOrder(src)]) for(const b of [shop,changeOrder(shop)]){
  const result=c.inspect(a,b);
  assert.equal(result.skipped,2);
  assert.equal(result.checked.length,8);
  assert.deepEqual(result.checked.flatMap(r=>r.findings),[]);
 }
});
test('an export without base_image cannot establish whether an image is missing', () => {
 const {header,rows}=c.parse(fixture('products-after'));
 const fields=header.filter(k=>k!=='base_image');
 const thin=c.csv([fields,...rows.map(({fields:r})=>fields.map(k=>r[k]))]);
 assert.deepEqual(codes(fixture('supplier'),thin),Array(8).fill('omitted:base_image'));
});

const home = fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const plan = Function(home.split('<script id="pagePlan">')[1].split('</script>')[0]+'\nreturn pagePlan;')();
test('page counts agree with the two fictional catalog examples',()=>{
 assert.deepEqual(plan(['12','12'],3),{total:24,within:true,flag:'--page-rows A=12 B=12'});
 assert.deepEqual(plan(['11','9','5'],3),{total:25,within:true,flag:'--page-rows A=11 B=9 C=5'});
});
test('rows and categories have independent limits, including 26 distinct pages',()=>{
 assert.equal(plan(['25'],1).within,true);
 assert.equal(plan(['26'],1).within,false);
 assert.equal(plan(['25'],4).within,false);
 assert.equal(plan(Array(26).fill('1'),1).within,false);
 assert.ok(plan(Array(26).fill('999999999'),3).flag.endsWith('Z=999999999'));
 assert.equal(plan(Array(26).fill('999999999'),3).total,25999999974);
});
test('reject partial counts and invalid identifiers before preparing a flag',()=>{
 for(const s of [null,true,{},24,'','0','03','-1','1.1','1,5','1e1',' 3','1\n','1;id','1|cat','--out','１２','٢','1234567890'])
   assert.equal(plan(['2',s],2),null);
 for(const labels of [0,1.5,'1',null,NaN,5])assert.equal(plan(['3'],labels),null);
 for(const invalid of [null,[],{},Array(27).fill('1'),new Array(1)])assert.equal(plan(invalid,3),null);
});
test('the public question opens a fixed blank template and never uses an entered value',()=>{
 const tag=home.match(/<a class="planLink"[^>]*>/g);
 assert.equal(tag.length,1);
 assert.ok(tag[0].includes('href="https://github.com/ntbaoheyhey/catalog-ocr-review/issues/new?template=layout.yml"'));
 assert.ok(tag[0].includes('rel="noreferrer"'));
 assert.equal(home.includes('<form'),false);
});
