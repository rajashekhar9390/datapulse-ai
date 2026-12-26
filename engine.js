'use strict';

const Quality = (() => {
  const columns = ['order_id', 'order_date', 'customer_id', 'amount', 'paid_amount', 'payment_status', 'channel'];
  const reasons = {
    payment: 'Payment mismatch', duplicate: 'Duplicate order ID',
    missing: 'Missing value', amount: 'Invalid amount', date: 'Invalid date', status: 'Unknown status'
  };
  const validDate = s => !s.startsWith('0000') && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  const paise = s => /^\d{1,9}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
  const eq = s => s.trim().toUpperCase();
  // One rejected row in 20,000 must not round up to a perfect batch.
  function percent(value) {
    const edge = (value > 0 && value < 0.1) || (value > 99.9 && value < 100);
    return value.toFixed(edge ? 3 : 1);
  }
  function parse(text) {
    if (typeof text !== 'string' || text.length > 4000000 || text.includes('\0')) throw Error('Use a UTF-8 CSV up to 4 MB.');
    text = text.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], value = '', quoted = false, closed = false;
    function cell() {
      if (row.length >= 32) throw Error('Use 32 columns or fewer.');
      row.push(value);
      value = '';
      closed = false;
    }
    function finish() {
      cell();
      if (row.length > 1 || row[0].trim()) rows.push(row);
      row = [];
      if (rows.length > 20001) throw Error('Use 20,000 records or fewer.');
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') value += c;
        else if (text[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === ',') cell();
      else if (c === '\r' || c === '\n') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        finish();
      } else if (closed) throw Error('Unexpected text after a quoted field.');
      else if (c === '"') {
        if (value.length) throw Error('A quote must begin a field.');
        quoted = true;
      } else value += c;
    }
    if (quoted) throw Error('A quoted field was never closed.');
    finish();
    if (rows.length < 2) throw Error('Include a header and at least one order.');
    const headers = rows.shift().map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
    const missing = columns.filter(c => !headers.includes(c));
    if (missing.length) throw Error('Required columns missing — ' + missing.join(', '));
    if (new Set(headers).size !== headers.length || headers.some(h => !/^[a-z][a-z0-9_]{0,63}$/.test(h)
      || ['reject_reasons','record_number'].includes(h))) throw Error('Use unique column names made of letters, digits and underscores. Avoid record_number and reject_reasons.');
    return {headers, rows: rows.map((r, i) => {
      if (r.length !== headers.length) throw Error('Wrong number of fields in data record ' + (i + 1) + '. Check separators and quotes.');
      return Object.fromEntries(headers.map((h,j) => [h, r[j]]));
    })};
  }

  // A small, seeded 1-D isolation forest. Short paths indicate uncommon amounts.
  function forest(data) {
    if (data.length < 12) return [];
    let seed = 1687;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const size = Math.min(128, data.length);
    const c = n => n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649) - 2 * (n - 1) / n;
    function tree(v, depth) {
      const low = Math.min(...v), high = Math.max(...v);
      if (depth >= Math.ceil(Math.log2(size)) || low === high) return depth + c(v.length);
      const cut = low + (high - low) * random();
      return {cut, left:tree(v.filter(x => x < cut), depth+1), right:tree(v.filter(x => x >= cut), depth+1)};
    }
    function path(x, node) {
      while (typeof node !== 'number') node = x < node.cut ? node.left : node.right;
      return node;
    }
    const sums = data.map(() => 0);
    const pool = data.slice();
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < size; j++) {
        const k = j + Math.floor(random() * (pool.length - j));
        [pool[j],pool[k]] = [pool[k],pool[j]];
      }
      const root = tree(pool.slice(0,size), 0);
      data.forEach((x,j) => sums[j] += path(x, root));
    }
    return sums.map(x => 2 ** (-x / 64 / c(size)));
  }
  function audit(text) {
    const {headers, rows} = parse(text);
    const freq = new Map();
    for (const row of rows) {
      const id = eq(row.order_id);
      if (id) freq.set(id, (freq.get(id) || 0) + 1);
    }
    const counts = Object.fromEntries(Object.keys(reasons).map(k => [k, 0]));
    const records = rows.map((raw,i) => {
      const row = Object.fromEntries(headers.map(k => [k,raw[k].trim()]));
      row.payment_status = eq(row.payment_status);
      const issues = [];
      if (columns.some(k => !row[k])) issues.push('missing');
      if (freq.get(eq(row.order_id)) > 1) issues.push('duplicate');
      if (row.order_date && !validDate(row.order_date)) issues.push('date');
      const amount = paise(row.amount), paid = paise(row.paid_amount);
      if ((row.amount && !amount) || (row.paid_amount && paid === null)) issues.push('amount');
      const status = row.payment_status;
      if (status && !['PAID','PENDING','PARTIAL'].includes(status)) issues.push('status');
      if (amount && paid !== null && (paid > amount || (status === 'PAID' && paid !== amount)
        || (status === 'PENDING' && paid !== 0) || (status === 'PARTIAL' && (paid === 0 || paid >= amount)))) issues.push('payment');
      issues.forEach(k => counts[k]++);
      return {id:i+1,raw,row,amount,paid,issues,flag:false};
    });
    const good = records.filter(r => !r.issues.length);
    const bad = records.filter(r => r.issues.length);
    const scores = forest(good.map(r => r.amount));
    good.forEach((r,i) => { r.score = scores[i]; r.flag = scores[i] >= 0.72; });
    const flags = good.filter(r => r.flag);
    return {headers,records,good,bad,flags,counts,quality:good.length / records.length * 100,
      amount:good.reduce((s,r)=>s+r.amount,0), paid:good.reduce((s,r)=>s+r.paid,0)};
  }
  function encode(rows) {
    function quote(v) {
      let s = String(v);
      if (/^(?:[\t\r\n]|[\s\uFEFF]*[=+@-])/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"','""') + '"';
    }
    return rows.map(row => row.map(quote).join(',')).join('\r\n');
  }
  function output(run,rejected) {
    const extra = rejected ? ['record_number','reject_reasons'] : [];
    const data = (rejected ? run.bad : run.good).map(r => [
      ...run.headers.map(h => rejected ? r.raw[h] : r.row[h]),
      ...(rejected ? [r.id,r.issues.map(k => reasons[k]).join(' | ')] : [])
    ]);
    return encode([[...run.headers,...extra],...data]);
  }
  function sample() {
    const rows = [];
    const daily = [18,24,21,29,25,32,27,31,22,28,34,29];
    daily.forEach((n,d) => {
      for (let j=0; j<n; j++) {
        const i = rows.length;
        const amount = [47,176,288].includes(i) ? 28500 + i * 50 : 240 + (i * 563 + d * 139) % 3650;
        let paid = i%8 === 0 ? 0 : i%13 === 0 ? Math.floor(amount/2) : amount;
        const status = paid === 0 ? 'PENDING' : paid === amount ? 'PAID' : 'PARTIAL';
        const r = ['ORD-'+(8501+i),'2026-12-'+String(d+1).padStart(2,'0'),'C-'+(700+i%91),amount,paid,status,['Web','Store','App'][i%3]];
        if ([9,22,30,50,95,108,121,160,191,209,234,258,271,312].includes(i)) r[4] = amount + 120;
        if ([60,112,208,280].includes(i)) r[0] = rows[i-1][0];
        if ([25,131,212,272,300].includes(i)) r[2] = '';
        if ([93,126,225].includes(i)) r[3] = 'n/a';
        if ([122,299].includes(i)) r[1] = '2026-11-31';
        rows.push(r);
      }
    });
    return encode([columns,...rows]);
  }
  return {columns,reasons,validDate,percent,paise,parse,forest,audit,encode,output,sample};
})();
if (typeof module !== 'undefined') module.exports = Quality;
