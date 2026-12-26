const test = require('node:test');
const assert = require('node:assert/strict');
const q = require('./engine');
const ai = require('./assistant');
const order = ['A1','2024-02-29','C1','10.50','10.50','PAID','Web'];
const csv = (...rows) => q.encode([q.columns, ...rows]);
const issue = row => q.audit(csv(row)).bad[0]?.issues;

test('the demo partitions every record once', () => {
  const r = q.audit(q.sample());
  assert.deepEqual([r.records.length,r.good.length,r.bad.length,r.flags.length],[320,288,32,3]);
  assert.equal(new Set([...r.good,...r.bad].map(x => x.id)).size,320);
  assert.equal(r.quality,90);
  assert.equal(q.audit(q.output(r,false)).bad.length,0);
});
test('all copies of repeated IDs are held independent of case or spaces', () => {
  const r = q.audit(csv(order,order.with(0,' a1 ')));
  assert.equal(r.counts.duplicate,2);
  assert.equal(r.good.length,0);
});
test('each rejected record carries all of its reasons', () => {
  const r = q.audit(csv(order.with(2,' ').with(4,'20.00')));
  assert.deepEqual(r.bad[0].issues,['missing','payment']);
  assert.match(q.output(r,true),/"1","Missing value \| Payment mismatch"/);
  assert.equal(r.quality,0);
});
test('exact integer paise distinguish a one-paisa discrepancy', () => {
  assert.equal(q.paise('1.01'),101);
  assert.equal(q.paise('0.29'),29);
  for (const n of ['-2','3.005','1000000000','1e6','4x']) assert.equal(q.paise(n),null);
  assert.deepEqual(issue(order.with(4,'10.49')),['payment']);
  assert.deepEqual(issue(order.with(3,'0')),['amount']);
  assert.deepEqual(issue(order.with(3,'3.005')),['amount']);
});
test('payment boundaries and normalized statuses', () => {
  for (const [status,paid,ok] of [[' paid ','10.5',true],['PARTIAL','0',false],['PARTIAL','10.50',false],
    ['PARTIAL','0.01',true],['PENDING','0',true],['PENDING','1',false],['paid','11',false]]) {
    assert.equal(!issue(order.with(4,paid).with(5,status)),ok);
  }
  assert.deepEqual(issue(order.with(5,'other')),['status']);
});
test('real ISO calendar dates include leap days', () => {
  assert.equal(issue(order),undefined);
  for (const day of ['0000-01-01','2026-02-29','02/03/2026','2024-13-12']) assert.deepEqual(issue(order.with(1,day)),['date']);
});
test('a single rejected record never displays as 100 percent', () => {
  assert.equal(q.percent(19999 / 20000 * 100),'99.995');
  assert.equal(q.percent(1 / 20000 * 100),'0.005');
  assert.equal(q.percent(100),'100.0');
});
test('quoted commas, newlines, BOM and escaped quotes survive parsing', () => {
  const value = 'Store, "inside"\nNorth';
  const r = q.audit('\uFEFF'+csv(order.with(6,value)));
  assert.equal(r.good[0].row.channel,value);
  assert.equal(q.audit(q.output(r,false)).good[0].raw.channel,value);
});
test('invalid CSV and ambiguous headers are blocked', () => {
  for (const v of ['', 'a\nb', 'a\n"missing', csv(order)+',"new"', csv(order).replace('channel','order_id'),
    csv(order)+'\n"foo"x', csv(order).replace('"order_id"','"paid_amount"'), 'x'.repeat(4000001)]) assert.throws(() => q.audit(v));
});
test('exports guard spreadsheet formulas and preserve source record positions', () => {
  const r = q.audit(csv(order,order.with(0,'B').with(2,'').with(6,'plain')).replace('plain',' =2+2'));
  assert.match(q.output(r,true),/"' =2\+2","2","Missing value"/);
  assert.match(q.output(r,false),/"A1"/);
});
test('outlier review never changes acceptance', () => {
  assert.deepEqual(q.forest([1,2,3]),[]);
  const scores = q.forest([...Array(39).fill(100),99999]);
  assert.ok(scores.at(-1)>0.72 && scores[0]<0.72);
  const run = q.audit(q.sample());
  assert.ok(run.flags.every(r => run.good.includes(r)));
  assert.deepEqual(run.flags,q.audit(q.sample()).flags);
});
test('payment totals exclude rejected records', () => {
  const r = q.audit(csv(order,order.with(0,'B').with(4,'0').with(5,'PENDING'),order.with(0,'C').with(4,'1')));
  assert.equal(r.amount-r.paid,1050);
  assert.equal(ai.explain(r,'balance entha').title,'₹10.5 outstanding');
});
test('general failure questions return a batch overview', () => {
  assert.equal(ai.predict('Why did orders fail?'),'quality');
  assert.equal(ai.predict('Why do payments fail?'),'payment');
});
test('local classifier routes supported questions and declines unfamiliar ones', () => {
  for (const [question,intent] of [['Show duplicate IDs','duplicate'],['Which payments are wrong?','payment'],
    ['show unusual orders','outlier'],['download clean csv','export'],['missing values','missing'],
    ['invalid dates','format'],['rejected rows enni','quality'],['moon landing location',null]]) {
    assert.equal(ai.predict(question),intent);
  }
});
test('SQL previews never include arbitrary uploaded values', () => {
  const run = q.audit(csv(order.with(2,"'malicious'").with(4,'4')));
  const result = ai.explain(run,'payment mismatch SQL');
  assert.ok(result.sql.includes('suggested_status'));
  assert.doesNotMatch(result.sql,/malicious|INSERT|UPDATE|DELETE|DROP/i);
});
