"""Reconcile Tesseract TSV extracts from a fixed catalog layout. Python 3.9+."""
import argparse
import csv
import json
import re
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

FIELDS = ("batch", "row", "sku", "name", "quantity", "unit_usd", "category",
          "total_usd", "min_word_score")


def safe_text(s):
    if not s.strip() or s.lstrip().startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠")):
        raise ValueError("Unsafe or missing CSV text")
    if any(ord(c) < 32 for c in s):
        raise ValueError("Control character in text")
    return s


def qty(s):
    if not re.fullmatch(r"[0-9]{1,9}", s):
        raise ValueError("Expected a non-negative integer quantity")
    return int(s)


def lines(source):
    groups = defaultdict(list)
    with source.open(encoding="utf-8-sig", newline="") as f:
        for w in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            if w["level"] == "5" and w["text"].strip():
                key = tuple(w[k] for k in ("page_num", "block_num", "par_num", "line_num"))
                groups[key].append(w)
    for words in groups.values():
        yield sorted(words, key=lambda w: int(w["left"]))


def classify(name, classes):
    tags = [label for label, words in classes.items()
            if any(re.search(r"(?<!\w)" + re.escape(w) + r"(?!\w)", name, re.I)
                   for w in words if w.strip())]
    if len(tags) != 1:
        raise ValueError("Missing or ambiguous category for " + name)
    return safe_text(tags[0])


def parse(source, batch, classes, expected):
    n = 0
    for words in lines(source):
        parts = [w["text"] for w in words]
        if not re.fullmatch(r"[A-Z]{2,8}-[0-9]{2,12}", parts[0]):
            continue
        n += 1
        if len(parts) < 4 or not re.fullmatch(r"[0-9]{1,10}\.[0-9]{2}", parts[-1]):
            raise ValueError(f"Check row {n} of {batch} against the source")
        name = safe_text(" ".join(parts[1:-2]))
        price, quantity = Decimal(parts[-1]), qty(parts[-2])
        scores = [float(w["conf"]) for w in words]
        if not all(0 <= c <= 100 for c in scores):
            raise ValueError("Word score outside expected range")
        yield dict(batch=batch, row=n, sku=parts[0], name=name, quantity=quantity,
                   unit_usd=str(price), category=classify(name, classes),
                   total_usd=str(price * quantity), min_word_score=round(min(scores), 1))
    if n != expected:
        raise ValueError(f"Check {batch}: expected {expected} rows, found {n}")


def apply_edits(rows, changes):
    result = {r["sku"]: r.copy() for r in rows}
    if len(result) != len(rows):
        raise ValueError("Duplicate SKU")
    seen = set()
    for c in changes:
        sku = c["sku"]
        if sku not in result or sku in seen or c["field"] != "quantity" or not c["reason"].strip():
            raise ValueError("Unknown, repeated or unsupported edit")
        seen.add(sku)
        r = result[sku]
        if (r["batch"], str(r["row"]), str(r["quantity"])) != (c["batch"], c["row"], c["observed"]):
            raise ValueError("Stale or misplaced correction for " + sku)
        r["quantity"] = qty(c["corrected"])
        r["total_usd"] = str(Decimal(r["unit_usd"]) * r["quantity"])
    return list(result.values())


def page_counts(entries):
    """Parse explicit page IDs so a missing page cannot shift later row checks."""
    counts = {}
    for entry in entries:
        match = re.fullmatch(r"([A-Z0-9]{1,12})=([1-9][0-9]{0,8})", entry)
        if not match:
            raise ValueError("Use PAGE=ROWS, for example A=12 B=8")
        batch, count = match.groups()
        if batch in counts:
            raise ValueError("Repeated page ID: " + batch)
        counts[batch] = int(count)
    if not counts:
        raise ValueError("Specify at least one page")
    return counts


def run(root, out, expected=12):
    """Validate one common row count or a complete mapping of page IDs to counts."""
    counts = expected.values() if isinstance(expected, dict) else [expected]
    if any(type(n) is not int or n <= 0 for n in counts):
        raise ValueError("Rows per page must be positive integers")
    classes = json.loads((root / "classes.json").read_text(encoding="utf-8"))
    pages = sorted((root / "ocr").glob("read-*.tsv"))
    if not pages:
        raise ValueError("Missing OCR inputs")
    if isinstance(expected, dict):
        batches = {page.stem[5:] for page in pages}
        if set(expected) != batches:
            missing = sorted(set(expected) - batches)
            extra = sorted(batches - set(expected))
            raise ValueError(f"Check page IDs. Missing: {missing}. Unexpected: {extra}.")
    before = []
    for page in pages:
        batch = page.stem[5:]
        if not re.fullmatch(r"[A-Z0-9]{1,12}", batch):
            raise ValueError("Invalid batch name")
        count = expected[batch] if isinstance(expected, dict) else expected
        before.extend(parse(page, batch, classes, count))
    with (root / "corrections.csv").open(encoding="utf-8-sig", newline="") as edits:
        after = apply_edits(before, csv.DictReader(edits))
    out.mkdir(exist_ok=True, parents=True)
    for name, rows in [("ocr-before-review.csv", before), ("catalog.csv", after)]:
        with (out / name).open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(rows)
    with (out / "labels.jsonl").open("w", encoding="utf-8", newline="\n") as f:
        for r in after:
            f.write(json.dumps(dict(id=r["sku"], input=r["name"], label=r["category"]),
                               ensure_ascii=False) + "\n")
    print(f"{len(after)} rows, {sum(a != b for a, b in zip(before, after))} changed")
    return after


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", type=Path, default=Path("."))
    p.add_argument("--out", type=Path, default=Path("results"))
    size = p.add_mutually_exclusive_group()
    size.add_argument("--rows-per-page", type=int, default=12,
                      help="Expected number of products on every page (default 12)")
    size.add_argument("--page-rows", nargs="+", action="extend", metavar="PAGE=ROWS",
                      help="Expected products for each page, for example A=12 B=8")
    args = p.parse_args()
    try:
        expected = page_counts(args.page_rows) if args.page_rows else args.rows_per_page
        run(args.source, args.out, expected)
    except ValueError as exc:
        p.error(str(exc))
