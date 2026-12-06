import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yemekgym.app',
  appName: 'YemekGym',
  webDir: 'dist',
  // Sayfa yüklenirken görünen zemin: açılış animasyonuyla aynı koyu renk
  backgroundColor: '#0E1319',
  plugins: {
    SocialLogin: {
      // Yalnızca Google girişi kullanılıyor; diğer sağlayıcılar pakete eklenmez
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_yemekgym',
      iconColor: '#10B981',
    },
  },
};

export default config;
