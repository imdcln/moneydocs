# APK files go here

Place your built APK file in this directory as `money-docs.apk`.

It will be served at `https://moneydocs.vercel.app/apk/money-docs.apk`
and linked from the download page at `https://moneydocs.vercel.app/download`.

## How to get the APK

1. Open Android Studio → `File → Open` → select the `android/` folder
2. `Build → Build Bundle(s) / APK(s) → Build APK(s)`
3. Find the output at: `android/app/build/outputs/apk/debug/app-debug.apk`
4. Rename it to `money-docs.apk` and copy it here
5. Redeploy to Vercel — the download button on the page will activate automatically
