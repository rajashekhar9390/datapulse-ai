"""Fit a small TF-IDF nearest-example classifier from curated retail questions."""
import json
import math
import re
from collections import Counter
from pathlib import Path

EXAMPLES = {
    "payment": [
        "why do payments fail", "which payments do not match", "payment mismatch",
        "orders paid too much", "wrong payment status", "reconcile the amounts",
        "payment lo theda enti", "overpaid orders", "mismatched amounts",
    ],
    "duplicate": [
        "which order ids repeat", "show duplicates", "duplicate orders enni",
        "repeated ids in the file", "why hold both copies", "find duplicate order ids",
    ],
    "missing": [
        "show missing values", "null customer id", "blank fields", "empty columns",
        "which cells have gaps", "customer id ledu", "missing details enni",
    ],
    "format": [
        "invalid dates", "invalid amount format", "wrong data types", "schema errors",
        "unrecognized status", "bad dates and amounts", "date problem enti",
    ],
    "outlier": [
        "unusual orders", "highest anomaly score", "show ai flags", "detect outliers",
        "why are rows flagged", "unusual amounts enduku", "large amounts", "high value orders",
    ],
    "money": [
        "total revenue", "how much is outstanding", "pending balance", "what was collected",
        "total value of accepted orders", "paid total", "balance entha", "amount due",
    ],
    "quality": [
        "quality score", "how many rows passed", "why were orders rejected",
        "what failed", "summarize this file", "biggest issue", "rejected rows enni",
        "most common problem", "what should i fix first", "why were rows held",
        "which orders fail validation", "why did the batch fail", "failed orders summary",
    ],
    "export": [
        "download clean csv", "where are rejected records", "get both exports",
        "how to fix this extract", "download files ela", "how to clean rows",
    ],
}
STOP = set("a an are do does for have how i in is many my of on show me the this to were what which why".split())


def train():
    samples = [(name, set(re.findall("[a-z0-9]+", q)) - STOP)
               for name, questions in EXAMPLES.items() for q in questions]
    freq = Counter(t for _, words in samples for t in words)
    idf = {t: round(1 + math.log((1 + len(samples)) / (1 + freq[t])), 6) for t in sorted(freq)}
    vectors = []
    for name, words in samples:
        norm = math.sqrt(sum(idf[w] ** 2 for w in sorted(words)))
        vectors.append([name, {t: round(idf[t] / norm, 6) for t in sorted(words)}])
    return {"idf": idf, "vectors": vectors}


def source():
    weights = json.dumps(train(), separators=(",", ":"))
    return ("// Generated locally by train.py\nconst IntentModel = " + weights
            + ";\nif (typeof module !== 'undefined') module.exports = IntentModel;\n")


if __name__ == "__main__":
    Path(__file__).with_name("model.js").write_bytes(source().encode())
    print("Trained", len(train()["vectors"]), "examples across", len(EXAMPLES), "intents")
