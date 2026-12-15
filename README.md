# Catalog OCR review

[Explore the sample](https://ntbaoheyhey.github.io/catalog-ocr-review/) · [Xem bằng tiếng Việt](https://ntbaoheyhey.github.io/catalog-ocr-review/#vi) · [Reviewed CSV](results/catalog.csv) · [JSONL labels](results/labels.jsonl) · [Changes](corrections.csv)

A small Python tool turns Tesseract output into a product table with category labels and a record of corrections. Open `index.html` offline to compare each row of the included example with its source. The viewer contains only the two synthetic catalogs and their results.

The most useful example is **[image B](inputs/catalog-B.png), row 7**. Tesseract read one unit of CAT-3735 where the image shows eleven. At USD 15.50 per marker, that changes the row total by USD 155.00. The initial value stays in [the original export](results/ocr-before-review.csv). A correction must match the page, row, SKU and observed value before it can be applied.

| Output | Check on the sample |
| --- | --- |
| 24 products | 12 records on each page, all SKUs unique |
| Three classes | Eight rows each in Stationery, Electronics and Home |
| One correction | Quantity 1 → 11, line total 15.50 → 170.50 |
| 24 labeled records | Each JSONL line gives the SKU, product name and class |

OpenAI Codex generated the fictional data, ran Tesseract, checked the uncertain quantity against the image and compared the final rows with the synthetic reference. The label rules use keywords. This is a reproducible demonstration. Accuracy on other layouts and scans can vary.

## Compare the reviewed CSV with a store export

Open [Catalog Match](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#ocr-en)
or save [match.html](match.html) and open it offline. The OCR example compares
the 24 corrected rows with a simulated store that kept the old quantities.
The electronics example checks prices, manufacturer part numbers and capacities.
Both use fictional data.

Choose two comma-separated UTF-8 files (up to 5,000 records and 2 MiB each).
Keep SKUs as text. Use matching currencies, price bases, stock dates and units.
Select **Compare files** and review the result before downloading the full report.
No data is uploaded and no changes are sent to a store.

| File | Fields |
| --- | --- |
| Supplier | Required `sku`, `name`, and `price` or `unit_usd`. Optional `mpn`, `capacity`, `quantity` and `ref`. |
| Store | Required `sku`, `name`, `price`. The report flags missing descriptions or main image paths. Use `description` and `base_image`. If `quantity` and `qty` exist in the respective files, the tool compares them. |

The store example follows the [Adobe Commerce export field reference](https://experienceleague.adobe.com/en/docs/commerce-admin/systems/data-transfer/data-attributes-product).
Only the default store view is compared. Limit input to simple products.
When included, `store_view_code` must be empty and `product_type` must be
`simple` for a row to be compared. The example uses custom `mpn` and
`capacity` columns or comma-separated `key=value` pairs in `additional_attributes`.
Use dedicated columns for values with embedded commas. When exporting a report,
cells that could act as formulas receive a leading apostrophe.
The report is for human review only. It does not verify image contents,
manufacturer claims or import compatibility. Test it with Node 22 or newer
using `node --test test-match.cjs`.

## Run locally

Python 3.9 or newer is enough to use the supplied TSV files. From the project directory run the tests, then write fresh outputs to a separate folder.

```sh
python3 -m unittest -v
python3 review.py --out checked
```

To repeat the recognition step with Tesseract 5.5.4 and English language data, use a temporary directory. OCR builds and language data can change the result. Inspect any differences before using the correction file.

```sh
mkdir -p trial/ocr
cp classes.json corrections.csv trial/
tesseract inputs/catalog-A.png stdout -l eng --psm 6 tsv > trial/ocr/read-A.tsv
tesseract inputs/catalog-B.png stdout -l eng --psm 6 tsv > trial/ocr/read-B.tsv
python3 review.py --source trial --out trial/export --rows-per-page 12
```

### Layout and limits

Use one TSV per page, named `read-A.tsv`, `read-B.tsv` and so on. Each product must appear on one line with its code first, then its name, integer quantity and two-decimal USD unit price. Codes use two to eight uppercase letters, a hyphen and two to twelve digits. Set the expected row count per page to catch missing rows. Lines without a matching code are skipped, so always reconcile the result with the source. Tables with wrapped rows, varying page lengths or reordered fields need adaptation.

Edit `classes.json` for other categories. A missing or ambiguous label stops the export. To review new inputs, start with only the header in `corrections.csv`. Compare suspicious cells with the authorized source. Each edit needs a reason. Only quantity edits are supported. The minimum word score is the lowest Tesseract word confidence on that line. High scores can still hide errors.

## Custom layouts

For a small custom job, an indicative **USD 10** pilot covers up to 25 clear rows in one layout, up to three categories, a CSV, JSONL labels and a change log. The software and example are free.

[Describe a layout with fictional data](https://github.com/ntbaoheyhey/catalog-ocr-review/issues/new?template=layout.yml). Include the desired columns and a simple acceptance test. This is a public inquiry. Do not post client files, contact information, payment details or restricted data. A paid job requires separate agreement on scope, permission for AI processing, delivery and payment before work begins.

## Tiếng Việt

[Mở bản đối soát](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#ocr-vi) để thử so sánh hai tệp CSV trên máy. Cả hai bảng đều dùng dữ liệu giả lập. Báo cáo chỉ dùng để rà soát. Công cụ không cập nhật dữ liệu cửa hàng.

Mẫu có hai ảnh giả lập, 24 sản phẩm và ba nhóm nhãn. Mở `index.html`, chọn Tiếng Việt rồi chọn từng mã để xem ảnh, số lượng ban đầu và kết quả đã đối chiếu. Mã CAT-3735 ở dòng 7 của ảnh B có số lượng đúng là 11.

Có thể [hỏi về việc xử lý theo mẫu riêng](https://github.com/ntbaoheyhey/catalog-ocr-review/issues/new?template=layout.yml). Giá thử dự kiến 10 USD cho tối đa 25 dòng rõ, một bố cục, tối đa ba nhóm nhãn, kèm CSV, JSONL và nhật ký sửa. Chỉ mô tả bằng ví dụ giả. Không đăng dữ liệu khách hàng, thông tin cá nhân hoặc thanh toán. Hai bên cần thống nhất phạm vi, quyền dùng AI, cách giao và nhận tiền trước khi làm việc có phí.
