# Publishing Ethiopian Calendar on Google Play (v16)

## 1. Before you build
1. Android Studio › open the `android-project` folder › let Gradle sync (it downloads the Play Billing library).
2. App icon: right-click `res` › New › Image Asset › Launcher Icons (Adaptive) › choose your logo (use a 512×512 PNG).
3. Package name `com.nati.cal` must stay the same forever (also `CONFIG.playStoreId` in `script.js`).

## 2. Sign the app (one time)
1. Build › Generate Signed App Bundle › Create new keystore. Save the `.jks` file in a safe place **and make a backup copy**.
   If you lose it you can never update the app (or enrol in Play App Signing and keep the upload key safe).
2. Copy `keystore.properties.example` to `keystore.properties`, fill in the path and passwords.
3. Terminal in `android-project`:  `gradlew bundleRelease`
   The file is `app/build/outputs/bundle/release/app-release.aab` – this is what you upload.

## 3. Play Console checklist
- **Privacy policy URL**: upload `privacy.html` to any website (GitHub Pages is free) and paste the link.
  The same text is also inside the app (About › Privacy Policy).
- **Data safety form**: *No data collected, no data shared.* Calendar and notifications are used on the device only.
- **Permissions declaration**: READ/WRITE_CALENDAR (calendar sync) and POST_NOTIFICATIONS (reminders).
  Explain: "The user chooses to show or sync events with the phone calendar and to get holiday/event reminders."
- **In-app product** (for the Pro/support button): Monetize › In-app products › create id **`pro_support`**, type one-time, set a price, Activate.
  Test with a licensed tester account (Setup › License testing) before release.
- Content rating questionnaire, target audience (everyone), store listing text (Amharic + English), screenshots (phone, at least 2).
- Upload the `.aab` to **Internal testing** first, install from the Play link on a real phone, test, then promote to Production.

## 4. Crash reports (recommended)
Play Console › Android vitals already shows crashes with no code. For more detail add Firebase Crashlytics:
1. Create a project at console.firebase.google.com, add the Android app `com.nati.cal`, download `google-services.json` into `app/`.
2. Add the Google services + Crashlytics Gradle plugins and the `firebase-crashlytics` dependency (follow the Firebase "Add to your app" page).
3. Mention crash reports in the privacy policy.

## 5. Data server (football + news) – optional but recommended
Sofascore is not an official API, so it can change. A tiny server of your own means you fix one file instead of updating the app.
1. cloudflare.com › free account › Workers & Pages › Create Worker › paste `server/worker.js` › Deploy.
   (or `npm i -g wrangler && cd server && wrangler deploy`)
2. Copy the address, e.g. `https://ethiopian-calendar-data.yourname.workers.dev`.
3. In the app: Settings › More › Data server › paste it › Save.
For a paid, official source use API-Football (api-football.com): add its key **inside the worker** (never in the app) and change `SOFA` / the path mapping.

## 6. Things to know
- Reminders use inexact alarms: a notification can arrive a few minutes late on phones with strong battery saving.
- The app sends 180 days of widget data each time it is opened; widgets also refresh at midnight by themselves.
- Hijri dates follow Umm al-Qura; use Settings › Hijri date correction (−2…+2) after the moon is sighted.
- Afaan Oromo and Tigrinya cover the main screens; please ask a native speaker to review the wording before release.
