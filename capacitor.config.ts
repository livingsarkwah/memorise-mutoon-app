import type { CapacitorConfig } from '@capacitor/cli';

// appId is the permanent Play Store package name: change it to a domain
// you own BEFORE the first upload, it can never change afterwards.
const config: CapacitorConfig = {
  appId: 'app.memorise.mutoon',
  appName: 'Memorise',
  webDir: 'dist-android',
  android: {
    backgroundColor: '#12302E',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_memorise',
      iconColor: '#1F7A6D',
    },
  },
};

export default config;
