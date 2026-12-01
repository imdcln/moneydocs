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
    // Use system WebView (not bundled) — smaller APK
    captureInput: true,
    // Back button behaviour: go back in history instead of closing the app
    // (handled in the app itself; Capacitor respects history.back())
  },

  // ─── iOS settings ────────────────────────────────────────────────────────
  ios: {
    contentInset: 'automatic',
    // Allow the WKWebView to handle Google OAuth
    allowsLinkPreview: false,
  },

  // ─── Plugin defaults ─────────────────────────────────────────────────────
  plugins: {
    // StatusBar: match your app's dark theme
    StatusBar: {
      style: 'dark',
      backgroundColor: '#0f172a',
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
