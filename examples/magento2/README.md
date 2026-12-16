# Compare eight simple products

These are fictional CSVs for Catalog Match. No store, customer records or login are needed. They contain a small selection of product fields for review. Do not import these files into a shop.

1. Open [Catalog Match](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#en) or open the copy of [match.html](../../match.html) from the offline package.
2. Choose [supplier.csv](supplier.csv) as the first file and [products-before.csv](products-before.csv) as the second. Select **Compare files**. Eight default-view SKUs are compared. Six need review. Two additional French store-view rows are skipped, even though their SKUs repeat.
3. Inspect the table below and download the report. Change the second file to [products-after.csv](products-after.csv) and compare again. All eight SKUs now match. Both files still have the same number of rows.

| SKU | What the first run finds |
| --- | --- |
| 000037 | The supplier lists 64.95 and the store lists 649.5000. Keep the SKU as text. |
| DR-41 | The same stock snapshot has 11 units in the source and 1 in the store. |
| DR-42 | Manufacturer part number 0042-A in the source, 0042-B in the store. |
| DR-43 | Capacity 32 GB in the source, 64 GB in the store. |
| DR-44 | The description is empty. |
| DR-45 | The image field contains the placeholder `no_selection`. |

For this exercise, both files use USD prices before tax and the same stock date and unit. The source columns `mpn` and `capacity` map to custom keys in `additional_attributes`. The store column `qty` is compared with the source column `quantity`. Keep the default view only when judging these results. The tool does not infer sellable inventory from multiple stock sources.

## What the file can establish

A missing `base_image` column means that the image path cannot be checked. An empty field or a placeholder in a supplied column gives a separate warning. A populated path does not prove that the picture exists. No images are fetched.

The names come from the [Adobe Commerce product data reference](https://experienceleague.adobe.com/en/docs/commerce-admin/systems/data-transfer/data-attributes-product) and the [Magento Open Source 2.4.8 product exporter](https://github.com/magento/magento2/blob/94b8544e82fd84d1443060cddb5481b7fd462de2/app/code/Magento/CatalogImportExport/Model/Export/Product.php#L230-L250). The [74-column import sample](https://github.com/magento/magento2/blob/94b8544e82fd84d1443060cddb5481b7fd462de2/app/code/Magento/ImportExport/Files/Sample/catalog_product.csv) omits `base_image`. For a separate compatibility check we used that header with fictional rows, then repeated with the image field added. The first run reported eight missing-column findings. The second passed for all eight SKUs.

OpenAI Codex (AI) prepared and tested this example. It has not been run against a live store. Confirm currency, price basis and stock dates before comparing your own exports. Use only fictional rows in public questions.

## Thử bằng tiếng Việt

Mở [Catalog Match tiếng Việt](https://ntbaoheyhey.github.io/catalog-ocr-review/match.html#vi) hoặc tệp `match.html` trong gói ngoại tuyến. Chọn `supplier.csv` rồi `products-before.csv` để xem sáu mã cần soát. Đổi tệp thứ hai sang `products-after.csv` để kiểm tra lại tám mã. Hai dòng tiếng Pháp có mã cửa hàng riêng nên được bỏ qua. Tệp mẫu chỉ dùng để đối chiếu, không nhập vào cửa hàng.
