# Release review

## What changed during testing

- A general question about failing orders was classified as a payments question. The first test run had 13 passes and one failure. Three additional training examples separate broad batch failures from payment failures. Regression checks cover both questions.
- Browser testing found that a report could outlive the batch it described. Import now clears the prepared report and printing rebuilds it from the current batch.
- Rounding one rejected row in 20,000 to a perfect result would mislead a reviewer. Values near 0% and 100% now keep three decimal places.
- SQL snippets use fixed identifiers. Imported values and questions are excluded from the query text. Status suggestions require manual review.
- Malformed CSV structure blocks the entire import. Row-level issues go into the rejected export with record numbers. A file with multiple reasons for one row can have more reason counts than rejected rows.

## Repeat the browser check

Run the release in offline Chrome at desktop and mobile widths. Inspect a payment issue, try both an English and a Romanized Telugu question, download a SQL suggestion and verify the two CSV counts. Check search and pagination. Print the sample report.

Try an invalid header and confirm the existing batch remains. Next import two unique orders, one valid and one with a bad date and mismatched payment. Confirm one accepted row and a single rejection with both reasons. Reload and check that history shows totals. Clear history.

## Limits

The sample data is synthetic. Browser checks use emulated widths. There is no claim of production deployment, fraud detection accuracy or a live Azure connection. The classification tests are small regression examples and do not estimate accuracy across arbitrary questions.
