-- Jalankan SELECT di salinan MySQL 8 sebelum perubahan data. Tidak mengubah produk.
SELECT p.id, p.slug, p.is_active, p.stock, p.price, p.type, p.preorder_duration,
  NULLIF(s.canonical_path, '') AS canonical_lama, s.index_policy,
  JSON_LENGTH(p.variants, '$.sizes') AS ukuran,
  JSON_LENGTH(p.variants, '$.addons') AS pelengkap,
  JSON_LENGTH(p.specifications, '$.careInstructions') AS perawatan,
  (SELECT COUNT(*) FROM ProductCostTemplates c WHERE c.product_id=p.id) AS biaya,
  (SELECT COUNT(*) FROM ProductOrderChannels o WHERE o.product_id=p.id) AS kanal
FROM Products p LEFT JOIN SeoEntries s ON s.scope='product' AND s.target_key=CAST(p.id AS CHAR)
WHERE p.stock < 0 OR p.price <= 0 OR (p.type='preorder' AND COALESCE(p.preorder_duration,0)<1)
   OR NULLIF(s.canonical_path,'') IS NOT NULL OR NULLIF(p.photo_url,'') IS NULL
   OR p.stock=20 OR p.description IN ('test','sadasd')
ORDER BY p.id;
-- Stok 20 dapat valid. Bandingkan dengan stok fisik, pesanan, riwayat dan cadangan.
SELECT title, COUNT(*) jumlah FROM SeoEntries WHERE scope='product' AND NULLIF(title,'') IS NOT NULL
GROUP BY title HAVING COUNT(*)>1;
