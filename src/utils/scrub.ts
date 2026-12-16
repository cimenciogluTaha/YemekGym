// Hata raporundan kişisel olabilecek parçaları siler. Saf (bağımlılıksız) tutulur ki test edilebilsin.
// Sıra: e-posta → JSON kimlik alanları → kullanıcı yolları → kimlik/jeton (hem harf hem rakam, 20+)
// → uzun sayılar. Normal (yalnız harften oluşan) Türkçe kelimeler değişmez.
export const scrub = (s: string): string => s
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<e-posta>')
  .replace(/"(userId|uid|email|tenantId|providerId|token|idToken|refreshToken)"\s*:\s*("?)[^",}]*\2/gi, '"$1":"<gizli>"')
  .replace(/\/(users|publicProfiles|entitlements|pushTokens|rateLimits|redemptions)\/[A-Za-z0-9_-]+/g, '/$1/<id>')
  .replace(/\b(?=[A-Za-z0-9_-]*[A-Za-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}\b/g, '<kimlik>')
  .replace(/\d{6,}/g, '<sayı>');
