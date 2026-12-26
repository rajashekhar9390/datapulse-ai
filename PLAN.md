# DataPulse AI design record

## Understand

A retail team receives an order extract and payment amounts. An invalid amount or duplicate ID can distort a daily total. Rejecting the entire file would delay valid orders. The project owner chose **retail orders and payments** and **keep good rows, separate rejected rows with reasons**.

## Plan

1. Read a UTF-8 retail CSV locally. Require an explicit schema so that a column shift cannot silently change billing data.
2. Check identity, dates, required fields, rupees and payment consistency. Hold every occurrence of a repeated ID for review. Keep multiple reasons per row.
3. Split the input once. Accepted and rejected counts must add up to the original count. Use the percentage accepted as the quality score.
4. Learn unusual amounts from the accepted rows. Mark outliers for optional review without asserting fraud or changing the decision.
5. Classify English and Romanized Telugu questions locally, ground answers in calculated totals and provide reviewable SQL suggestions.
6. Test the report, two downloads, repeat runs, mobile layout and privacy boundary. Package a single offline HTML release.

## Decisions and limits

The reviewer can reproduce every example using generated orders. Use only fictitious fixtures. The app is a local audit tool, with no connection to a bank or production database. Payments use integer paise. The assistant answers supported intents, never executes SQL and does not send rows to an AI service.
