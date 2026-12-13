ETHIOPIAN CALENDAR – Web app (PWA)
==================================

Files
  index.html      the page (links manifest.json and the icons)
  style.css       design
  script.js       app code (registers sw.js automatically)
  manifest.json   app name, colors, icons, home-screen shortcuts
  sw.js           service worker: offline support + caching
  icons/          app icons (192, 512, maskable, apple-touch, favicon, shortcuts)
  images/         optional holiday photos (see images/README.txt)

IMPORTANT
  The service worker only works on an https:// website (or http://localhost).
  In a file preview app or inside the Android assets it stays off,
  and the app still works normally there.

Put it online for free (any one):
  - GitHub Pages:  upload all files to a repo > Settings > Pages
  - Netlify Drop:  drag the folder onto app.netlify.com/drop
  - Your domain:   upload all files to ethiopiancalendar.app

Then open it in Chrome on Android > menu (⋮) > "Install app" / "Add to Home screen".
It opens full-screen with its own icon and works without internet
(weather shows the last saved forecast).

Updating
  When you change any file, also change CACHE_VERSION at the top of sw.js
  (for example 'v15.2.4-2'). Phones then download the new files and show
  "App updated to the newest version".

Version 16.1.0 changes
- Removed News and Football tabs
- Holiday photos + richer descriptions
- Agenda: time, reminder offsets (5m–1d), daily/weekly/monthly repeat
- Notifications rescheduled for advance + repeats (Android AlarmManager)
- Muslim events list: start date removed

Version 16.2.0
- Holiday photos for all major days (peoples, martyrs, adwa, fitr, goodfriday, patriots, adha, mawlid)
- Vivid holiday color themes
- Fasting screen: Orthodox and Muslim sections
- Removed Backup, Support Pro, Choose Calendars from settings UI
