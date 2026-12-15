import unittest
import json
import csv
from decimal import Decimal
from pathlib import Path
from collections import Counter
from tempfile import TemporaryDirectory
import review


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(__file__).resolve().parent
        with (self.root / 'corrections.csv').open(newline='') as f:
            self.edit = next(csv.DictReader(f))
        self.old = dict(batch='B', row=7, sku='CAT-3735', quantity=1,
                        unit_usd='15.50', total_usd='15.50')

    def test_snapshot(self):
        with TemporaryDirectory() as tmp:
            dest = Path(tmp)
            records = review.run(self.root, dest)
            self.assertEqual(len(records), 24)
            self.assertEqual(len({r['sku'] for r in records}), 24)
            self.assertEqual(Counter(r['category'] for r in records),
                             dict(Stationery=8, Home=8, Electronics=8))
            self.assertEqual(sum(Decimal(r['total_usd']) for r in records), Decimal('7635.75'))
            labels = [json.loads(x) for x in (dest / 'labels.jsonl').read_text().splitlines()]
            self.assertEqual(labels, [dict(id=r['sku'], input=r['name'], label=r['category'])
                                      for r in records])
            for file in ('catalog.csv', 'ocr-before-review.csv', 'labels.jsonl'):
                self.assertEqual((dest / file).read_bytes(), (self.root / 'results' / file).read_bytes())

    def test_edit_trace(self):
        [row] = review.apply_edits([self.old], [self.edit])
        self.assertEqual((row['quantity'], row['total_usd']), (11, '170.50'))
        self.assertEqual(self.old['quantity'], 1)

    def test_missing_record(self):
        classes = json.loads((self.root / 'classes.json').read_text())
        with self.assertRaisesRegex(ValueError, 'expected 13'):
            list(review.parse(self.root / 'ocr/read-A.tsv', 'A', classes, 13))

    def test_stale_edit(self):
        for field, value in [('row', '3'), ('batch', 'A'), ('observed', '11'), ('sku', 'CAT-0001'),
                             ('corrected', 'one'), ('corrected', '-1'), ('field', 'sku')]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                review.apply_edits([self.old], [dict(self.edit, **{field: value})])

    def test_duplicates(self):
        with self.assertRaises(ValueError):
            review.apply_edits([self.old] * 2, [])
        with self.assertRaises(ValueError):
            review.apply_edits([self.old], [self.edit] * 2)

    def test_categories(self):
        classes = json.loads((self.root / 'classes.json').read_text())
        for word in ('Unknown', 'USB notebook', 'Juggernaut'):
            with self.assertRaises(ValueError):
                review.classify(word, classes)

    def test_csv_text(self):
        for word in ('=1+2', ' @SUM(A1)', '−ok\n', '+1', '-8', '＝F1', '\tbad'):
            with self.assertRaises(ValueError):
                review.safe_text(word)


if __name__ == '__main__':
    unittest.main()
