// iPhone'da sayfa çentiğin ve alt çizginin altına kadar uzanır (viewport-fit=cover); boşlukları stiller bırakır.
// Android'de bu boşluğu telefon uygulamasının kabı zaten bırakıyor, orada kapatılır.
if (/Android/i.test(navigator.userAgent)) {
  document.querySelector('meta[name="viewport"]').setAttribute('content', 'width=device-width, initial-scale=1.0');
}
