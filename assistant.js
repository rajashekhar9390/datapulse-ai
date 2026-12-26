'use strict';

const Pulse = (() => {
  const model = typeof module !== 'undefined' ? require('./model') : IntentModel;
  const auditRules = typeof module !== 'undefined' ? require('./engine') : Quality;
  const money = n => '₹' + (n / 100).toLocaleString('en-IN',{maximumFractionDigits:2});
  function predict(text) {
    const words = [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) || [])]
      .filter(t => Object.hasOwn(model.idf,t));
    const norm = Math.sqrt(words.reduce((a,t) => a + model.idf[t] ** 2,0));
    if (!norm) return null;
    let best = 0.36, label = null;
    for (const [name, vector] of model.vectors) {
      const similarity = words.reduce((a,t) => a + (vector[t] || 0) * model.idf[t],0) / norm;
      if (similarity > best) { best = similarity; label = name; }
    }
    return label;
  }

  function explain(run, text) {
    const intent = predict(text);
    const {counts:c,good,bad,flags,amount,paid,quality} = run;
    const main = Object.keys(c).sort((a,b) => c[b] - c[a])[0];
    const common = {payment:'payment mismatches',duplicate:'repeated IDs',missing:'missing fields',
      amount:'invalid amounts',date:'invalid dates',status:'unknown statuses'};
    const format = bad.filter(r => r.issues.some(k => ['date','amount','status'].includes(k))).length;
    const answer = {
      payment: [c.payment + ' payment mismatches',
        'Paid orders must match the full amount. Pending orders require zero paid. Partial payments must fall between zero and the total. Verify each difference against the payment ledger before changing any status.', 'payment'],
      duplicate: [c.duplicate + ' rows share an order ID',
        'All occurrences are held, including the first. Compare the source transactions before choosing one record. IDs ignore case and surrounding spaces.', 'duplicate'],
      missing: [c.missing + ' incomplete rows',
        'A required field is empty or contains only spaces. Recover these values from the source. Replacing a missing payment with zero could change its meaning.', 'missing'],
      format: [format + ' rows need format checks',
        c.date + ' invalid dates, ' + c.amount + ' invalid amounts and ' + c.status + ' unknown statuses. Use YYYY-MM-DD dates and unsigned rupee amounts with up to two decimals.', 'format'],
      outlier: [flags.length + ' unusual accepted orders',
        good.length < 12 ? 'At least 12 accepted orders are needed to train the local model.' :
          'The isolation forest compares amounts in this file. Scores of 0.72 or more suggest a rare value. These rows remain accepted. Verify any unusually large or small order with the source.', 'flags'],
      money: [money(amount-paid) + ' outstanding',
        'The ' + good.length + ' accepted orders total ' + money(amount) + '. Payments account for ' + money(paid) + '. Rejected orders are excluded from both figures.', 'good'],
      quality: [auditRules.percent(quality) + '% accepted',
        good.length + ' accepted and ' + bad.length + ' rejected. ' + (bad.length ?
          'Start with ' + common[main] + ' affecting ' + c[main] + ' rows. One row may have several issues.' : 'Every row passed the six checks.'), bad.length ? 'bad' : 'good'],
      export: ['Two independent exports',
        'Open Row review to download ' + good.length + ' accepted rows or ' + bad.length + ' rejected rows with record numbers and reasons. Correct the original source, then import the complete file again.', 'all']
    }[intent];
    if (!answer) return {title:'Try a retail question', detail:'I can explain payments, duplicates, missing fields, data formats, outliers, quality, balances and downloads. Ask one question at a time.'};
    const [title,detail,filter] = answer;
    const kind = ['payment','duplicate','missing','format'].includes(intent) ? intent : main;
    return {title,detail,filter,sql:bad.length && !['money','outlier','export'].includes(intent) ? sql(kind) : ''};
  }

  // Fixed identifiers only. No imported values or user prompt enters the query.
  function sql(kind) {
    const queries = {
      duplicate: `WITH checked AS (
  SELECT *, COUNT(*) OVER (
    PARTITION BY UPPER(TRIM(order_id))
  ) AS copies
  FROM dbo.orders_stage
)
SELECT * FROM checked
WHERE copies > 1 AND NULLIF(TRIM(order_id), '') IS NOT NULL;`,
      missing: `SELECT order_id, NULLIF(TRIM(customer_id), '') AS customer_id_clean
FROM dbo.orders_stage
WHERE ` + ['order_id','customer_id','amount','paid_amount','order_date','payment_status','channel']
        .map(k => "NULLIF(TRIM(" + k + "), '') IS NULL").join('\n   OR ') + ';',
      payment: `WITH payments AS (
  SELECT order_id, UPPER(TRIM(payment_status)) AS status,
    TRY_CONVERT(decimal(18,2), amount) AS due,
    TRY_CONVERT(decimal(18,2), paid_amount) AS paid
  FROM dbo.orders_stage
)
SELECT *, due - paid AS difference,
  CASE WHEN paid = due THEN 'PAID'
       WHEN paid = 0 THEN 'PENDING'
       WHEN paid BETWEEN 0 AND due THEN 'PARTIAL'
       ELSE 'REVIEW' END AS suggested_status
FROM payments
WHERE paid > due OR (status = 'PAID' AND paid <> due)
   OR (status = 'PENDING' AND paid <> 0)
   OR (status = 'PARTIAL' AND paid NOT BETWEEN 0.01 AND due - 0.01);`
    };
    return queries[kind] || `SELECT order_id, TRY_CONVERT(date, order_date, 23) AS parsed_date,
  TRY_CONVERT(decimal(18,2), amount) AS parsed_amount,
  TRY_CONVERT(decimal(18,2), paid_amount) AS parsed_paid,
  UPPER(TRIM(payment_status)) AS normalized_status
FROM dbo.orders_stage;`;
  }
  return {predict,explain,sql,money};
})();
if (typeof module !== 'undefined') module.exports = Pulse;
