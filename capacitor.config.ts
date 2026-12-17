import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Unique app identifier — matches what Android/iOS use as the package name
  appId: 'com.moneydocs.app',
  appName: 'Money Docs',

  // webDir is required by Capacitor CLI but we're using server.url (hosted mode),
  // so this folder just needs to exist with a minimal index.html redirect.
  webDir: 'capacitor-www',

  // ─── Hosted mode ─────────────────────────────────────────────────────────
  // Instead of bundling a static export, the native WebView loads your live
  // Vercel deployment. Auth, MongoDB, sessions — everything works as-is.
  server: {
    url: 'https://moneydocs.vercel.app',
    // Allow the Google OAuth popup / redirect domains
    allowNavigation: [
      'accounts.google.com',
      '*.google.com',
      'moneydocs.vercel.app',
    ],
    // Keep the status bar visible and use the system browser for external links
    androidScheme: 'https',
    cleartext: false,
  },

  // ─── Android settings ────────────────────────────────────────────────────
  android: {
    // Allow mixed content (not needed in production but useful for dev)
    allowMixedContent: false,
    // Must be false so Android WebView uses its native InputConnection.
    // captureInput: true replaces it with a dummy BaseInputConnection, which
    // breaks IME keyboards (e.g. Mandarin/Pinyin) and copy/paste in inputs.
    captureInput: false,
    // Back button behaviour: go back in history instead of closing the app
    // (handled in the app itself; Capacitor respects history.back())
  },

  // ─── iOS settings ────────────────────────────────────────────────────────
  ios: {
    contentInset: 'never',
    // Allow the WKWebView to handle Google OAuth
    allowsLinkPreview: false,
  },

  // ─── Plugin defaults ─────────────────────────────────────────────────────
  plugins: {
    // SystemBars: disable Capacitor's automatic CSS-only inset handling so
    // MainActivity.java keeps top edge-to-edge behind the status bar while
    // padding the bottom above the phone's navigation bar / footer menu.
    SystemBars: {
      insetsHandling: 'disable',
      style: 'DARK',
    },
    // StatusBar: draw edge-to-edge behind the status bar on dark theme
    StatusBar: {
      overlaysWebView: true,
      style: 'dark',
      backgroundColor: '#0c0d10',
    },
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#0f172a',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
  },
};

export default config;
