import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.knightlens.app',
  appName: 'KnightLens',
  webDir: 'dist',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#12100e',
      overlaysWebView: false,
    },
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#12100e',
  },
  android: {
    backgroundColor: '#12100e',
  },
};

export default config;
