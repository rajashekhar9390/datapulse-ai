# Repository Guidelines

## Project structure

DataPulse AI is a browser-based retail quality checker. Keep CSV parsing, reconciliation and anomaly scoring in `engine.js`. Put intent prediction and SQL preview logic in `assistant.js`. The browser shell consists of `index.html`, `style.css` and `app.js`. The question examples and model trainer live in `train.py`. Regenerate `model.js` after changes to the training examples.

## Development and release

Open `index.html` in a recent browser. No server, installation or remote model is required. Use Python 3.11+ and Node.js 22+ for development. Run `python train.py` to train the intent classifier. Run `node --test` for the in-memory checks. Run `python build.py` to verify the model and scripts, run tests and create `dist/DataPulse.html`.

## Style and testing

Use two spaces and camelCase for JavaScript. Use four spaces and snake_case for Python. Keep sample generation deterministic. Put regression tests in `quality.test.js`. Test each new rule with a good row and a rejected row. Check the partition invariant, overlapping reasons, CSV quoting and the boundaries of amounts and dates. Review the interface at desktop and narrow widths. No formatter or coverage threshold is required.

## Privacy and review

Use invented records only. Keep uploaded content and raw row values out of persistent history. Render untrusted text safely. Never run generated SQL. Commit with short imperative subjects. Explain the impact of rule changes, list tests and include anonymized screenshots for interface changes. Keep user transcripts and submission evidence outside this repository.
