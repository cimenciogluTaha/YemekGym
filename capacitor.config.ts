import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yemekgym.app',
  appName: 'YemekGym',
  webDir: 'dist',
  plugins: {
    SocialLogin: {
      // Yalnızca Google girişi kullanılıyor; diğer sağlayıcılar pakete eklenmez
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
    LocalNotifications: {
      iconColor: '#10B981',
    },
  },
};

export default config;
