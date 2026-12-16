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

## Review three pages of different lengths

[Open the 25-row example](https://ntbaoheyhey.github.io/catalog-ocr-review/results/review-25.html#en) · [Đối chiếu 25 dòng trên ba ảnh](https://ntbaoheyhey.github.io/catalog-ocr-review/results/review-25.html#vi)

Save the HTML file to use it offline. Choose a row or filter to the three corrections.
Download the reviewed CSV, JSONL labels and cell change log from the example.

OpenAI Codex created the fictional scans, ran Tesseract 5.5.4 in English with page
segmentation mode 6 and checked the mismatches against the scans. The three pages
contain 11, 9 and 5 rows. Two quantities printed as 11 were read as letters and a
product code gained a trailing comma. These cases needed a separate review before
export because the Python example below expects valid quantities and product codes.
After review, all 100 source fields, 25 totals and 25 labels matched this fixture.
Recognition depends on the layout and scan quality.

## Compare the reviewed CSV with a store export

[Try eight Magento 2 products](https://github.com/ntbaoheyhey/catalog-ocr-review/tree/main/examples/magento2) with fictional supplier and store CSVs. Find six discrepancies, then compare against the reviewed file. The example covers price, stock quantity, two custom attributes, description and image path. It skips two translated rows.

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

If either file includes a `currency` column, use a three-letter code per row.
Case and surrounding spaces are ignored. A blank or malformed code needs
review. A supplier's `unit_usd` column implies USD. If codes conflict, the
tool flags the codes and skips the numerical price difference. It still
checks quantity and product fields. Without a column, verify the currency
yourself. No currency conversion or validation against a registry is provided.

## Check USD line totals

[Open the 25-row test](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#totals-en). Two entries have deliberate
digit or decimal errors and one has a missing total. Download the example
and its report, then try the reviewed catalog to see the clean result.

Use a single UTF-8 CSV with `sku`, `name`, `quantity`, `unit_usd` and
`total_usd`. If a `currency` column exists, its value must be USD. Use
nonnegative decimal numbers with a decimal point. The factors take up to
12 whole-number digits and four fractional digits each. Products retain
up to eight fractional digits. A mismatch below one cent is flagged for a
rounding check. Nothing is rounded or corrected automatically.

Use gross line amounts before tax, fees and discounts. Each row is checked
separately, even when SKUs repeat. This checks the arithmetic only. If
quantity and total both contain consistent errors, compare against the
source document. The two-file comparison also runs this check when the
supplier includes `total_usd`. It then adds a `calculated_total_usd`
column to the report. For a calculation error, the store value stays
empty and the source line identifies the record to check.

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

Use one TSV per page, named `read-A.tsv`, `read-B.tsv` and so on. Each product must appear on one line with its code first, then its name, integer quantity and two-decimal USD unit price. Codes use two to eight uppercase letters, a hyphen and two to twelve digits. Set the expected row count per page to catch missing rows. Lines without a matching code are skipped, so always reconcile the result with the source. Tables with wrapped rows or reordered fields need adaptation.

For pages of different lengths, count the products on each source image first.
For example, a 25-row catalog might have 12 products on A, 12 on B and one on C.
With those three TSV files in `trial/ocr`, run the following command.

```sh
python3 review.py --source trial --out checked-25 --page-rows A=12 B=12 C=1
```

Each ID matches the part after `read-` in a filename such as `read-C.tsv`.
Use either `--page-rows` or `--rows-per-page`. The checker stops before writing
if an ID is missing, extra or repeated, or if a count differs on any page.
Use a fresh output directory so earlier exports cannot be mistaken for a new result.

Edit `classes.json` for other categories. A missing or ambiguous label stops the export. To review new inputs, start with only the header in `corrections.csv`. Compare suspicious cells with the authorized source. Each edit needs a reason. Only quantity edits are supported. The minimum word score is the lowest Tesseract word confidence on that line. High scores can still hide errors.

## Custom layouts

For a small custom job, an indicative **USD 10** pilot covers up to 25 clear rows in one layout, up to three categories, a CSV, JSONL labels and a change log. The software and example are free.

[Describe a layout with fictional data](https://github.com/ntbaoheyhey/catalog-ocr-review/issues/new?template=layout.yml). Include the desired columns and a simple acceptance test. This is a public inquiry. Do not post client files, contact information, payment details or restricted data. A paid job requires separate agreement on scope, permission for AI processing, delivery and payment before work begins.

## Tiếng Việt

[Mở ví dụ kiểm tra thành tiền USD](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#totals-vi). Dùng một tệp CSV có
các cột `sku`, `name`, `quantity`, `unit_usd` và `total_usd`. Nếu có cột
`currency`, ghi USD. Hai thừa số có tối đa 12 chữ số phần nguyên và bốn
chữ số thập phân. Tích được giữ chính xác tới tám chữ số thập phân. Chênh
lệch dưới một xu được đánh dấu để kiểm tra cách làm tròn. Dùng thành tiền
trước thuế, phí và chiết khấu. Các dòng trùng mã vẫn được kiểm tra riêng.
Kết quả khớp phép nhân vẫn cần đối chiếu với tài liệu gốc.

Khi so sánh hai tệp, cột `currency` dùng mã ba chữ cái, ví dụ USD hoặc VND.
Nếu hai bên khác tiền tệ, công cụ báo dòng cần kiểm tra và bỏ qua phép so
sánh giá. Tên, số lượng và thuộc tính sản phẩm vẫn được đối chiếu. Nếu
thiếu cột tiền tệ, hãy tự kiểm tra đơn vị. Công cụ không quy đổi tiền.

Nếu số dòng khác nhau giữa các trang, đếm sản phẩm trên từng ảnh gốc. Ví dụ, với 25 dòng trên ba trang, dùng `--page-rows A=12 B=12 C=1`. Mã `C` tương ứng với tệp `read-C.tsv`. Công cụ dừng trước khi xuất nếu thiếu trang, thừa trang, lặp mã trang hoặc sai số dòng trên bất kỳ trang nào. Dùng thư mục đích mới cho mỗi lần chạy.

[Thử tám sản phẩm với cột xuất của Magento 2](https://github.com/ntbaoheyhey/catalog-ocr-review/tree/main/examples/magento2). Dùng ba tệp CSV giả lập để tìm sáu lỗi rồi đối chiếu lại sau khi sửa.

[Mở bản đối soát](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#ocr-vi) để thử so sánh hai tệp CSV trên máy. Cả hai bảng đều dùng dữ liệu giả lập. Báo cáo chỉ dùng để rà soát. Công cụ không cập nhật dữ liệu cửa hàng.

Mẫu có hai ảnh giả lập, 24 sản phẩm và ba nhóm nhãn. Mở `index.html`, chọn Tiếng Việt rồi chọn từng mã để xem ảnh, số lượng ban đầu và kết quả đã đối chiếu. Mã CAT-3735 ở dòng 7 của ảnh B có số lượng đúng là 11.

Có thể [hỏi về việc xử lý theo mẫu riêng](https://github.com/ntbaoheyhey/catalog-ocr-review/issues/new?template=layout.yml). Giá thử dự kiến 10 USD cho tối đa 25 dòng rõ, một bố cục, tối đa ba nhóm nhãn, kèm CSV, JSONL và nhật ký sửa. Chỉ mô tả bằng ví dụ giả. Không đăng dữ liệu khách hàng, thông tin cá nhân hoặc thanh toán. Hai bên cần thống nhất phạm vi, quyền dùng AI, cách giao và nhận tiền trước khi làm việc có phí.
