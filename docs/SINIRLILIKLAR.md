# Bilinen sınırlılıklar

- **Docker kurulumu denenmedi.** Geliştirme makinesinde Docker yoktu. `Dockerfile`, `docker-compose.yml`, `Caddyfile` ve CI akışı yazıldı, ancak görüntü burada derlenip çalıştırılmadı. İlk kurulumda önce bir deneme sunucusunda açın.
- **Vercel'de yükleme sınırı 4 MB'tır.** Platform 4,5 MB'ı aşan istekleri kabul etmez. Daha büyük oyunlar indirme bağlantısıyla teslim edilir. Dosyalar veritabanında durduğu için Neon'un depolama kotasını kullanır.
- **Vercel'de zamanlı işler ziyaretle yürür.** Siteye kimse girmezse hatırlatma, planlı duyuru ve sonuç açıklaması bir sonraki ziyarete ya da günlük zamanlayıcıya kadar bekler.
- **Örnek veri eskir.** Tarihler kurulum gününe göre hesaplanır; örnek yarışma yaklaşık bir gün sonra biter. Gösterimden önce `npm run db:seed -- --sifirla` ile (canlıda `npm run demo:yayinla -- --uzerine-yaz`) yenileyin.
- **Gerçek SMTP ve ClamAV ile denenmedi.** E-posta akışı dosyaya yazılan iletilerle, hata ve yeniden deneme yolu testlerle sınandı.
- **Bazı kayıtlar düzenlenmez, silinip yeniden eklenir:** sponsor, bütçe kalemi, soru-cevap, ekipman, ikram, çalışma alanı ve ödül.
- **Hız sınırı ve önbellek.** Hız sınırı veritabanındadır, birden çok web süreciyle çalışır. Önbellek süreç içidir; birden çok web süreci çalıştırılırsa bir değişiklik diğer süreçte önbellek süresi kadar geç görünebilir.
- **Yüklemeler belleğe alınır.** 100 MB'lık bir oyun paketi işlenirken o kadar bellek kullanılır. Web süreci için en az 1 GB önerilir.
- **HTML5 oyunları kalıcı kayıt tutamaz.** Yalıtım gereği `localStorage` kapalıdır; ilerleme sayfa kapanınca silinir. Çok iş parçacıklı WebAssembly derlemeleri de (`SharedArrayBuffer`) çalışmaz; Unity ve Godot'ta tek iş parçacıklı dışa aktarma gerekir.
- **Kamerayla QR okutma** tarayıcının `BarcodeDetector` desteğine bağlıdır (Android Chrome). Diğer telefonlarda telefonun kendi kamera uygulaması kodu açar.
- **Video dönüştürme yoktur.** MP4 ve WebM olduğu gibi oynatılır.
- **Öğrencilik doğrulaması** üniversite e-postası ve organizatörün transkript denetimiyle yapılır; öğrenci işleri sistemine bağlantı yoktur.
- **Geliştirme bağımlılığı uyarısı.** `npm audit` üretim bağımlılıklarında 0 açık bildirir. `drizzle-kit` içindeki eski `esbuild` için 4 orta düzey uyarı vardır; bu araç yalnızca migrasyon üretirken kullanılır ve yayına girmez.
- **Arayüz dili** yalnızca Türkçedir.
