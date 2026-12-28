# Başarım testi

Tarih: 2026-12-28 17:43 UTC. Makine: 12th Gen Intel(R) Core(TM) i7-12700H, 20 iş parçacığı, 16 GB. Sunucu, veritabanı ve yük üreteci aynı makinede.

Her senaryo: 25 eş zamanlı kullanıcı, bekleme olmadan 6 saniye. Kabul sınırı: hata yok, p95 en çok 800 ms, liste sorgusu en çok 500 ms.

| Senaryo | İstek | İstek/sn | p50 ms | p95 ms | p99 ms | Hata | Ort. KB |
|---|--:|--:|--:|--:|--:|--:|--:|
| Ana sayfa | 837 | 140 | 172 | 217 | 468 | 0 | 79 |
| Etkinlik ve arşiv sayfaları | 924 | 154 | 159 | 201 | 415 | 0 | 40 |
| Katılımcı paneli | 601 | 100 | 246 | 353 | 459 | 0 | 29 |
| Başvuru listesi (organizatör) | 440 | 73 | 348 | 422 | 488 | 0 | 85 |
| Yönetim özeti | 825 | 138 | 181 | 204 | 281 | 0 | 35 |

## 5.000 başvuruyla başvuru listesi (uygulamanın kendi sorgusu, ortanca)

| Sorgu | ms |
|---|--:|
| Puana göre sıralama, ilk sayfa | 37 |
| Puana göre sıralama, 150. sayfa | 42 |
| Öğrenci numarasıyla arama | 34 |
| Sınıf ve kategori süzgeci | 35 |

Sonuç: **geçti**

Yinelemek için: `npm run build`, `npm start`, ayrı terminalde `npm run test:perf`.
