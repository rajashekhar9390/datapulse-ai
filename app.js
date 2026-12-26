'use strict';

const Q = Quality;
const $ = id => document.getElementById(id);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const icons = {
  upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  report:'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h5',
  spark:'M10 3c-1 6-2 8-8 9 6 1 7 3 8 9 1-6 2-8 8-9-6-1-7-3-8-9ZM19 2v6m-3-3h6m-2 12v4m-2-2h4',
  file:'M5 3h14v18H5zM5 9h14M5 15h14M12 3v18',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
};
const icon = (name,n=17) => '<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="'+icons[name]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const button = (action,label,cls='',value='') => '<button type="button" data-act="'+action+'" class="'+cls+'" data-value="'+esc(value)+'">'+label+'</button>';
const num = n => n.toLocaleString('en-IN');
const money = Pulse.money;
const historyKey = 'dp-checks-v1';
const sampleCSV = Q.sample();
let run = Q.audit(sampleCSV), nameOfFile = 'retail_orders.csv', demo = true;
let view = 'Overview', filter = 'all', page = 0, timer, historyRows = [], persistent = true;
try {
  const saved = JSON.parse(localStorage.getItem(historyKey) || '[]');
  if (Array.isArray(saved)) historyRows = saved.filter(r =>
    r && ['time','total','passed','flags'].every(k => Number.isSafeInteger(r[k]) && r[k] >= 0)
    && r.total > 0 && r.passed <= r.total && r.flags <= r.passed)
    .map(({time,total,passed,flags}) => ({time,total,passed,flags})).slice(0,20);
} catch { persistent = false; }
function persist() {
  try { localStorage.setItem(historyKey,JSON.stringify(historyRows)); persistent = true; }
  catch { persistent = false; }
}
function notify(text) {
  clearTimeout(timer);
  $('notice').textContent = text;
  $('notice').hidden = false;
  timer = setTimeout(() => $('notice').hidden = true,4200);
}
function loadCSV(text, name, isSample) {
  const next = Q.audit(text);
  run = next;
  $('print').replaceChildren();
  nameOfFile = name;
  demo = isSample;
  historyRows.unshift({time:Date.now(),total:run.records.length,passed:run.good.length,flags:run.flags.length});
  historyRows = historyRows.slice(0,20);
  persist();
  go('Overview');
  notify('Checked ' + num(run.records.length) + ' orders' + (persistent ? '' : ' · History is session only'));
}
function download(text, file, type='text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.download = file;
  a.href = URL.createObjectURL(new Blob([text],{type}));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),5000);
}
function go(next, selection='all') {
  $('modal').close();
  view = next;
  filter = selection;
  page = 0;
  document.querySelectorAll('[data-nav]').forEach(b => {
    if (b.dataset.nav === view) b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  $('title').textContent = view === 'Overview' ? 'Quality overview' : view;
  $('meta').innerHTML = view === 'Run history' ? 'Last 20 imports and explicit sample runs · Counts only' :
    icon('file',15) + '<span>'+esc(nameOfFile)+'</span>' + (demo ? '<b>Sample data</b>' : '') +
    '<span>·</span><span>'+num(run.records.length)+' rows</span><span>·</span><span>'+run.headers.length+' columns</span>';
  document.querySelector('.top .buttons').hidden = view === 'Run history';
  if (view==='Overview') overview();
  if (view==='Row review') review();
  if (view==='Run history') showHistory();
  window.scrollTo(0,0);
}

function summary() {
  const pct = Q.percent(run.quality).replace(/\.0$/,'');
  const wave = Array.from({length:19},(_,i) => '<path d="M0 '+(86+i*3)+' Q170 '+(190-i*5)+' 310 '+(105+i*3)+' T720 '+(40+i*4)+'" />').join('');
  const stat = (label,n,caption,color) => '<div class="stat"><small><i class="dot '+color+'"></i>'+label+'</small><strong>'+num(n)+'</strong><p>'+caption+'</p></div>';
  return '<section class="summary"><svg class="wave" viewBox="0 0 720 180" stroke="#6784e6" stroke-width=".65" fill="none" aria-hidden="true">'+wave+'</svg>'+
    '<div class="metric"><div class="ring"><svg viewBox="0 0 110 110" aria-hidden="true"><g fill="none" stroke-width="9"><circle cx="55" cy="55" r="48" stroke="#354870"/><circle cx="55" cy="55" r="48" pathLength="100" stroke-dasharray="'+run.quality+' 100" transform="rotate(-90 55 55)" stroke="#62ebcf" stroke-linecap="round"/></g></svg><strong style="font-size:'+(pct.length > 4 ? 15 : 20)+'px">'+pct+'%</strong></div>'+
    '<div><b>Quality score</b><p>Share of rows passing<br>all six checks</p></div></div>'+
    stat('Accepted',run.good.length,'Ready to export','teal')+stat('Rejected',run.bad.length,'Needs correction','coral')+
    stat('AI flags',run.flags.length,'Accepted outliers','purple')+'</section>';
}
function trend() {
  const groups = new Map();
  for (const r of run.records) {
    const d = r.row.order_date;
    if (!Q.validDate(d)) continue;
    if (!groups.has(d)) groups.set(d,[0,0]);
    groups.get(d)[r.issues.length ? 1 : 0]++;
  }
  const days = [...groups.keys()].sort().slice(-12);
  const max = Math.max(1,...days.map(d => groups.get(d).reduce((a,b) => a+b)));
  const bars = days.map(d => {
    const [a,b] = groups.get(d), total = a+b;
    const title = d+' · '+a+' accepted, '+b+' rejected';
    return '<div class="pillar" title="'+title+'" aria-label="'+title+'"><b>'+total+'</b><div style="height:'+total/max*80+'%"><i style="height:'+100*b/total+'%"></i></div></div>';
  }).join('');
  const invalid = run.records.filter(r => !Q.validDate(r.row.order_date)).length;
  return '<section class="card"><div class="spread"><h2>Daily order checks</h2><div class="legend"><span><i class="dot" style="color:#27b79e"></i>Accepted</span><span><i class="dot" style="color:#ff8b76"></i>Rejected</span></div></div>'+
    '<p class="hint">Latest '+days.length+' order dates'+(invalid ? ' · '+invalid+' rows without a valid date omitted' : '')+'</p>'+
    (bars ? '<div class="bars">'+bars+'</div><div class="axis"><span>'+days[0]+'</span><span>'+(days.length>1?days.at(-1):'')+'</span></div>' : '<div class="empty">No valid dates to chart.</div>')+'</section>';
}
function overview() {
  const colors = ['#435de2','#7187ef','#8c9ff0','#a3b2f5','#b2c1ef','#bdcdf4'];
  const ranked = Object.entries(run.counts).filter(([,v]) => v).sort((a,b)=>b[1]-a[1]);
  const reasons = ranked.map(([key,n],i) => button('filter','<span>'+Q.reasons[key]+'</span><span class="track"><i style="width:'+n/ranked[0][1]*100+'%;background:'+colors[i]+'"></i></span><b>'+n+'</b>','reason',key)).join('');
  const top = ranked[0];
  const insight = top ? Q.reasons[top[0]]+' affects '+top[1]+' of '+run.bad.length+' rejected rows.' :
    'All rows passed the six checks.';
  const fact = (k,v) => '<div class="fact"><div>'+k+'<strong>'+money(v)+'</strong></div></div>';
  $('panel').innerHTML = summary()+
    '<div class="grid">'+trend()+'<section class="card"><div class="spread"><h2>Rejection reasons</h2>'+button('filter','Review rows '+icon('arrow',15),'link','bad')+'</div><p class="hint">Rows per check · A row can have multiple issues</p><div class="reasons">'+(reasons || '<div class="empty">No rejections in this batch.</div>')+'</div></section></div>'+
    '<section class="insight card"><div class="glyph">'+icon('spark',26)+'</div><div><div class="overline">Pulse insight</div><h2>'+insight+'</h2><p>'+ (run.good.length<12?'At least 12 accepted orders are needed for anomaly detection.':num(run.flags.length)+' accepted orders have unusual amounts. Review before reporting.')+'</p></div>'+
    '<div class="buttons">'+(top?button('sql','Inspect SQL','',top[0]):'')+button('filter','View AI flags '+icon('arrow',15),'ask','flags')+'</div></section>'+
    '<section class="card facts">'+fact('Accepted order value',run.amount)+fact('Payments received',run.paid)+fact('Outstanding',run.amount-run.paid)+'</section>';
}
const filters = {all:'All orders',good:'Accepted',bad:'Rejected',flags:'AI flags',...Q.reasons,format:'Format issues'};
function review() {
  $('panel').innerHTML = '<section class="card"><div class="spread controls"><div class="buttons"><select id="filter" aria-label="Filter rows">'+
    Object.entries(filters).map(([k,v]) => '<option value="'+k+'">'+v+'</option>').join('')+
    '</select><input id="query" type="search" aria-label="Search orders" placeholder="Order or customer ID"></div><div class="buttons">'+
    button('good',icon('download')+'Accepted CSV','primary')+button('bad',icon('download')+'Rejected CSV')+
    '</div></div><p class="hint">Both downloads cover the entire batch. Filters only change this table.</p><div id="table"></div></section>';
  $('filter').value = filter;
  $('filter').onchange = e => {filter = e.target.value; page = 0; rows();};
  $('query').oninput = () => {page = 0; rows();};
  rows();
}
function rows() {
  const search = $('query').value.trim().toLowerCase();
  const selected = run.records.filter(r => {
    if (![r.row.order_id,r.row.customer_id].some(s => s.toLowerCase().includes(search))) return false;
    if (filter === 'all') return true;
    if (filter === 'good') return !r.issues.length;
    if (filter === 'bad') return r.issues.length;
    if (filter === 'flags') return r.flag;
    if (filter === 'format') return r.issues.some(k => ['date','status','amount'].includes(k));
    return r.issues.includes(filter);
  });
  const start = page * 10;
  const body = selected.slice(start,start+10).map(r => {
    const cells = [r.id,r.row.order_id,r.row.order_date,r.row.customer_id,r.amount === null ? r.row.amount : money(r.amount),
      r.paid === null ? r.row.paid_amount : money(r.paid),r.row.payment_status,r.row.channel];
    return '<tr>'+cells.map(s => '<td title="'+esc(s)+'">'+esc(s || '—')+'</td>').join('')+'<td class="issues">'+
      (r.issues.length ? r.issues.map(k => '<span class="badge bad">'+Q.reasons[k]+'</span>').join('') :
        '<span class="badge good">Accepted</span>'+(r.flag ? '<span class="badge flag">AI '+r.score.toFixed(2)+'</span>' : ''))+'</td></tr>';
  }).join('');
  $('table').innerHTML = (body ? '<div class="table"><table><thead><tr>'+['#','Order','Date','Customer','Amount','Paid','Status','Channel','Decision / reasons'].map(h => '<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>' : '<div class="empty">No rows match this filter.</div>')+
    '<div class="spread"><p class="hint">'+(selected.length?start+1:0)+'–'+Math.min(start+10,selected.length)+' of '+selected.length+' rows</p><div class="buttons">'+(page?button('prev','Previous'):'')+(start+10<selected.length?button('next','Next'):'')+'</div></div>';
}
function showHistory() {
  $('panel').innerHTML = '<section class="card"><div class="spread"><h2>Recent checks</h2>'+button('clear','Clear history')+'</div><p class="hint">Only totals and times are kept '+(persistent ? 'in this browser.' : 'during this session.')+' Refreshing opens a new sample.</p>'+
    (historyRows.length ? '<div class="table"><table><tr><th>Local time</th><th>Rows</th><th>Accepted</th><th>Rejected</th><th>AI flags</th><th>Score</th></tr>'+
      historyRows.map(r => '<tr><td>'+new Date(r.time).toLocaleString('en-IN')+'</td><td>'+r.total+'</td><td>'+r.passed+'</td><td>'+(r.total-r.passed)+'</td><td>'+r.flags+'</td><td>'+Q.percent(100*r.passed/r.total)+'%</td></tr>').join('')+'</table></div>' :
      '<div class="empty">Import a file or load the sample to record your first check.</div>')+'</section>';
}
function modal(title,html) {
  $('heading').textContent = title;
  $('body').innerHTML = html;
  $('error').textContent = '';
  $('modal').showModal();
}
function importer() {
  modal('Import retail orders','<p>Choose a UTF-8 CSV with up to 20,000 orders and 4 MB. Your records stay on this device.</p><p class="hint">Required columns in any order</p><pre>'+Q.columns.join(', ')+'</pre><p class="hint">Use YYYY-MM-DD, rupees and PAID, PARTIAL or PENDING. Extra columns are retained.</p><input aria-label="Select retail CSV" type="file" id="file" accept=".csv,text/csv"><div class="spread">'+button('template','Download sample CSV','link')+button('run','Run checks','primary')+'</div>');
}
async function checkFile() {
  const file = $('file').files[0];
  if (!file) throw Error('Choose a CSV first.');
  if (file.size > 4000000) throw Error('Choose a file up to 4 MB.');
  const input = $('file');
  const bytes = await file.arrayBuffer();
  if (!$('modal').open || input !== $('file') || input.files[0] !== file) return;
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { throw Error('Save the CSV as UTF-8 and try again.'); }
  loadCSV(text,file.name,false);
}
const sqlBlock = sql => '<p class="hint">SQL Server preview for dbo.orders_stage. Adapt to your schema and review against source records. This diagnostic query does not update data.</p><pre>'+esc(sql)+'</pre>'+button('save-sql','Download SQL');
function ask() {
  modal('Ask Pulse','<p class="hint">Local question classifier · English or Romanized Telugu. Ask about one issue at a time.</p><form id="chat"><input required maxlength="200" aria-label="Question" placeholder="What should I fix first?"><button class="primary">Ask</button></form><div class="chips">'+
    ['Why were orders rejected?','Payment mismatch','Balance entha?','Show AI flags','Duplicate IDs'].map(s => button('prompt',s,'',s)).join('')+'</div><div id="answer" aria-live="polite"></div>');
  $('chat').onsubmit = e => {e.preventDefault();answer($('chat').querySelector('input').value);};
  $('chat').querySelector('input').focus();
}
function answer(q) {
  $('chat').querySelector('input').value = q;
  const a = Pulse.explain(run,q);
  $('answer').innerHTML = '<div class="answer"><h3>'+esc(a.title)+'</h3><p>'+esc(a.detail)+'</p>'+
    (a.filter ? button('filter','Review rows '+icon('arrow',14),'',a.filter):'')+
    (a.sql ? '<details><summary>Suggested SQL</summary>'+sqlBlock(a.sql)+'</details>':'')+'</div>';
}
function prepareReport() {
  $('print').innerHTML = '<h1>DataPulse AI · Retail quality report</h1><p>'+esc(nameOfFile)+' · '+new Date().toLocaleString('en-IN')+'</p><h2>'+Q.percent(run.quality)+'% accepted</h2><p>'+run.records.length+' records · '+run.good.length+' accepted · '+run.bad.length+' rejected</p><table><tr><th>Check</th><th>Rows affected</th></tr>'+
    Object.entries(run.counts).map(([k,n]) => '<tr><td>'+Q.reasons[k]+'</td><td>'+n+'</td></tr>').join('')+
    '</table><p>Counts overlap when a record has more than one problem.</p><h2>Accepted payments</h2><p>'+money(run.amount)+' order value · '+money(run.paid)+' paid · '+money(run.amount-run.paid)+' outstanding</p><h2>Model review</h2><p>'+
    (run.good.length < 12 ? 'Insufficient data for anomaly scoring.' : run.flags.length+' accepted orders flagged by the local isolation forest at a threshold of 0.72.')+'</p><p>Review flags separately. Export rejected rows to investigate individual reasons.</p>';
}
window.addEventListener('beforeprint',prepareReport);
document.addEventListener('click',async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const {nav,act,value} = b.dataset;
  if (nav) return go(nav);
  try {
    switch (act) {
      case 'close': $('modal').close(); break;
      case 'import': importer(); break;
      case 'run': await checkFile(); break;
      case 'template': download(sampleCSV,'retail_orders.csv'); break;
      case 'sample': if (demo || confirm('Replace this batch with sample data?')) loadCSV(sampleCSV,'retail_orders.csv',true); break;
      case 'clear': if (confirm('Clear saved totals on this device?')) {historyRows=[];persist();showHistory();} break;
      case 'filter': go('Row review',value); break;
      case 'prev': page--; rows(); break;
      case 'next': page++; rows(); break;
      case 'good': case 'bad': download(Q.output(run,act==='bad'),act==='bad'?'rejected.csv':'accepted.csv'); break;
      case 'ask': ask(); break;
      case 'prompt': answer(value); break;
      case 'sql': modal(Q.reasons[value],sqlBlock(Pulse.sql(value))); break;
      case 'save-sql': download($('body').querySelector('pre').textContent,'review.sql','text/plain'); break;
      case 'report': prepareReport(); window.print(); break;
      case 'rules': modal('How checks work','<p>We hold rows with missing fields, repeated order IDs, invalid calendar dates, invalid amounts, unknown statuses or payment mismatches. Every occurrence of a repeated ID is held.</p><p>Paid orders must match in full. Pending orders have zero paid. Partial payments fall strictly between zero and the total.</p><p>At least 12 accepted records train a local isolation forest. An anomaly score of 0.72 or higher prompts review. It never rejects an order.</p><p>Use Save report and choose Save as PDF in the print dialog. Only aggregate counts and times are saved in browser history.</p>'); break;
    }
  } catch (err) { if ($('modal').open) $('error').textContent = err.message; else notify(err.message); }
});
go('Overview');
