# DataPulse AI

An offline quality checker for retail orders and payments. Release usable records immediately and return the rest to the source team with the reasons attached.

## Run it

Download **DataPulse.html** from the [latest release](https://github.com/rajashekhar9390/datapulse-ai/releases/latest) and open it in a current desktop Chrome or Edge browser. Alternatively, extract the repository ZIP and open `index.html` beside the JavaScript and CSS files. No login, paid API, server or package installation is needed.

## Try a 60-second reconciliation

1. Start with 320 invented orders. The overview reports 288 accepted, 32 rejected and three unusual amounts among the accepted orders.
2. Select **Payment mismatch** to inspect 14 affected records. Open **Row review** to download the two CSV files. Downloads always cover the entire batch.
3. Ask Pulse **Balance entha?** The accepted total is ₹6,92,918. After ₹5,35,818 in payments the outstanding balance is ₹1,57,100.
4. Try **Payment mismatch** in Ask Pulse. Expand **Suggested SQL** to inspect a SQL Server diagnostic query. The app never connects to a database or executes SQL.
5. Use **Save report** and select **Save as PDF**. Use **Import CSV → Download sample CSV** to try editing a copy. Run history stores the latest 20 summaries in this browser.

## Input contract

Use UTF-8, comma delimiters, a header row and up to 20,000 records or 4 MB. Quoted fields, escaped quotes, embedded newlines and extra named columns are supported. Headers are normalized to lowercase with underscores. Column order is flexible. Blank lines are skipped. Invalid headers, bad quoting or unequal field counts stop the import and preserve the current batch.

```csv
order_id,order_date,customer_id,amount,paid_amount,payment_status,channel
ORD-100,2026-12-01,C-01,450.50,450.50,PAID,Web
ORD-101,2026-12-02,C-02,600,200,PARTIAL,Store
```

All seven fields are required. Use real YYYY-MM-DD dates. A repeated ID holds every copy after trimming and case normalization. Enter a positive order amount and a nonnegative paid amount with up to nine integer digits and two decimal places. Paid means equal amounts, pending means zero paid, and partial means strictly between zero and the order amount.

Accepted rows have whitespace trimmed and status uppercased. Rejected rows include the input record number and every applicable reason. Cells that resemble spreadsheet formulas receive a leading apostrophe on export. Keep the original file for reconciliation. Treat IDs as text when reopening in a spreadsheet.

## Local AI and limits

- A Python-trained TF-IDF nearest-example classifier recognizes eight question categories using 64 English and Romanized Telugu examples. Responses use the current batch and reviewed templates. Unsupported questions can be misclassified. Ask one short question at a time.
- A seeded isolation forest fits 64 trees on accepted order amounts when at least 12 are available. Scores from 0.72 trigger advisory flags. Review rare orders manually. Flags never change the exports.
- SQL previews assume a text staging table called `dbo.orders_stage`. Check the schema and source ledger before acting. The previews illustrate investigation and may differ from strict browser validation.

Only counts and timestamps persist. Clearing history removes these summaries. Reloading returns to the sample. Files and questions stay in the page. Keep individual exports and reports private.

## Development

Use Python 3.11+ and Node.js 22+. Only standard libraries are required.

```sh
python train.py
node --test
python build.py
```

Training regenerates the checked-in weights. The build verifies those weights, runs the tests, checks JavaScript syntax and packages `dist/DataPulse.html`. See [project decisions](PLAN.md), [review notes](REVIEW.md) and [contributor guidance](AGENTS.md).

Built with Codex for the Build with Codex Challenge. The project owner chose the retail domain and separate accepted and rejected outputs. Codex assisted with design, implementation, testing and documentation.
