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

    def test_uneven_pages_and_labels(self):
        with TemporaryDirectory() as tmp:
            source = Path(tmp)
            (source / 'ocr').mkdir()
            for filename in ('classes.json', 'corrections.csv', 'ocr/read-A.tsv', 'ocr/read-B.tsv'):
                (source / filename).write_bytes((self.root / filename).read_bytes())
            # A last page with one new product, using the original TSV layout.
            lines = (source / 'ocr/read-A.tsv').read_text().splitlines()
            last = [lines[0]] + [s.replace('CAT-3501', 'CAT-9901') for s in lines[1:]
                                if s.startswith('5\t1\t1\t1\t3\t')]
            (source / 'ocr/read-C.tsv').write_text('\n'.join(last) + '\n')
            dest = source / 'out'
            counts = review.page_counts(['C=1', 'A=12', 'B=12'])
            rows = review.run(source, dest, counts)
            self.assertEqual(len(rows), 25)
            self.assertEqual(len({r['sku'] for r in rows}), 25)
            self.assertEqual((rows[-1]['batch'], rows[-1]['row'], rows[-1]['sku']), ('C', 1, 'CAT-9901'))
            self.assertEqual(rows[18]['quantity'], 11)
            with (dest / 'catalog.csv').open(encoding='utf-8-sig', newline='') as f:
                table = list(csv.DictReader(f))
            labels = [json.loads(line) for line in (dest / 'labels.jsonl').read_text().splitlines()]
            self.assertEqual([r['sku'] for r in table], [r['sku'] for r in rows])
            self.assertEqual(labels, [dict(id=r['sku'], input=r['name'], label=r['category'])
                                      for r in rows])

    def test_missing_or_extra_page_stops_export(self):
        for counts in ({'A': 12}, {'A': 12, 'B': 12, 'C': 1}):
            with self.subTest(counts=counts), TemporaryDirectory() as tmp:
                dest = Path(tmp) / 'out'
                with self.assertRaisesRegex(ValueError, 'page'):
                    review.run(self.root, dest, counts)
                self.assertFalse(dest.exists())

    def test_wrong_per_page_count_with_right_total(self):
        with TemporaryDirectory() as tmp:
            dest = Path(tmp) / 'out'
            with self.assertRaisesRegex(ValueError, 'A: expected 11 rows, found 12'):
                review.run(self.root, dest, {'A': 11, 'B': 13})
            self.assertFalse(dest.exists())

    def test_strict_page_counts(self):
        for args in (['A=0'], ['A=-1'], ['A=1', 'A=1'], ['=12'], ['a=3'], ['A=2.5'],
                     ['A='], ['A'], ['A=1=1'], ['../A=12'], [], ['Z' * 13 + '=1']):
            with self.subTest(args=args), self.assertRaises(ValueError):
                review.page_counts(args)
        self.assertEqual(review.page_counts(['A1=2', 'B=1']), {'A1': 2, 'B': 1})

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
