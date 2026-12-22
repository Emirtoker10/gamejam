# Başarım testi

Tarih: 2026-12-22 17:36 UTC. Makine: 12th Gen Intel(R) Core(TM) i7-12700H, 20 iş parçacığı, 16 GB. Sunucu, veritabanı ve yük üreteci aynı makinede.

Her senaryo: 25 eş zamanlı kullanıcı, bekleme olmadan 6 saniye. Kabul sınırı: hata yok, p95 en çok 800 ms, liste sorgusu en çok 500 ms.

| Senaryo | İstek | İstek/sn | p50 ms | p95 ms | p99 ms | Hata | Ort. KB |
|---|--:|--:|--:|--:|--:|--:|--:|
| Ana sayfa | 972 | 162 | 145 | 186 | 392 | 0 | 62 |
| Etkinlik ve arşiv sayfaları | 855 | 143 | 170 | 227 | 497 | 0 | 47 |
| Katılımcı paneli | 629 | 105 | 245 | 305 | 419 | 0 | 30 |
| Başvuru listesi (organizatör) | 420 | 70 | 377 | 455 | 500 | 0 | 86 |
| Yönetim özeti | 800 | 133 | 187 | 222 | 253 | 0 | 36 |

## 5.000 başvuruyla başvuru listesi (uygulamanın kendi sorgusu, ortanca)

| Sorgu | ms |
|---|--:|
| Puana göre sıralama, ilk sayfa | 38 |
| Puana göre sıralama, 150. sayfa | 42 |
| Öğrenci numarasıyla arama | 35 |
| Sınıf ve kategori süzgeci | 34 |

Sonuç: **geçti**

Yinelemek için: `npm run build`, `npm start`, ayrı terminalde `npm run test:perf`.
