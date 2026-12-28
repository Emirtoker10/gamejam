# Yapılanlar

Durum tarihi: 28 Aralık 2026

## Proje nedir?

Balıkesir Üniversitesi'nin oyun geliştirme kampı ve Game Jam etkinliklerini başvurudan arşive kadar yöneten bir web sitesi. İleri İnternet Programlama dersinin dönem projesidir.

- **Sitenin adı:** Kırk Sekiz. Yarışmanın 48 saatinden gelir. Katılımcıların yazdığı kavram, renk ve cümlelerden her takıma bir piksel oyun karakteri üretilir.
- **Ek oyun:** Alt Üst, 14 bölümlük bir dokuma bulmacası. Ödevde istenmiyordu, eklendi. Sitenin içinde oynanır.

## Sitede neler var?

| Alan | Yapılanlar |
|---|---|
| Kullanıcılar | Sekiz rol, aynı kişide birden fazla rol, profil, parola sıfırlama, hesap kapatma |
| Etkinlikler | Taslak, yayın ve arşiv; önceki yıldan kopyalama; etkinliğe özel renk, yazı tipi ve görseller |
| Başvuru | Ayarlanabilir form, transkript yükleme, puanlama, asil ve yedek listesi, davet ve onay |
| Eğitim kampı | Program, ders materyalleri, soru-cevap, değerlendirme |
| Yoklama | Elle ve süreli QR kodla, devam oranı, devamsızlık uyarıları |
| Ücretler | Kişiye ve eğitime göre tarife, süre onayı, hakediş, ödeme takibi |
| Takımlar | Yaratıcı girdiler, dengeli rastgele takım kurma, takım alanı, görevler |
| Yarışma | Gizli tema, geri sayım, süre uzatma, geliştirme günlüğü, destek talepleri |
| Oyun teslimi | Sürümlü teslim, oyun sayfası, HTML5 oyunları ayrı ve güvenli ortamda oynatma |
| Jüri | Ağırlıklı ölçütler, eşitlik kuralları, ödüller, halk oylaması |
| İletişim | Duyurular, bildirimler, e-posta şablonları, hatırlatmalar |
| Medya | Fotoğraf ve video, albüm, yorum, beğeni, etiketleme, denetim, canlı duvar |
| Belgeler | PDF sertifika, QR ile doğrulama, iptal |
| Organizasyon | Sponsor, bütçe, ekipman, çalışma alanı, yemek, görev dağılımı |
| Raporlar | Filtreli grafikler, yıl karşılaştırması, Excel, CSV ve PDF |
| Arşiv | Her etkinliğin kendi temasıyla kalıcı, salt okunur sayfası |

Örnek veride dört etkinlik var: biri başvuruya açık, birinin yarışması sürüyor, ikisi arşivde. Tarihler verinin kurulduğu güne göre hesaplanır; yarışma yaklaşık bir gün, başvuru birkaç gün açık kalır. Gösterimden hemen önce veriyi yeniden kurun.

## Kullanılan teknolojiler

Next.js, React, TypeScript, PostgreSQL ve Drizzle ORM. Gerekçeleri [mimari belgesinde](docs/MIMARI.md).

## Testler

| Test | Sonuç |
|---|---|
| İş kuralları ve veritabanı | 198 geçti |
| Gerçek tarayıcı | 27 geçti |
| Kritik kabul senaryoları | 24 senaryonun hepsi testlerle karşılanıyor |
| Başarım | 25 eş zamanlı kullanıcıda geçti |

Tarayıcı testlerinden biri bir etkinliği açılıştan arşive kadar ekranlardaki düğmelerle yürütür. Ayrıntılar [test raporunda](docs/TEST-RAPORU.md).

## Nasıl çalıştırılır?

```powershell
npm run dev
```

Site http://localhost:3000 adresinde açılır. Demo hesaplar ve parola `.data/demo-hesaplar.txt` dosyasındadır; bu dosya GitHub'a gönderilmez. İlk kurulum için [kurulum belgesine](docs/KURULUM.md) bakın.

## Eksikler

- [x] Tasarım yenilendi: "Körfezde kamp" görünümü ve Kırk Sekiz adı.
- [ ] Site internette değil. Kod Vercel ve Neon için hazır, hesap bağlanıp yayınlanacak.
- [ ] Gerçek e-posta gönderimi denenmedi. Kodu hazır, e-posta hesabı bağlı değil; iletiler dosyaya yazılıyor.
- [ ] QR yoklama gerçek telefonla denenmedi.
- [ ] Docker ile kurulum hiç çalıştırılmadı.
- [ ] Sözlü savunmaya hazırlanılacak: mimari, veri modeli, güvenlik ve canlı kod değişikliği (10 puan).

Küçük kısıtlar [bilinen sınırlılıklar](docs/SINIRLILIKLAR.md) belgesinde.

## Diğer belgeler

- [README](README.md)
- [Gereksinim karşılıkları](docs/GEREKSINIMLER.md)
- [Veritabanı şeması](docs/ER-DIYAGRAMI.md)
- [Yetki matrisi](docs/YETKI-MATRISI.md)
- [API](docs/API.md)
- [Tehdit analizi](docs/TEHDIT-ANALIZI.md)
- [Sürüm notları](CHANGELOG.md)
