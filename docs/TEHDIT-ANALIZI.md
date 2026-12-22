# Tehdit analizi

Korunan varlıklar: transkript ve başvuru verisi, hesaplar, jüri puanları, hakedişler, açıklanmamış yarışma teması, belge doğruluğu. Yöntem: STRIDE.

| Tehdit | Örnek | Önlem | Sınandığı yer |
|---|---|---|---|
| Kimlik taklidi | Parola deneme | Argon2id, hesap ve IP bazlı hız sınırı, var olmayan hesapta da aynı süre | E2E hesap |
| | Bağlantının ele geçmesi | Tek kullanımlık ve süreli; yalnızca özeti saklanır; adresin `#` bölümünde taşınır, sunucu günlüğüne düşmez; düğme gerektirir | 05, E2E hesap |
| | Oturum çalma | `HttpOnly`, `SameSite=Lax`, HTTPS'te `Secure` ve `__Host-`; belirteç özeti saklanır; parola değişince diğer oturumlar kapanır | E2E hesap |
| Veri değiştirme | CSRF | `Origin` denetimi ve `SameSite` | E2E güvenlik |
| | SQL enjeksiyonu | Yalnızca parametreli sorgu | E2E güvenlik |
| | Başka jürinin puanı, arşiv kaydı | Kayda bağlı yetki, veritabanı kilidi | 07, 14, 20 |
| İnkâr | "Ben değiştirmedim" | Olay kaydı; puan, takım, yoklama ve hakediş geçmişi | 09, 16–18 |
| Bilgi sızması | Kimlik değiştirerek transkripte erişim | Dosya herkese açık klasörde değildir; her istekte yetki | 06, E2E güvenlik |
| | Temanın erken sızması | Ayrı tablo, tek okuma işlevi | 11 |
| | Hata iletisinden ayrıntı | Kullanıcıya yalnızca destek kodu; günlükte sorgu parametresi yok | E2E güvenlik |
| | Fotoğraftaki konum | Görsel yeniden kodlanır, EXIF silinir | 19 |
| Hizmet engelleme | Büyük dosya, ZIP bombası | Akışta boyut sınırı, giriş sayısı ve toplam açılmış boyut sınırı, kişi başı kota | 19 |
| | İstek yağmuru | İşlem bazlı hız sınırı, sayfalama, sorgu süre sınırı | entegrasyon |
| Yetki yükseltme | Zararlı HTML5 oyunu | Opak köken, dar CSP, imzalı süreli bilet, ayrı alan adı | 23 |
| | Saklı XSS | React kaçışı, tek kullanımlık nonce'lu CSP, düz metin alanlar | E2E başvuru |
| | Zararlı dosya | İçerik imzası denetimi, ek olarak sunma, isteğe bağlı ClamAV | 19 |
| | Hücrede formül | `=`, `+`, `-`, `@` ile başlayan hücreler etkisizleştirilir | birim, dışa aktarma |
| | Açık yönlendirme | Yalnızca site içi yol | E2E güvenlik |
| | Sunucu taraflı istek (SSRF) | Sunucu yalnızca sabit GitHub adresine gider, kullanıcı adı biçimi denetlenir | 21 |

## Kişisel veri

- Aydınlatma metni `/kvkk` sayfasındadır; onay zamanı kaydedilir.
- Transkript yalnızca başvuruyu değerlendirenlere açıktır ve etkinlikten sonra ayarlanan sürede (varsayılan 180 gün) kendiliğinden silinir.
- Kişi hesabını sildiğinde kimlik bilgileri anonimleştirilir; sonuç ve bütçe toplamları bozulmaz.
- Arşiv sayfası başvuru bilgisi, iletişim bilgisi ya da ücret göstermez.
- Yedekler yalnızca şifreli alınır.

## Kalan riskler

- Organizatör yetkili olduğu verileri dışa aktarabilir. Dışa aktarma olay kaydına düşer, sonrası kurum sorumluluğundadır.
- QR kodu görüntülü aramayla sınıf dışına iletilebilir. Kısa yenileme süresi bunu zorlaştırır, engellemez.
- ClamAV tanımlanmazsa dosyalar yalnızca tür ve bilinen işaretlerle denetlenir.
