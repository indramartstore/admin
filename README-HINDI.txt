INDRA MART BULK UPLOAD ADD-ON

This adds a separate bulk-import page. It does not directly modify your GitHub repository.

INSTALL:
1. Open the GitHub repository: indramartstore/admin
2. Upload bulk-import.html to the repository root (same folder as index.html and config.js).
3. Commit the change.
4. First sign in to the Admin Panel in the same browser.
5. Open: https://indramartstore.github.io/admin/bulk-import.html
6. Choose your updated CSV and review the preview.
7. Tap Import Products once and wait for the result.

IMPORTANT:
- Keep the existing config.js in the same folder. Do not replace it.
- Do not upload any service_role/secret key. The page uses the existing publishable key.
- Empty CSV prices are stored as NULL; no prices are invented.
- Existing product rows matching the same English name + category are updated; other rows are inserted.
- This page imports product data only. Image URLs remain blank if blank in CSV.
