<p align="center">
  <img src="assets/icon/launcher-icon-1024.png" width="88" height="88" alt="İzlek uygulama ikonu">
</p>

<h1 align="center">İzlek</h1>

<p align="center">
  <strong>Kişisel projelerin için çevrimdışı görev takibi</strong>
</p>

## Neden İzlek?

Kişisel bir projede planlar, görevler ve biten işlerin ekran görüntüleri zamanla farklı yerlere dağılıyor. İzlek’i bugün neye odaklanacağımı, bir projede ne kadar ilerlediğimi ve bitirdiğim işlere nereden döneceğimi aynı uygulamada görebilmek için yaptım.

Hedef, günlük planlamayı kısa tutarken projenin geçmişini de saklayabilmekti. Bu yüzden İzlek Android’de çevrimdışı çalışıyor. Projeler, görevler ve eklediğin dosyalar cihazında tutuluyor.

## Ekran görüntüleri

Redmi Note 8’de örnek projelerle alınan uygulama görüntüleri.

<p align="center">
  <img src="docs/images/izlek-pano.webp" width="350" alt="İzlek görev panosu. Yapılacak, yapılıyor ve biten görevler.">
  <img src="docs/images/izlek-harita.webp" width="350" alt="İzlek çalışma haritası. Günlere göre tamamlanan görevler ve aktif çalışma serileri.">
</p>
<p align="center">
  <img src="docs/images/izlek-istatistik.webp" width="350" alt="İzlek istatistik ekranı. Oluşturulan ve tamamlanan görevlerin dönemsel grafiği.">
  <img src="docs/images/izlek-arsiv.webp" width="350" alt="İzlek proje arşivi. Tamamlanan bir proje ve saklanan ekran görüntüleri.">
</p>

## Neyi kolaylaştırıyor?

- **Günü planla.** Bugün ve yaklaşan görevlerini bir arada gör. Projelerde pano ile liste arasında geçiş yap, görevlerini etiketle ve kontrol listeleri ekle.
- **Projelerini düzenle.** Yıldızladığın projelere hızlı ulaş. Kullanılan teknolojileri yerleşik katalogdan seç ve proje kartında logolarıyla gör.
- **İlerlemeni takip et.** Takvimde önceki günlere dön, çalışma haritasında aktif günlerini gör ve görev sayılarını gün, hafta, ay ve yıl bazında karşılaştır. Haftalık bakışta devreden işleri yeniden planla.
- **Biten işleri sakla.** Bir projeyi tamamladığında görevleri, istatistikleri ve ekran görüntüleriyle arşivle. İstediğin zaman ayrıntılarına dön.
- **Verilerini taşı.** Projelerini, görevlerini ve dosyalarını tek bir yerel ZIP yedeğine al. Geri yüklemeden önce dosyanın içeriğini önizle.

## Android’de çalıştırma

Hazır APK yayımlandığında deponun sürümler bölümünde yer alır. [GitHub Releases](https://github.com/BerkCanpolat/izlek/releases)

Kaynak koddan çalıştırmak için Node.js, JDK ve Android SDK gerekir. Android Studio’dan bir emülatör açabilir veya geliştirici seçenekleri etkin bir Android cihaz bağlayabilirsin.

```bash
npm ci
npm run android
```

İzlek, React Native ve Expo ile geliştirildi. Ekran geçişlerini Expo Router, yerel kayıtları SQLite, pano hareketlerini Reanimated ve Gesture Handler yönetiyor.

Geri bildirim ve katkı fikirleri için GitHub’da bir konu açabilirsin. [GitHub Issues](https://github.com/BerkCanpolat/izlek/issues)
