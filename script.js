/* ==========================================================
   Ethiopian Calendar – script.js
   Languages: English (en) / አማርኛ (am)
   ========================================================== */
(function () {
  'use strict';

  /* ---------- EDIT THESE: your real app links ---------- */
  const CONFIG = {
    playStoreId: 'com.nati.cal',   // your Google Play package name (…play.google.com/store/apps/details?id=THIS)
    telegram: 'https://t.me/ethiopiancalendar',
    email: 'ethiopiancalendar@gmail.com',
    emailSubject: 'Calendar Support',
    website: 'ethiopiancalendar.app',
    version: '16.4.0'
  };
  const PLAY_URL = 'https://play.google.com/store/apps/details?id=' + CONFIG.playStoreId;
  const MARKET_URL = 'market://details?id=' + CONFIG.playStoreId;

  /* ---------- platform detection & native bridge ----------
     If the app runs inside an Android WebView, MainActivity exposes
     window.Android (see android-bridge/MainActivity.java) so Share opens
     the real Android share sheet and Rate opens the Play Store app. */
  const UA = navigator.userAgent || '';
  const IS_ANDROID = /Android/i.test(UA);
  const IS_WEBVIEW = IS_ANDROID && (/; wv\)/.test(UA) || /Version\/[\d.]+ Chrome\//.test(UA));
  const BRIDGE = (typeof window !== 'undefined' && (window.Android || window.AndroidInterface || window.AndroidBridge)) || null;
  const hasBridge = (fn) => !!(BRIDGE && typeof BRIDGE[fn] === 'function');
  /* Inside a WebView WITHOUT our Android code (HTML preview apps, some app builders)
     special links like market://, intent:, whatsapp://, mailto: give
     "Webpage not available – ERR_UNKNOWN_URL_SCHEME". There we only use normal https:// links. */
  const SAFE_LINKS_ONLY = IS_WEBVIEW && !hasBridge('openUrl') && !hasBridge('openPlayStore');

  /* ---------- tiny helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = {
    get(k, f) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };

  /* ---------- settings & agenda storage ---------- */
  const DEFAULTS = {
    lang: 'en', theme: 'dark', accent: '#ff6b5e', numType: 'latin', fontSize: 'medium',
    primary: 'eth',            // 'eth' = Ethiopian / Gregorian, 'greg' = Gregorian / Ethiopian
    weekStart: 1,              // 0 Sun, 1 Mon, 6 Sat
    orthodox: true, islam: true, showHijri: false,
    holidayReminders: true, orthReminders: true,
    googleEvents: true, googleSync: false,
    weatherCity: 'addis',
    hijriAdj: 0,               // -2..+2 days: moon-sighting correction for Hijri dates
    gcals: [],                 // chosen Google/phone calendars ([] = all)
    proxyBase: '',             // optional own data server (see server/worker.js)
    pro: false
  };
  let S = Object.assign({}, DEFAULTS, LS.get('etcal.settings', {}));
  // Recover safely from older builds that may have stored a display label instead of a language code.
  S.lang = ['en', 'am', 'om', 'ti'].indexOf(S.lang) >= 0 ? S.lang : (S.lang === 'አማርኛ' ? 'am' : 'en');
  const isAm = () => S.lang === 'am' || S.lang === 'ti';      // Ge'ez-script languages (Ethiopian clock, Amharic data)
  S.numType = 'latin'; // Calendar and event dates always use Arabic numerals (1, 2, 3...).
  document.documentElement.lang = S.lang;
  let AG = Object.assign({ events: [], tasks: [], notes: [] }, LS.get('etcal.agenda', {}));
  const saveS = () => LS.set('etcal.settings', S);
  const saveAG = () => {
    LS.set('etcal.agenda', AG);
    setTimeout(() => { pushWidgetData(); scheduleReminders(); if (S.googleSync && calReady() && BRIDGE.hasCalendarPermission()) syncToPhoneCalendar(true); }, 50);
  };

  /* ==========================================================
     Names & translations
     ========================================================== */
  const ETH_MONTHS = {
    en: ['Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit', 'Miazia', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'],
    am: ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን']
  };
  const GREG_MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    am: ['ጃንዋሪ', 'ፌብሩዋሪ', 'ማርች', 'ኤፕሪል', 'ሜይ', 'ጁን', 'ጁላይ', 'ኦገስት', 'ሴፕቴምበር', 'ኦክቶበር', 'ኖቬምበር', 'ዲሴምበር']
  };
  // index 0 = Sunday
  const WD_LONG = {
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    am: ['እሑድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'አርብ', 'ቅዳሜ']
  };
  const WD_SHORT = {
    en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    am: ['እ', 'ሰ', 'ማ', 'ረ', 'ሐ', 'አ', 'ቅ']
  };
  /* ---- Afaan Oromo (om) and Tigrinya (ti): names of months and days ---- */
  ETH_MONTHS.om = ['Fuulbana', 'Onkoloolessa', 'Sadaasa', 'Muddee', 'Amajjii', 'Guraandhala', 'Bitootessa', 'Eebila', 'Caamsaa', 'Waxabajjii', 'Adooleessa', 'Hagayya', 'Qaammee'];
  ETH_MONTHS.ti = ['መስከረም', 'ጥቅምቲ', 'ሕዳር', 'ታሕሳስ', 'ጥሪ', 'ለካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰነ', 'ሓምለ', 'ነሓሰ', 'ጳጉሜን'];
  GREG_MONTHS.om = ['Amajjii', 'Guraandhala', 'Bitootessa', 'Eebila', 'Caamsaa', 'Waxabajjii', 'Adooleessa', 'Hagayya', 'Fuulbana', 'Onkoloolessa', 'Sadaasa', 'Muddee'];
  GREG_MONTHS.ti = GREG_MONTHS.am;
  WD_LONG.om = ['Dilbata', 'Wiixata', 'Qibxata', 'Roobii', 'Kamisa', 'Jimaata', 'Sanbata'];
  WD_LONG.ti = ['ሰንበት', 'ሰኑይ', 'ሰሉስ', 'ረቡዕ', 'ሓሙስ', 'ዓርቢ', 'ቀዳም'];
  WD_SHORT.om = ['D', 'W', 'Q', 'R', 'K', 'J', 'S'];
  WD_SHORT.ti = ['ሰን', 'ሰኑ', 'ሰሉ', 'ረቡ', 'ሓሙ', 'ዓር', 'ቀዳ'];

  const I18N = {
    en: {
      calendar: 'Calendar', converter: 'Converter', agenda: 'Agenda', holidays: 'Holidays', events: 'Events',
      weather: 'Weather', news: 'News', football: 'Football',
      convert: 'Convert', age: 'Age', dateMath: 'Date Math', selectDate: 'Select Date',
      ethiopian: 'Ethiopian', gregorian: 'Gregorian', result: 'RESULT',
      today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday', inDays: 'In {n} days', daysAgo: '{n} days ago',
      comingUp: 'Coming up', seeAll: 'See all', allDay: 'All Day',
      publicHoliday: 'Public holiday', annual: 'Annual Celebration', orthodoxDays: 'Orthodox Days', myEvent: 'My event',
      fastBegins: 'Fast begins', noEvents: 'No events on this day.',
      tasks: 'Tasks', notes: 'Notes',
      emptyEvents: "You have nothing on your agenda. To add an appointment select a date from the calendar and press the '+' icon.",
      emptyTasks: "You have no tasks. Press the '+' icon to add one.",
      emptyNotes: "You have no notes. Press the '+' icon to add one.",
      addEvent: 'Add Event', addTask: 'Add Task', addNote: 'Add Note',
      title: 'Title', date: 'Date', time: 'Time', note: 'Note', save: 'Save', cancel: 'Cancel', close: 'Close',
      settings: 'Settings', quickActions: 'Quick actions', addWidget: 'Add Widget', pickDate: 'Pick Date',
      calendarType: 'Calendar', ethGreg: 'Ethiopian / Gregorian', gregEth: 'Gregorian / Ethiopian',
      weekStarts: 'Week starts on', monday: 'Monday', sunday: 'Sunday', saturday: 'Saturday',
      showGoogle: 'Show Google Calendar Events', chooseCals: 'Choose Calendars', syncGoogle: 'Sync to Google Calendar',
      googleNote: 'Google Calendar needs the Android app. It is not available in the web version.',
      faith: 'Faith & Holidays', orthodox: 'Orthodox Christian', orthodoxSub: "Saints' days, church days and fasts",
      islam: 'Islam', islamSub: 'Ramadan and the Hijri date', showHijri: 'Show Hijri Calendar Date', fasting: 'Fasting',
      notifications: 'Notifications', holidayReminders: 'Holiday reminders', orthReminders: 'Orthodox yearly celebration reminders',
      appearance: 'Appearance', language: 'Language (ቋንቋ)', theme: 'Theme', numberType: 'Number Type', fontSize: 'Font Size',
      more: 'More', myShares: 'My shares', share: 'Share', rate: 'Rate', help: 'Help/Feedback', about: 'About',
      dark: 'Dark', light: 'Light', classic: 'Classic', accentColor: 'Accent color',
      small: 'Small', medium: 'Medium', large: 'Large',
      numLatin: 'English (1)', numGeez: 'Amharic (፩)',
      expected: 'Expected', years: 'years', months: 'months', days: 'days',
      birthDate: 'Date of birth', totalDays: 'Total days lived', nextBirthday: 'Next birthday', futureDate: 'This date is in the future.',
      add: 'Add', subtract: 'Subtract', startDate: 'Start date', resultDate: 'Result date', operation: 'Operation',
      hourly: 'Hourly', forecast7: '7-day forecast', now: 'Now', feelsLike: 'Feels like', high: 'High', low: 'Low',
      loading: 'Loading…', offline: 'Could not load data. Check your internet connection.', retry: 'Retry',
      newsNote: 'Live news needs a news service key. Open one of these sources:',
      footNote: 'Live scores need a sports data key. Open one of these sources:',
      open: 'Open', widgetHint: 'Use your browser menu → "Add to Home screen" to pin this app.',
      shareText: 'Ethiopian date', copied: 'Copied to clipboard', noShares: 'You have not shared anything yet.',
      rateMsg: 'Thank you for your support!', helpMsg: 'Send us feedback',
      aboutText: 'Ethiopian Calendar converts between the Ethiopian and Gregorian calendars and shows holidays, fasts and Orthodox celebrations. Islamic dates are calculated and may differ by a day.',
      whatsInside: "What's inside", enjoying: 'Enjoying the app?', connect: 'Connect', aboutTagline: 'Calendar, holidays, & reminders',
      ethCalTitle: 'Ethiopian calendar', ethCalSub: 'Ge\'ez months, dual Gregorian dates',
      holFastTitle: 'Holidays & fasting', holFastSub: 'Orthodox, Muslim & national days',
      convTitle: 'Date converter', convSub: 'Ethiopian ⇄ Gregorian, instantly',
      evRemTitle: 'Events & reminders', evRemSub: 'Sync with your Google Calendar',
      wxTitle: 'Local weather', wxSub: '7-day forecast on every day cell',
      rateApp: 'Rate the app', shareApp: 'Share the app', tellFriend: 'Tell a friend',
      telegram: 'Telegram', joinCommunity: 'Join our community', emailSupport: 'Email support', visitWebsite: 'Visit our website',
      fullTime: 'Full time', notStarted: 'Not started', gregDate: 'Gregorian date', kickoff: 'Kick-off', round: 'Round', stadium: 'Stadium', competition: 'Competition',
      evOrthodox: 'Orthodox', evMuslim: 'Muslim', evOrthSub: 'Saints and feasts remembered on each day of the month',
      evTodayHijri: 'Today (Hijri)', evHijriYear: 'Months of the Hijri year', evStarts: 'Starts', evEnds: 'Ends',
      evMoonNote: 'Hijri dates follow the Umm al-Qura calendar and may differ by a day depending on moon sighting.',
      evShowCal: 'Open', evEveryMonth: 'Day {n} of every Ethiopian month', evCommemorated: 'Commemorated', evYearly: 'Main yearly feast',
      evNextDates: 'Next dates', evDayN: 'Day {n}', evDaysLong: '{n} days', evImportant: 'Important days',
      w_day: 'Day', w_bigday: 'Big day', w_fast: 'Fasting', w_count: 'Countdown', w_holiday: 'Holiday', w_agenda: 'Agenda list', w_progress: 'Month & year',
      wOfDays: 'of {n} days', wDaysLeft: '{n} days left', wDaysToGo: 'days to go', wEventsN: '{n} events', wDaysLeftYear: '{n} days left in {y}',
      wNeedApk: 'Widgets work only in the installed Android app', wNeedApkSub: 'You are using a web preview (HTML viewer or browser). A web page is not allowed to put widgets on the home screen — only a real installed app can.',
      wHowTo: 'How to get the widgets', wStep1: 'Open the android-project folder in Android Studio.', wStep2: 'Press Run (or Build › Build APK) and install the app on your phone.',
      wStep3: 'Open the app once, then Settings › Add Widget › pick a widget › Add to home screen.', wStep4: 'Or long-press your home screen › Widgets › Ethiopian Calendar.', wInstallWeb: 'Install the web app instead',
      wAddTitle: 'Add a widget', wAddSub: 'Select a widget to add it to your home screen', wMore: 'You can add more from your home screen or in Settings',
      wAddBtn: 'Add to home screen', wPinAsk: 'Confirm to place the widget on your home screen', wNoPin: 'Your launcher can’t add widgets from apps. Long-press the home screen → Widgets → Ethiopian Calendar.',
      privacy: 'Privacy Policy', fixtures: 'Fixtures', standings: 'Standings', noTable: 'No table for this league yet', noMatches: 'No matches found', live: 'LIVE', postponed: 'Postponed', updated: 'App updated to the newest version', copy: 'Copy', moreApps: 'More', terms: 'Terms of Service', shareVia: 'Share via', copyLink: 'Copy link',
      appShareText: 'Check out the Ethiopian Calendar app: holidays, fasting days and a date converter.',
      version: 'Version', fastingIntro: 'Orthodox and Muslim fasting seasons for this Ethiopian year. Dates can shift slightly for movable feasts and moon sighting.',
      fastingTitle: 'Fasting seasons', fastDay: 'Day {a} of {b}', tapDetails: 'Tap for details', aboutThisFast: 'About this fast', daysTotal: '{n} days', activeNow: 'Active now',
      goToday: 'Go to today', hijri: 'Hijri', reminderBody: 'Today is a holiday',
      reminder: 'Reminder', repeat: 'Repeat', remAtTime: 'At time of event',
      remMin: '{n} minutes before', remHour: '{n} hour(s) before', remDay: '{n} day before',
      remIn: '{n} min before', repNone: 'Does not repeat', repDaily: 'Daily', repWeekly: 'Weekly', repMonthly: 'Monthly',
      rep_daily: 'Daily', rep_weekly: 'Weekly', rep_monthly: 'Monthly',

      selectMonth: 'Select month', selectMonthYear: 'Select Month and Year', ok: 'Ok', city: 'City', noFastSeason: 'No fast this year', done: 'Done', delete: 'Delete'
    },
    am: {
      calendar: 'ቀን መቁጠሪያ', converter: 'መቀየሪያ', agenda: 'አጀንዳ', holidays: 'በዓላት', events: 'ክስተቶች',
      weather: 'የአየር ሁኔታ', news: 'ዜና', football: 'እግር ኳስ',
      convert: 'ቀይር', age: 'ዕድሜ', dateMath: 'ቀን ስሌት', selectDate: 'ቀን ይምረጡ',
      ethiopian: 'ኢትዮጵያ', gregorian: 'ግሪጎሪያን', result: 'ውጤት',
      today: 'ዛሬ', tomorrow: 'ነገ', yesterday: 'ትናንት', inDays: 'ከ{n} ቀን በኋላ', daysAgo: 'ከ{n} ቀን በፊት',
      comingUp: 'የሚመጡ', seeAll: 'ሁሉንም እይ', allDay: 'ቀኑን ሙሉ',
      publicHoliday: 'ብሔራዊ በዓል', annual: 'ዓመታዊ በዓል', orthodoxDays: 'የኦርቶዶክስ ቀናት', myEvent: 'የእኔ ክስተት',
      fastBegins: 'ጾም ይጀምራል', noEvents: 'በዚህ ቀን ምንም ክስተት የለም።',
      tasks: 'ተግባራት', notes: 'ማስታወሻዎች',
      emptyEvents: "በአጀንዳዎ ላይ ምንም የለም። ቀጠሮ ለመጨመር ከቀን መቁጠሪያው ቀን ይምረጡና '+' ን ይጫኑ።",
      emptyTasks: "ምንም ተግባር የለዎትም። ለመጨመር '+' ን ይጫኑ።",
      emptyNotes: "ምንም ማስታወሻ የለዎትም። ለመጨመር '+' ን ይጫኑ።",
      addEvent: 'ክስተት ጨምር', addTask: 'ተግባር ጨምር', addNote: 'ማስታወሻ ጨምር',
      title: 'ርዕስ', date: 'ቀን', time: 'ሰዓት', note: 'ማስታወሻ', save: 'አስቀምጥ', cancel: 'ሰርዝ', close: 'ዝጋ',
      settings: 'ቅንብሮች', quickActions: 'ፈጣን እርምጃዎች', addWidget: 'ዊጅት ጨምር', pickDate: 'ቀን ምረጥ',
      calendarType: 'ቀን መቁጠሪያ', ethGreg: 'ኢትዮጵያ / ግሪጎሪያን', gregEth: 'ግሪጎሪያን / ኢትዮጵያ',
      weekStarts: 'ሳምንት የሚጀምረው', monday: 'ሰኞ', sunday: 'እሑድ', saturday: 'ቅዳሜ',
      showGoogle: 'የጎግል ካሌንደር ክስተቶችን አሳይ', chooseCals: 'ካሌንደሮችን ምረጥ', syncGoogle: 'ከጎግል ካሌንደር ጋር አስምር',
      googleNote: 'ጎግል ካሌንደር በአንድሮይድ መተግበሪያ ብቻ ይሰራል። በድር ስሪት አይገኝም።',
      faith: 'እምነት እና በዓላት', orthodox: 'ኦርቶዶክስ ክርስቲያን', orthodoxSub: 'የቅዱሳን በዓላት፣ የቤተ ክርስቲያን ቀናት እና ጾሞች',
      islam: 'እስልምና', islamSub: 'ረመዳን እና የሒጅራ ቀን', showHijri: 'የሒጅራ ቀን አሳይ', fasting: 'ጾም',
      notifications: 'ማሳወቂያዎች', holidayReminders: 'የበዓል ማስታወሻዎች', orthReminders: 'የኦርቶዶክስ ዓመታዊ በዓል ማስታወሻዎች',
      appearance: 'ገጽታ', language: 'ቋንቋ (Language)', theme: 'ገጽታ ቀለም', numberType: 'የቁጥር ዓይነት', fontSize: 'የፊደል መጠን',
      more: 'ተጨማሪ', myShares: 'ያጋራኋቸው', share: 'አጋራ', rate: 'ደረጃ ይስጡ', help: 'እገዛ / አስተያየት', about: 'ስለ መተግበሪያው',
      dark: 'ጨለማ', light: 'ብሩህ', classic: 'ክላሲክ', accentColor: 'ዋና ቀለም',
      small: 'ትንሽ', medium: 'መካከለኛ', large: 'ትልቅ',
      numLatin: 'እንግሊዝኛ (1)', numGeez: 'አማርኛ (፩)',
      expected: 'የሚጠበቅ', years: 'ዓመት', months: 'ወር', days: 'ቀን',
      birthDate: 'የትውልድ ቀን', totalDays: 'የኖሩባቸው ጠቅላላ ቀናት', nextBirthday: 'ቀጣይ የልደት ቀን', futureDate: 'ይህ ቀን ወደፊት ነው።',
      add: 'ደምር', subtract: 'ቀንስ', startDate: 'መነሻ ቀን', resultDate: 'የውጤት ቀን', operation: 'ሥራ',
      hourly: 'የሰዓት', forecast7: 'የ7 ቀን ትንበያ', now: 'አሁን', feelsLike: 'ሲሰማ', high: 'ከፍተኛ', low: 'ዝቅተኛ',
      loading: 'በመጫን ላይ…', offline: 'መረጃውን መጫን አልተቻለም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ።', retry: 'እንደገና ሞክር',
      newsNote: 'ቀጥታ ዜና የዜና አገልግሎት ቁልፍ ያስፈልገዋል። ከእነዚህ ምንጮች አንዱን ይክፈቱ፦',
      footNote: 'ቀጥታ ውጤቶች የስፖርት መረጃ ቁልፍ ያስፈልጋቸዋል። ከእነዚህ ምንጮች አንዱን ይክፈቱ፦',
      open: 'ክፈት', widgetHint: 'የአሳሽዎን ምናሌ ተጠቅመው «ወደ መነሻ ገጽ ጨምር» ን ይምረጡ።',
      shareText: 'የኢትዮጵያ ቀን', copied: 'ተቀድቷል', noShares: 'እስካሁን ምንም አላጋሩም።',
      rateMsg: 'ስለ ድጋፍዎ እናመሰግናለን!', helpMsg: 'አስተያየት ይላኩልን',
      aboutText: 'የኢትዮጵያ ቀን መቁጠሪያ በኢትዮጵያ እና በግሪጎሪያን ቀን መቁጠሪያዎች መካከል ይቀይራል፤ በዓላትን፣ ጾሞችን እና የኦርቶዶክስ በዓላትን ያሳያል። የእስልምና ቀናት በስሌት የተገኙ ስለሆኑ በአንድ ቀን ሊለያዩ ይችላሉ።',
      whatsInside: 'በውስጡ ያለው', enjoying: 'መተግበሪያውን ወደውታል?', connect: 'ያግኙን', aboutTagline: 'ቀን መቁጠሪያ፣ በዓላት እና ማስታወሻዎች',
      ethCalTitle: 'የኢትዮጵያ ቀን መቁጠሪያ', ethCalSub: 'የግዕዝ ወራት ከግሪጎሪያን ቀናት ጋር',
      holFastTitle: 'በዓላት እና ጾም', holFastSub: 'የኦርቶዶክስ፣ የሙስሊም እና ብሔራዊ ቀናት',
      convTitle: 'የቀን መቀየሪያ', convSub: 'ኢትዮጵያ ⇄ ግሪጎሪያን በቅጽበት',
      evRemTitle: 'ክስተቶች እና ማስታወሻዎች', evRemSub: 'ከGoogle ቀን መቁጠሪያዎ ጋር ያመሳስሉ',
      wxTitle: 'የአካባቢ የአየር ሁኔታ', wxSub: 'የ7 ቀን ትንበያ በእያንዳንዱ ቀን ላይ',
      rateApp: 'መተግበሪያውን ደረጃ ይስጡ', shareApp: 'መተግበሪያውን ያጋሩ', tellFriend: 'ለጓደኛ ይንገሩ',
      telegram: 'ቴሌግራም', joinCommunity: 'ማኅበረሰባችንን ይቀላቀሉ', emailSupport: 'በኢሜይል ድጋፍ', visitWebsite: 'ድረ ገጻችንን ይጎብኙ',
      fullTime: 'ተጠናቋል', notStarted: 'ገና አልተጀመረም', gregDate: 'በፈረንጅ አቆጣጠር', kickoff: 'የሚጀመርበት ሰዓት', round: 'ዙር', stadium: 'ስታዲየም', competition: 'ውድድር',
      evOrthodox: 'ኦርቶዶክስ', evMuslim: 'ሙስሊም', evOrthSub: 'በየወሩ በእያንዳንዱ ቀን የሚታሰቡ ቅዱሳንና በዓላት',
      evTodayHijri: 'ዛሬ (ሂጅራ)', evHijriYear: 'የሂጅራ ዓመት ወራት', evStarts: 'ይጀምራል', evEnds: 'ያበቃል',
      evMoonNote: 'የሂጅራ ቀናት በኡም አል-ቁራ አቆጣጠር ናቸው፤ እንደ ጨረቃ ዕይታ በአንድ ቀን ሊለያዩ ይችላሉ።',
      evShowCal: 'ክፈት', evEveryMonth: 'በየወሩ {n}', evCommemorated: 'የሚታሰቡ', evYearly: 'ዓመታዊ በዓል',
      evNextDates: 'ቀጣይ ቀናት', evDayN: 'ቀን {n}', evDaysLong: '{n} ቀናት', evImportant: 'ዋና ዋና ቀናት',
      w_day: 'ቀን', w_bigday: 'ትልቅ ቀን', w_fast: 'የጾም ክትትል', w_count: 'ቆጠራ', w_holiday: 'በዓል', w_agenda: 'የዝግጅት ዝርዝር', w_progress: 'ወር እና ዓመት',
      wOfDays: 'ከ{n} ቀን', wDaysLeft: '{n} ቀናት ቀርተዋል', wDaysToGo: 'ቀናት ቀርተዋል', wEventsN: '{n} ዝግጅት', wDaysLeftYear: 'ቀሪ {n} ቀናት በ{y}',
      wNeedApk: 'ዊጅቶች የሚሠሩት በተጫነው የአንድሮይድ መተግበሪያ ብቻ ነው', wNeedApkSub: 'አሁን የድር ቅድመ-ዕይታ (HTML መመልከቻ ወይም አሳሽ) እየተጠቀሙ ነው። የድር ገጽ ዊጅት በመነሻ ገጽ ላይ ማስቀመጥ አይፈቀድለትም፤ የሚችለው በስልክ ላይ የተጫነ እውነተኛ መተግበሪያ ብቻ ነው።',
      wHowTo: 'ዊጅቶቹን እንዴት ማግኘት እንደሚቻል', wStep1: 'የ android-project ማህደሩን በ Android Studio ይክፈቱ።', wStep2: 'Run (ወይም Build › Build APK) ይጫኑ እና መተግበሪያውን በስልክዎ ላይ ይጫኑ።',
      wStep3: 'መተግበሪያውን አንድ ጊዜ ይክፈቱ፣ ከዚያ ቅንብሮች › ዊጅት ጨምር › ዊጅት ይምረጡ › ወደ መነሻ ገጽ ጨምር።', wStep4: 'ወይም መነሻ ገጹን ተጭነው ይያዙ › ዊጅቶች › የኢትዮጵያ ቀን መቁጠሪያ።', wInstallWeb: 'የድር መተግበሪያውን ጫን',
      wAddTitle: 'ዊጅት ጨምር', wAddSub: 'ወደ መነሻ ገጽ ለመጨመር ዊጅት ይምረጡ', wMore: 'ተጨማሪ ከመነሻ ገጽ ወይም ከቅንብሮች መጨመር ይችላሉ',
      wAddBtn: 'ወደ መነሻ ገጽ ጨምር', wPinAsk: 'ዊጅቱን በመነሻ ገጽ ላይ ለማስቀመጥ ያረጋግጡ', wNoPin: 'መነሻ ገጽዎ ከመተግበሪያ ዊጅት መጨመር አይፈቅድም። መነሻ ገጹን ተጭነው ይያዙ → ዊጅቶች → የኢትዮጵያ ቀን መቁጠሪያ።',
      privacy: 'የግላዊነት ፖሊሲ', fixtures: 'መርሃ ግብር', standings: 'ደረጃ', noTable: 'ለዚህ ሊግ እስካሁን የደረጃ ሰንጠረዥ የለም', noMatches: 'ጨዋታዎች አልተገኙም', live: 'በቀጥታ', postponed: 'ተራዝሟል', updated: 'መተግበሪያው ወደ አዲሱ ስሪት ተዘምኗል', copy: 'ቅዳ', moreApps: 'ተጨማሪ', terms: 'የአገልግሎት ውል', shareVia: 'በዚህ ያጋሩ', copyLink: 'ሊንኩን ቅዳ',
      appShareText: 'የኢትዮጵያ ቀን መቁጠሪያ መተግበሪያን ይመልከቱ፦ በዓላት፣ የጾም ቀናት እና የቀን መቀየሪያ።',
      version: 'ስሪት', fastingIntro: 'ለዚህ የኢትዮጵያ ዓመት የኦርቶዶክስና የእስልምና የጾም ወቅቶች። ተንቀሳቃሽ በዓላትና የጨረቃ ዕይታ ቀናትን በትንሹ ሊያዛውሩ ይችላሉ።',
      fastingTitle: 'የጾም ወቅቶች', fastDay: 'ቀን {a} ከ {b}', tapDetails: 'ዝርዝር ለማየት ይጫኑ', aboutThisFast: 'ስለዚህ ጾም', daysTotal: '{n} ቀናት', activeNow: 'አሁን በሂደት ላይ',
      goToday: 'ወደ ዛሬ ሂድ', hijri: 'ሒጅራ', reminderBody: 'ዛሬ በዓል ነው',
      reminder: 'ማስታወሻ', repeat: 'መድገም', remAtTime: 'በዝግጅቱ ሰዓት',
      remMin: '{n} ደቂቃ በፊት', remHour: '{n} ሰዓት በፊት', remDay: '{n} ቀን በፊት',
      remIn: '{n} ደቂቃ በፊት', repNone: 'አይደገምም', repDaily: 'ዕለታዊ', repWeekly: 'ሳምንታዊ', repMonthly: 'ወርሃዊ',
      rep_daily: 'ዕለታዊ', rep_weekly: 'ሳምንታዊ', rep_monthly: 'ወርሃዊ',

      selectMonth: 'ወር ይምረጡ', selectMonthYear: 'ወር እና ዓመት ይምረጡ', ok: 'እሺ', city: 'ከተማ', noFastSeason: 'በዚህ ዓመት ጾም የለም', done: 'ተጠናቀቀ', delete: 'ሰርዝ'
    }
  };
  /* ---------- new strings (en / am) + Afaan Oromo and Tigrinya core UI ---------- */
  Object.assign(I18N.en, {
    backup: 'Backup', backupSave: 'Save backup file', backupLoad: 'Restore from backup file',
    backupDone: 'Backup saved', backupFail: 'Could not save the backup', restoreDone: 'Your data was restored', restoreFail: 'This is not a valid backup file',
    hijriAdjust: 'Hijri date correction', hijriAdjSub: 'Moon sighting can move Islamic dates by a day', dayPlus: '+{n} day', dayMinus: '−{n} day', dayNone: 'No change',
    dataServer: 'Data server (advanced)', dataServerSub: 'Your own server for football and news', dataServerHint: 'Address of your server, for example https://calendar.example.workers.dev. Leave empty to use the default sources.', saved: 'Saved',
    calPermNeed: 'Allow calendar access to use this', calSynced: '{n} events added to your phone calendar', calNothing: 'Everything is already synced', calNone: 'No calendars found on this phone', calChooseTitle: 'Choose calendars', calAll: 'All calendars',
    notifAllow: 'Allow notifications to get reminders', notifOn: 'Reminders are on', google: 'Phone calendar', viewPolicy: 'Close',
    policyTitle: 'Privacy Policy', termsTitle: 'Terms of Service',
    policyBody: 'Ethiopian Calendar stores your events, tasks, notes and settings only on your phone. We have no accounts and we do not collect, sell or share personal data.\n\nThe app connects to the internet only to show weather (Open-Meteo). No personal information is sent with these requests.\n\nIf you allow it, the app reads and writes your phone calendar (to show or sync events) and shows notifications (holiday and event reminders). You can turn both off at any time in Settings or in Android settings.\n\nThe app has no advertising. A Play Store purchase, if you make one, is handled by Google Play.\n\nContact: ',
    termsBody: 'Ethiopian Calendar is provided free of charge, as is. Holiday dates, moveable feasts and Islamic dates are calculated and may differ by a day from official announcements. Please do not rely on the app for legal, religious or financial decisions.'
  });
  Object.assign(I18N.am, {
    backup: 'ምትኬ', backupSave: 'የምትኬ ፋይል አስቀምጥ', backupLoad: 'ከምትኬ ፋይል መልስ',
    backupDone: 'ምትኬው ተቀምጧል', backupFail: 'ምትኬውን ማስቀመጥ አልተቻለም', restoreDone: 'መረጃዎ ተመልሷል', restoreFail: 'ይህ ትክክለኛ የምትኬ ፋይል አይደለም',
    hijriAdjust: 'የሂጅራ ቀን ማስተካከያ', hijriAdjSub: 'የጨረቃ ዕይታ የእስልምና ቀናትን በአንድ ቀን ሊያዛውር ይችላል', dayPlus: '+{n} ቀን', dayMinus: '−{n} ቀን', dayNone: 'ምንም ለውጥ የለም',
    dataServer: 'የመረጃ አገልጋይ (ለላቁ)', dataServerSub: 'ለእግር ኳስና ለዜና የራስዎ አገልጋይ', dataServerHint: 'የአገልጋይዎ አድራሻ፣ ለምሳሌ https://calendar.example.workers.dev። ነባሩን ምንጭ ለመጠቀም ባዶ ይተዉት።', saved: 'ተቀምጧል',
    calPermNeed: 'ይህን ለመጠቀም የካሌንደር ፈቃድ ይስጡ', calSynced: '{n} ዝግጅቶች በስልክዎ ካሌንደር ላይ ተጨምረዋል', calNothing: 'ሁሉም አስቀድሞ ተመሳስሏል', calNone: 'በዚህ ስልክ ላይ ካሌንደር አልተገኘም', calChooseTitle: 'ካሌንደሮችን ምረጥ', calAll: 'ሁሉም ካሌንደሮች',
    notifAllow: 'ማስታወሻ ለማግኘት ማሳወቂያ ይፍቀዱ', notifOn: 'ማስታወሻዎች በርተዋል', google: 'የስልክ ካሌንደር', viewPolicy: 'ዝጋ',
    policyTitle: 'የግላዊነት ፖሊሲ', termsTitle: 'የአገልግሎት ውል',
    policyBody: 'የኢትዮጵያ ቀን መቁጠሪያ ዝግጅቶችዎን፣ ተግባሮችዎን፣ ማስታወሻዎችዎንና ቅንብሮችዎን የሚያስቀምጠው በስልክዎ ላይ ብቻ ነው። መለያ (account) የለንም፤ የግል መረጃም አንሰበስብም፣ አንሸጥም፣ አናጋራም።\n\nመተግበሪያው ኢንተርኔት የሚጠቀመው የአየር ሁኔታ (Open-Meteo)፣ የእግር ኳስ ሰንጠረዥና መርሃ ግብር፣ እና ዜና ለማሳየት ብቻ ነው። በእነዚህ ጥያቄዎች ምንም የግል መረጃ አይላክም።\n\nከፈቀዱ መተግበሪያው የስልክዎን ካሌንደር ያነባል ይጽፋልም (ዝግጅቶችን ለማሳየት ወይም ለማመሳሰል)፤ ማሳወቂያም ያሳያል (የበዓልና የዝግጅት ማስታወሻ)። ሁለቱንም በማንኛውም ጊዜ በቅንብሮች ወይም በአንድሮይድ ቅንብሮች ማጥፋት ይችላሉ።\n\nመተግበሪያው ማስታወቂያ የለውም። በPlay Store የሚደረግ ግዢ ካለ በGoogle Play ይስተናገዳል።\n\nአድራሻ፦ ',
    termsBody: 'የኢትዮጵያ ቀን መቁጠሪያ በነጻ፣ እንዳለ ይቀርባል። የበዓላት ቀናት፣ ተንቀሳቃሽ በዓላትና የእስልምና ቀናት የሚሰሉ በመሆናቸው ከይፋዊ ማስታወቂያ በአንድ ቀን ሊለያዩ ይችላሉ። የእግር ኳስና የዜና መረጃ ከሦስተኛ ወገን የሚመጣ በመሆኑ ሊዘገይ ወይም ሊሳሳት ይችላል። እባክዎ ለሕግ፣ ለሃይማኖታዊ ወይም ለገንዘብ ውሳኔዎች በመተግበሪያው ላይ አይመካከሩ።'
  });
  I18N.om = {
    calendar: 'Kaleendarii', converter: 'Jijjiiraa', agenda: 'Agaandaa', holidays: 'Ayyaanota', events: 'Taateewwan', weather: 'Haala qilleensaa', news: 'Oduu', football: 'Kubbaa miilaa',
    convert: 'Jijjiiri', age: 'Umrii', dateMath: 'Herrega guyyaa', selectDate: 'Guyyaa filadhu', ethiopian: 'Itoophiyaa', gregorian: 'Giriigorii', result: 'BIFA',
    today: 'Har’a', tomorrow: 'Boru', yesterday: 'Kaleessa', inDays: 'Guyyaa {n} booda', daysAgo: 'Guyyaa {n} dura', comingUp: 'Kan dhufu', seeAll: 'Hunda ilaali', allDay: 'Guyyaa guutuu',
    publicHoliday: 'Ayyaana biyyaalessaa', annual: 'Ayyaana waggaa', orthodoxDays: 'Guyyaawwan Ortodoksii', myEvent: 'Taatee koo', noEvents: 'Guyyaa kana taatee hin jiru.',
    tasks: 'Hojiiwwan', notes: 'Yaadannoo', addEvent: 'Taatee ida’i', addTask: 'Hojii ida’i', addNote: 'Yaadannoo ida’i',
    title: 'Mata duree', date: 'Guyyaa', time: 'Sa’aatii', note: 'Yaadannoo', save: 'Olkaa’i', cancel: 'Haqi', close: 'Cufi',
    settings: 'Sajoo', quickActions: 'Tarkaanfii saffisaa', addWidget: 'Widget ida’i', pickDate: 'Guyyaa filadhu',
    calendarType: 'Kaleendarii', weekStarts: 'Torbanni kan jalqabu', monday: 'Wiixata', sunday: 'Dilbata', saturday: 'Sanbata',
    faith: 'Amantii fi ayyaanota', orthodox: 'Kiristaana Ortodoksii', islam: 'Islaama', fasting: 'Soomaa', fastingIntro: 'Yeroo soomaa Ortodoksii fi Islaamaa kan bara Itoophiyaa kanaa. Ayyaanota socho’an fi argii ji’aa guyyaa xinnoo jijjiiruu danda’u.', fastingTitle: 'Yeroo soomaa', notifications: 'Beeksisa', holidayReminders: 'Yaadachiisa ayyaanaa',
    appearance: 'Bifa', language: 'Afaan', theme: 'Mataa', fontSize: 'Guddina barreeffamaa', more: 'Dabalataan', share: 'Qoodi', rate: 'Madaali', help: 'Gargaarsa', about: 'Waa’ee',
    dark: 'Dukkana', light: 'Ifa', small: 'Xiqqaa', medium: 'Giddu galeessa', large: 'Guddaa', loading: 'Fe’aa jira…', offline: 'Odeeffannoo fe’uun hin danda’amne. Interneetii kee ilaali.', retry: 'Irra deebi’i',
    fixtures: 'Sagantaa', standings: 'Sadarkaa', live: 'DIRQAMA', goToday: 'Gara har’aa deemi', done: 'Xumurameera', delete: 'Haqi', ok: 'Tole', open: 'Bani', version: 'Gosa', privacy: 'Imaammata iccitii',
    evOrthodox: 'Ortodoksii', evMuslim: 'Muslimaa', w_day: 'Guyyaa', w_bigday: 'Guyyaa guddaa', w_fast: 'Soomaa', w_count: 'Lakkaa’uu', w_holiday: 'Ayyaana', w_agenda: 'Tarree agaandaa', w_progress: 'Ji’a fi waggaa',
    wAddTitle: 'Widget ida’i', wAddBtn: 'Fuula jalqabaatti ida’i', years: 'waggaa', months: 'ji’a', days: 'guyyaa', hourly: 'Sa’aatii sa’aatiin', forecast7: 'Tilmaama guyyaa 7', now: 'Amma',
    backup: 'Kuusaa', backupSave: 'Faayila kuusaa olkaa’i', backupLoad: 'Faayila kuusaa irraa deebisi', hijriAdjust: 'Sirreeffama guyyaa Hijiraa', supportPro: 'Appii kana deeggari (Pro)', saved: 'Olkaa’ameera',
    reminder: 'Yaadachiisa', repeat: 'Irra deebi’uu', remAtTime: 'Yeroo taatee', remMin: 'Daqiiqaa {n} dura', remHour: 'Sa’aatii {n} dura', remDay: 'Guyyaa {n} dura', remIn: 'Daqiiqaa {n} dura', repNone: 'Hin irra deebi’u', repDaily: 'Guyyaa guyyaan', repWeekly: 'Torban torbaan', repMonthly: 'Ji’a ji’aan', rep_daily: 'Guyyaa guyyaan', rep_weekly: 'Torban torbaan', rep_monthly: 'Ji’a ji’aan'
  };
  I18N.ti = {
    fastingIntro: 'ናይዚ ዓመት ኢትዮጵያ ናይ ኦርቶዶክስን ኢስላምን ወቕትታት ጾም። ዝንቀሳቐሱ በዓላትን ምርኢት ወርሒን ብቑሩብ ክቕይር ይኽእል።', fastingTitle: 'ወቕትታት ጾም',
    calendar: 'መዓልቲ ቆጸራ', converter: 'መቐየሪ', agenda: 'ኣጀንዳ', holidays: 'በዓላት', events: 'ኣጋጣምታት', weather: 'ኩነታት ኣየር', news: 'ዜና', football: 'ኩዕሶ እግሪ',
    convert: 'ቀይር', age: 'ዕድመ', dateMath: 'ስሌት መዓልቲ', selectDate: 'መዓልቲ ምረጽ', ethiopian: 'ኢትዮጵያ', gregorian: 'ግሪጎርያን', result: 'ውጽኢት',
    today: 'ሎሚ', tomorrow: 'ጽባሕ', yesterday: 'ትማሊ', inDays: 'ድሕሪ {n} መዓልቲ', daysAgo: 'ቅድሚ {n} መዓልቲ', comingUp: 'ዝመጽእ', seeAll: 'ኩሉ ርአ', allDay: 'ምሉእ መዓልቲ',
    publicHoliday: 'ሃገራዊ በዓል', annual: 'ዓመታዊ በዓል', orthodoxDays: 'መዓልታት ኦርቶዶክስ', myEvent: 'ናተይ ኣጋጣሚ', noEvents: 'ኣብዚ መዓልቲ ዋላ ሓደ ኣጋጣሚ የለን።',
    tasks: 'ስራሕቲ', notes: 'መዘኻኸሪታት', addEvent: 'ኣጋጣሚ ወስኽ', addTask: 'ስራሕ ወስኽ', addNote: 'መዘኻኸሪ ወስኽ',
    title: 'ኣርእስቲ', date: 'መዓልቲ', time: 'ሰዓት', note: 'መዘኻኸሪ', save: 'ዓቁብ', cancel: 'ሰርዝ', close: 'ዕጸው',
    settings: 'ቅጥዕታት', quickActions: 'ቅልጡፍ ስጉምትታት', addWidget: 'ዊጅት ወስኽ', pickDate: 'መዓልቲ ምረጽ',
    calendarType: 'መዓልቲ ቆጸራ', weekStarts: 'ሰሙን ዝጅምር', monday: 'ሰኑይ', sunday: 'ሰንበት', saturday: 'ቀዳም',
    faith: 'እምነትን በዓላትን', orthodox: 'ኦርቶዶክስ ክርስትያን', islam: 'ኢስላም', fasting: 'ጾም', notifications: 'ምልክታት', holidayReminders: 'ኣዘካኽሪ በዓል',
    appearance: 'ቅርጺ', language: 'ቋንቋ', theme: 'ዓይነት ቀለም', fontSize: 'ዓቐን ፊደል', more: 'ካልእ', share: 'ኣካፍል', rate: 'ደረጃ ሃብ', help: 'ሓገዝ', about: 'ብዛዕባ',
    dark: 'ጸሊም', light: 'ብርሃናዊ', small: 'ንእሽተይ', medium: 'ማእከላይ', large: 'ዓቢ', loading: 'ይጽዕን ኣሎ…', offline: 'ሓበሬታ ክጽዕን ኣይከኣለን። ኢንተርነት ርአ።', retry: 'ከም ሕጂ ፈትን',
    fixtures: 'መደብ', standings: 'ደረጃ', live: 'ቀጥታ', goToday: 'ናብ ሎሚ ኪድ', done: 'ተወዲኡ', delete: 'ደምስስ', ok: 'ሕራይ', open: 'ክፈት', version: 'ዕትም', privacy: 'ፖሊሲ ግላዊነት',
    evOrthodox: 'ኦርቶዶክስ', evMuslim: 'ሙስሊም', w_day: 'መዓልቲ', w_bigday: 'ዓቢ መዓልቲ', w_fast: 'ጾም', w_count: 'ቆጸራ', w_holiday: 'በዓል', w_agenda: 'ዝርዝር ኣጀንዳ', w_progress: 'ወርሒን ዓመትን',
    wAddTitle: 'ዊጅት ወስኽ', wAddBtn: 'ናብ መባእታ ገጽ ወስኽ', years: 'ዓመታት', months: 'ኣዋርሕ', days: 'መዓልታት', hourly: 'ሰዓት ብሰዓት', forecast7: 'ትንበያ 7 መዓልታት', now: 'ሕጂ',
    backup: 'ባኮ', backupSave: 'ፋይል ባኮ ዓቁብ', backupLoad: 'ካብ ፋይል ባኮ መልስ', hijriAdjust: 'ኣመሓይሻ ዕለት ሂጅራ', supportPro: 'ኣፕሊኬሽን ደግፍ (ፕሮ)', saved: 'ተዓቂቡ',
    reminder: 'መዘኻኸሪ', repeat: 'ድገማ', remAtTime: 'ብሰዓት ፍጻመ', remMin: '{n} ደቒቕ ቅድሚ', remHour: '{n} ሰዓት ቅድሚ', remDay: '{n} መዓልቲ ቅድሚ', remIn: '{n} ደቒቕ ቅድሚ', repNone: 'ኣይድገምን', repDaily: 'መዓልታዊ', repWeekly: 'ሰሙናዊ', repMonthly: 'ወርሓዊ', rep_daily: 'መዓልታዊ', rep_weekly: 'ሰሙናዊ', rep_monthly: 'ወርሓዊ'
  };

  const t = (k, vars) => {
    let s = (I18N[S.lang] && I18N[S.lang][k]) || (S.lang === 'ti' && I18N.am[k]) || I18N.en[k] || k;
    if (vars) Object.keys(vars).forEach((v) => { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  };
  const L = (o) => (o && (o[S.lang] || (S.lang === 'ti' && o.am) || o.en)) || '';

  /* ==========================================================
     Calendar mathematics (Julian Day Numbers)
     ========================================================== */
  function gregToJDN(y, m, d) {
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function jdnToGreg(j) {
    const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return { d: e - Math.floor((153 * m + 2) / 5) + 1, m: m + 3 - 12 * Math.floor(m / 10), y: 100 * b + d - 4800 + Math.floor(m / 10) };
  }
  function julianToJDN(y, m, d) {
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083;
  }
  function ethToJDN(y, m, d) {
    return 1723856 + 365 + 365 * (y - 1) + Math.floor(y / 4) + 30 * m + d - 31;
  }
  function jdnToEth(j) {
    const k = j - 1723856, q = Math.floor(k / 1461), r = k - q * 1461;
    const n = (r % 365) + 365 * Math.floor(r / 1460);
    return { y: 4 * q + Math.floor(r / 365) - Math.floor(r / 1460), m: Math.floor(n / 30) + 1, d: (n % 30) + 1 };
  }
  const ethLen = (y, m) => (m < 13 ? 30 : (y % 4 === 3 ? 6 : 5));
  const gregLen = (y, m) => new Date(y, m, 0).getDate();
  const weekday = (j) => (j + 1) % 7; // 0 = Sunday
  const todayJDN = () => { const n = new Date(); return gregToJDN(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
  const isoToJDN = (iso) => { const p = String(iso).split('-').map(Number); return gregToJDN(p[0], p[1], p[2]); };
  const jdnToISO = (j) => { const g = jdnToGreg(j); return g.y + '-' + String(g.m).padStart(2, '0') + '-' + String(g.d).padStart(2, '0'); };
  const toJDN = (mode, d) => (mode === 'eth' ? ethToJDN(d.y, d.m, d.d) : gregToJDN(d.y, d.m, d.d));
  const fromJDN = (mode, j) => (mode === 'eth' ? jdnToEth(j) : jdnToGreg(j));
  const monthLen = (mode, y, m) => (mode === 'eth' ? ethLen(y, m) : gregLen(y, m));

  // Orthodox Easter (Julian computus) -> JDN
  function orthodoxEaster(gy) {
    const a = gy % 4, b = gy % 7, c = gy % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const n = d + e + 114;
    return julianToJDN(gy, Math.floor(n / 31), (n % 31) + 1);
  }

  // Hijri (Umm al-Qura through Intl, if the browser supports it)
  let hijriFmt = null;
  try { hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }); } catch (e) { hijriFmt = null; }
  function hijriOf(j) {
    if (!hijriFmt) return null;
    const g = jdnToGreg(j + (S.hijriAdj || 0));      // hijriAdj: moon-sighting correction (-2..+2 days)
    const parts = hijriFmt.formatToParts(new Date(Date.UTC(g.y, g.m - 1, g.d, 12)));
    const o = {};
    parts.forEach((p) => { if (p.type === 'day' || p.type === 'month' || p.type === 'year') o[p.type] = parseInt(String(p.value).replace(/\D/g, ''), 10); });
    return o;
  }
  function hijriText(j) {
    try {
      const g = jdnToGreg(j + (S.hijriAdj || 0));
      const loc = isAm() ? 'am-u-ca-islamic-umalqura' : 'en-u-ca-islamic-umalqura';
      return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(g.y, g.m - 1, g.d, 12)));
    } catch (e) { return ''; }
  }
  const _islam = {};
  function islamicYear(gy) {
    if (_islam[gy]) return _islam[gy];
    const out = [];
    const a = gregToJDN(gy, 1, 1), b = gregToJDN(gy, 12, 31);
    for (let j = a; j <= b; j++) {
      const h = hijriOf(j);
      if (!h) break;
      if (h.month === 9 && h.day === 1) out.push({ key: 'ramadan', jdn: j });
      else if (h.month === 10 && h.day === 1) out.push({ key: 'fitr', jdn: j });
      else if (h.month === 12 && h.day === 10) out.push({ key: 'adha', jdn: j });
      else if (h.month === 3 && h.day === 12) out.push({ key: 'mawlid', jdn: j });
    }
    return (_islam[gy] = out);
  }

  /* ---------- number & date formatting ---------- */
  function toGeez(n) {
    if (n <= 0) return String(n);
    const ones = ['', '፩', '፪', '፫', '፬', '፭', '፮', '፯', '፰', '፱'];
    const tens = ['', '፲', '፳', '፴', '፵', '፶', '፷', '፸', '፹', '፺'];
    const pair = (x) => tens[Math.floor(x / 10)] + ones[x % 10];
    let s = String(n);
    if (s.length % 2) s = '0' + s;
    const pairs = [];
    for (let i = 0; i < s.length; i += 2) pairs.push(parseInt(s.slice(i, i + 2), 10));
    let out = '';
    pairs.forEach((p, i) => {
      const j = pairs.length - 1 - i;
      if (!p) return;
      const str = (p === 1 && j > 0) ? '' : pair(p);
      if (j === 0) out += str;
      else if (j % 2 === 1) out += str + '፻';
      else out += str + '፼';
    });
    return out;
  }
  const fmt = (n) => String(n);
  const monthName = (mode, m) => (mode === 'eth' ? ETH_MONTHS[S.lang][m - 1] : GREG_MONTHS[S.lang][m - 1]);
  const wdName = (j) => WD_LONG[S.lang][weekday(j)];
  function dateLong(mode, j, withYear) {
    const x = fromJDN(mode, j);
    return monthName(mode, x.m) + ' ' + fmt(x.d) + (withYear ? ', ' + fmt(x.y) : '');
  }
  /* ---------- clock: every time in the app ----------
     English: 12-hour with AM / PM (3:30 PM).
     Amharic: Ethiopian clock + part of the day (ከሰዓት 9:30 = 3:30 PM, ከጠዋቱ 3:00 = 9:00 AM). */
  function clockParts(h, m) {
    const mm = String(m || 0).padStart(2, '0');
    const intl = ((h % 12) || 12) + ':' + mm + ' ' + (h < 12 ? 'AM' : 'PM');
    if (S.lang === 'en') {
      return { time: ((h % 12) || 12) + ':' + mm, part: h < 12 ? 'AM' : 'PM', text: intl, intl: intl, hourOnly: ((h % 12) || 12) + ' ' + (h < 12 ? 'AM' : 'PM') };
    }
    if (S.lang === 'om') {      // Afaan Oromo: 12-hour clock + part of the day
      const op = h < 6 ? 'halkan' : h < 12 ? 'ganama' : h < 18 ? 'guyyaa' : 'galgala';
      const ot = ((h % 12) || 12) + ':' + mm;
      return { time: ot, part: op, text: ot + ' ' + op, intl: intl, hourOnly: ((h % 12) || 12) + ' ' + op };
    }
    const part = S.lang === 'ti'
      ? (h < 6 ? 'ለይቲ' : h < 12 ? 'ንግሆ' : h < 13 ? 'ቀትሪ' : h < 18 ? 'ድሕሪ ቀትሪ' : 'ምሸት')
      : (h < 6 ? 'ከሌሊቱ' : h < 12 ? 'ከጠዋቱ' : h < 13 ? 'ከቀኑ' : h < 18 ? 'ከሰዓት' : 'ከምሽቱ');
    const eh = ((h + 6) % 12) || 12;                     // Ethiopian clock: 7 AM = 1 ሰዓት, 6 PM = 12 ሰዓት
    return { time: eh + ':' + mm, part: part, text: part + ' ' + eh + ':' + mm, intl: intl, hourOnly: part + ' ' + eh };
  }
  // "14:30" (from a time input) -> "2:30 PM" / "ከሰዓት 8:30"
  function clockText(hhmm) {
    const p = String(hhmm || '').split(':').map(Number);
    if (p.length < 2 || isNaN(p[0])) return hhmm || '';
    return clockParts(p[0], p[1]).text;
  }

  function relText(n) {
    if (n === 0) return t('today');
    if (n === 1) return t('tomorrow');
    if (n === -1) return t('yesterday');
    return n > 0 ? t('inDays', { n: fmt(n) }) : t('daysAgo', { n: fmt(-n) });
  }

  /* ==========================================================
     Holidays, fasts, Orthodox days
     ========================================================== */
  const HOLIDAYS = [
    { id: 'newyear', eth: [1, 1], en: 'Ethiopian New Year (Enkutatash)', am: 'እንቁጣጣሽ (የኢትዮጵያ አዲስ ዓመት)',
      dEn: 'Enkutatash is the Ethiopian New Year, celebrated on 1 Meskerem at the end of the rainy season. Girls gather yellow flowers (Adey Abeba), sing traditional songs, and families share special meals. It marks renewal, hope and the start of a new agricultural year.',
      dAm: 'እንቁጣጣሽ የኢትዮጵያ አዲስ ዓመት ሲሆን በመስከረም 1 ቀን በክረምቱ ማብቂያ ላይ ይከበራል። ልጃገረዶች የአደይ አበባ እያጠመሩ በባህላዊ ዘፈን ይዘፍናሉ፤ ቤተሰቦች ደግሞ ልዩ ምግብ በማዘጋጀት ይከብራሉ። እድሳትን፣ ተስፋን እና የአዲስ የግብርና ዓመት መጀመሪያን ያመለክታል።' },
    { id: 'meskel', eth: [1, 17], en: 'Finding of the True Cross (Meskel)', am: 'የመስቀል በዓል',
      dEn: 'Meskel commemorates the discovery of the True Cross by Empress Helena in the 4th century. On the eve, communities build and light a large bonfire called Demera. Priests in white robes chant, people circle the fire with candles, and the ashes are later marked on the forehead as a blessing.',
      dAm: 'መስቀል በ4ኛው ክፍለ ዘመን ንግሥት እሌኒ የእውነተኛውን መስቀል መገኘቷን የሚያስታውስ ታላቅ በዓል ነው። ከበዓሉ ዋዜማ ምሽት ላይ ደመራ ተገንብቶ ይለኮሳል። ካህናት በነጭ ልብስ ተጠምደው በዝማሬ፣ ሕዝቡ ደግሞ ችቦ በእጃቸው እያዙ ዙሪያውን ይዞራሉ። በማግስቱ አመድ በግንባር ላይ እንደ በረከት ይደረጋል።' },
    { id: 'peoples', eth: [3, 29], en: "Nations, Nationalities, and Peoples' Day", am: 'የብሔሮች፣ ብሔረሰቦችና ሕዝቦች ቀን',
      dEn: "A national holiday that celebrates Ethiopia's rich diversity of nations, nationalities, cultures and languages. Communities showcase traditional dress, music and dance.",
      dAm: 'የኢትዮጵያን የብሔሮች፣ ብሔረሰቦች፣ ባህሎችና ቋንቋዎች ብዝኀነት የሚያከብር ብሔራዊ በዓል ነው። ማኅበረሰቦች ባህላዊ አልባሳት፣ ሙዚቃና ዳንስ በማሳየት ይሳተፋሉ።' },
    { id: 'genna', eth: [4, 29], en: 'Ethiopian Christmas (Genna)', am: 'ገና (የገና በዓል)',
      dEn: 'Genna is Ethiopian Orthodox Christmas. Believers hold long night vigils with candles in churches, including the rock-hewn churches of Lalibela. At dawn the liturgy is celebrated, and later the traditional Genna hockey-like game is played. It is a day of family, prayer and joy.',
      dAm: 'ገና የኢትዮጵያ ኦርቶዶክስ የልደት በዓል ነው። ምእመናን በቤተ ክርስቲያን ውስጥ ችቦ እያበሩ ረጅም የምሽት ስነ ስርዓት ያደርጋሉ፤ በላሊበላ የተቆረጡ አብያተ ክርስቲያናትም በተለይ ይታወቃሉ። ከንጋት ጀምሮ ቅዳሴ ይደረጋል፤ ከዚያም የባህላዊ ገና ጨዋታ ይጫወታል። የቤተሰብ፣ የጸሎትና የደስታ ቀን ነው።' },
    { id: 'timket', eth: [5, 11], en: 'Ethiopian Epiphany (Timket)', am: 'ጥምቀት',
      dEn: 'Timket celebrates the baptism of Jesus in the Jordan River. Colorful processions carry the Tabot (replica of the Ark of the Covenant) under ornate umbrellas, accompanied by priests with processional crosses, drums and chanting. The next morning water is blessed and the faithful are sprinkled or immerse themselves.',
      dAm: 'ጥምቀት የጌታችን ኢየሱስ ክርስቶስ በዮርዳኖስ ወንዝ መጠመቁን የሚያስታውስ ታላቅ በዓል ነው። ታቦታት በውብ ዣንጥላ ሥር ተይዘው በካህናት፣ በመስቀል፣ በከበሮና በዝማሬ ይወጣሉ። በማግስቱ ውሃ ይባረካል፤ ምእመናንም ይረጫሉ ወይም ይጠመቃሉ።' },
    { id: 'martyrs', eth: [6, 12], en: "Martyrs' Day", am: 'የሰማዕታት ቀን',
      dEn: 'A solemn national day remembering Ethiopians killed during the Italian occupation, especially the Yekatit 12 (1937) massacre in Addis Ababa. Wreaths are laid and history is taught so the sacrifice is not forgotten.',
      dAm: 'በጣሊያን ወረራ ጊዜ የተሰዉትን ኢትዮጵያውያን በተለይም በ1929 ዓ.ም. የካቲት 12 በአዲስ አበባ የተፈጸመውን እልቂት የምናስብበት ብሔራዊ ቀን ነው። የአበባ ጉንጉን ይቀርባል፤ ታሪኩም እንዳይረሳ ይነገራል።' },
    { id: 'adwa', eth: [6, 23], en: 'Victory of Adwa', am: 'የአድዋ ድል በዓል',
      dEn: 'Commemorates the decisive Ethiopian victory over Italian forces at the Battle of Adwa on 1 March 1896 (Yekatit 23, 1888 E.C.). It remains a powerful symbol of African independence and unity against colonialism.',
      dAm: 'በ1888 ዓ.ም. የካቲት 23 (መጋቢት 1፣ 1896 ዓ.ም. በምዕራብ) በአድዋ ጦርነት በጣሊያን ሠራዊት ላይ የተገኘውን ታሪካዊ ድል የሚያስታውስ ነው። የአፍሪካ ነጻነትና የቅኝ ግዛት ተቃውሞ ምልክት ሆኖ ይታሰባል።' },
    { id: 'fitr', hijri: true, en: 'Eid al-Fitr', am: 'ኢድ አል ፊጥር',
      dEn: 'Eid al-Fitr marks the end of the holy month of Ramadan. Muslims gather for special prayers, give charity (Zakat al-Fitr), wear new clothes and share meals with family and neighbors. The exact date depends on moon sighting and may differ by one day.',
      dAm: 'ኢድ አል ፊጥር የረመዳን ጾም ማብቂያ በዓል ነው። ሙስሊሞች በልዩ ሶላት ይሰባሰባሉ፤ ዘካተል ፊጥር ይሰጣሉ፤ አዲስ ልብስ ለብሰው ከቤተሰብና ከጎረቤት ጋር ይጋበዛሉ። ቀኑ በጨረቃ ዕይታ ስለሚወሰን በአንድ ቀን ሊለያይ ይችላል።' },
    { id: 'goodfriday', easter: -2, en: 'Good Friday (Siklet)', am: 'ስቅለት',
      dEn: 'Siklet (Good Friday) remembers the crucifixion of Jesus Christ. The faithful observe strict fasting, long church services, reading of the Passion, and solemn hymns. It is one of the most important days of Holy Week before Fasika.',
      dAm: 'ስቅለት የጌታችን ኢየሱስ ክርስቶስ የስቅለት መታሰቢያ ነው። ምእመናን በጥብቅ ጾም፣ በረጅም ጸሎት፣ የስቃዩን ንባብና በሐዘን ዝማሬ ያከብራሉ። ከፋሲካ በፊት በሳምንተ ሕማማት ውስጥ ከታላላቅ ቀናት አንዱ ነው።' },
    { id: 'labour', greg: [5, 1], en: 'International Labour Day', am: 'የዓለም የሠራተኞች ቀን',
      dEn: "International Workers' Day on 1 May. Many public offices and schools are closed; workers' contributions are recognized.",
      dAm: 'በየዓመቱ ግንቦት 1 (ሜይ 1) የሚከበር የዓለም የሠራተኞች ቀን ነው። ብዙ የመንግሥት ቢሮዎችና ትምህርት ቤቶች ይዘጋሉ፤ የሠራተኞች አስተዋጽኦ ይከበራል።' },
    { id: 'easter', easter: 0, en: 'Ethiopian Easter (Fasika)', am: 'ትንሣኤ (ፋሲካ)',
      dEn: 'Fasika celebrates the resurrection of Jesus Christ and ends the 55-day Great Lent (Abiy Tsom). After the midnight liturgy, families break the fast with meat dishes and celebrate with joy. Churches are filled with light and song.',
      dAm: 'ፋሲካ የጌታችን ትንሣኤ በዓል ሲሆን የ55 ቀኑን ዐቢይ ጾም ያጠናቅቃል። ከሌሊቱ ቅዳሴ በኋላ ቤተሰቦች በስጋ ምግብ ጾሙን ይፈቱና በደስታ ያከብራሉ። አብያተ ክርስቲያናት በብርሃንና በዝማሬ ይሞላሉ።' },
    { id: 'patriots', greg: [5, 5], en: "Patriots' Victory Day", am: 'የአርበኞች የድል ቀን',
      dEn: 'Remembers the liberation of Ethiopia from Italian occupation in May 1941 and honors the patriots (Arbegnoch) who resisted. Official ceremonies and historical reflections mark the day.',
      dAm: 'በ1933 ዓ.ም. ግንቦት ኢትዮጵያ ከጣሊያን ወረራ የተላቀቀችበትን ቀን ያስታውሳል፤ የተቃወሙትን አርበኞችም ያከብራል። በይፋዊ ሥነ ሥርዓትና በታሪክ ማሰብ ይከበራል።' },
    { id: 'adha', hijri: true, en: 'Eid al-Adha (Arefa)', am: 'ኢድ አል አድሐ (አረፋ)',
      dEn: 'Eid al-Adha, the Feast of Sacrifice, follows the Hajj pilgrimage. Muslims who can afford it offer an animal sacrifice and share the meat with family, neighbors and the needy. The date may differ by one day according to moon sighting.',
      dAm: 'ኢድ አል አድሐ (አረፋ) የመስዋዕት በዓል ሲሆን ከሐጅ ጉዞ በኋላ ይከበራል። የሚችሉ ሙስሊሞች እንስሳ ያርዳሉ፤ ሥጋውን ከቤተሰብ፣ ከጎረቤትና ከችግረኞች ጋር ይጋራሉ። ቀኑ በጨረቃ ዕይታ በአንድ ቀን ሊለያይ ይችላል።' },
    { id: 'mawlid', hijri: true, en: 'Mawlid (Birth of the Prophet)', am: 'መውሊድ (የነቢዩ ልደት)',
      dEn: 'Mawlid commemorates the birth of the Prophet Muhammad. Communities gather for prayers, religious songs (nasheed), sermons and shared meals. The date may differ by one day.',
      dAm: 'መውሊድ የነቢዩ ሙሐመድ የልደት መታሰቢያ ነው። ማኅበረሰቦች በሶላት፣ በዝማሬ፣ በስብከትና በጋራ ምግብ ይሰባሰባሉ። ቀኑ በአንድ ቀን ሊለያይ ይችላል።' }
  ];
  const THEMES = {
    newyear: 'linear-gradient(165deg,#ffb347 0%,#ff6b5e 40%,#2d5a3d 100%)',
    meskel: 'linear-gradient(170deg,#1a0a20 0%,#c23b1a 45%,#ff9a1a 100%)',
    peoples: 'linear-gradient(160deg,#1e88e5 0%,#43a047 45%,#fdd835 100%)',
    genna: 'linear-gradient(170deg,#0a1028 0%,#1e3a6e 50%,#c9a227 100%)',
    timket: 'linear-gradient(160deg,#0d7377 0%,#14919b 40%,#f2c14e 100%)',
    martyrs: 'linear-gradient(160deg,#1a1a2e 0%,#4a0000 50%,#8b0000 100%)',
    adwa: 'linear-gradient(160deg,#f4a261 0%,#e76f51 40%,#2a9d8f 100%)',
    fitr: 'linear-gradient(160deg,#0b3d2e 0%,#1a5c45 45%,#d4af37 100%)',
    adha: 'linear-gradient(160deg,#1a237e 0%,#283593 45%,#ffd54f 100%)',
    mawlid: 'linear-gradient(160deg,#004d40 0%,#00695c 40%,#ffb300 100%)',
    goodfriday: 'linear-gradient(160deg,#3e1f47 0%,#5c2a6e 50%,#1a0f24 100%)',
    labour: 'linear-gradient(160deg,#bf360c 0%,#e65100 50%,#33691e 100%)',
    easter: 'linear-gradient(160deg,#f9a825 0%,#f57f17 40%,#1b5e20 100%)',
    patriots: 'linear-gradient(160deg,#b71c1c 0%,#f9a825 45%,#1b5e20 100%)'
  };

  const ORTH_ANNUAL = {
    '12-13': [{ en: 'Buhe (Debre Tabor)', am: 'ቡሄ (ደብረ ታቦር)', cat: 'annual' }],
    '12-16': [{ en: 'Assumption of Mary (Filseta)', am: 'ፍልሰታ ለማርያም', cat: 'annual' }]
  };
  // Monthly commemorations (ወርኃዊ በዓላት) of the Ethiopian Orthodox Tewahedo Church, by day of the month
  const ORTH_MONTHLY = {
    1: { en: 'Lideta (Birth of Mary), Archangel Raguel, Prophet Elijah', am: 'ልደታ ለማርያም፣ ራጉኤል፣ ኤልያስ' },
    2: { en: 'Apostle Thaddeus, Righteous Job', am: 'ታዴዎስ ሐዋርያ፣ ኢዮብ ጻድቅ' },
    3: { en: 'Be’ata Maryam, Abune Zena Markos, Na’akuto La’ab', am: 'በዓታ ለማርያም፣ ዜና ማርቆስ፣ ነአኩቶ ለአብ' },
    4: { en: 'John, Son of Thunder', am: 'ዮሐንስ ወልደ ነጎድጓድ' },
    5: { en: 'Peter and Paul, Abune Gebre Menfes Kidus', am: 'ጴጥሮስ ወጳውሎስ፣ አቡነ ገብረ መንፈስ ቅዱስ' },
    6: { en: 'Iyesus, Qusquam, Saint Arsema', am: 'ኢየሱስ፣ ቁስቋም፣ ቅድስት አርሴማ' },
    7: { en: 'The Holy Trinity, Philemon, Ablanios', am: 'ሥላሴ፣ ፊልሞና፣ አብላንዮስ' },
    8: { en: 'Matthew the Evangelist, Julianos, Abba Kiros', am: 'ማቴዎስ ወንጌላዊ፣ ዮልያኖስ፣ አባ ኪሮስ' },
    9: { en: 'Apostles Thomas and Andrew, Eusebius, Forty Martyrs', am: 'ቶማስ ሐዋርያ፣ እንድርያስ ሐዋርያ፣ አውሳብዮስ፣ አርባ ሰማዕታት' },
    10: { en: 'Feast of the Cross of Our Lord', am: 'በዓለ መስቀሉ ለእግዚእነ' },
    11: { en: 'Joachim and Anne, Saint Fasilides the Martyr', am: 'ሃና ወኢያቄም፣ ቅዱስ ፋሲለደስ ሰማዕት' },
    12: { en: 'Saint Michael the Archangel, Kristos Semra', am: 'ቅዱስ ሚካኤል፣ ክርስቶስ ሠምራ' },
    13: { en: 'God the Father, Saint Raphael the Archangel', am: 'እግዚአብሔር አብ፣ ቅዱስ ሩፋኤል' },
    14: { en: 'Abba Aregawi, Abba Gebre Kristos, Martyr Dometianos', am: 'አባ አረጋዊ፣ አባ ገብረ ክርስቶስ፣ ድምጥያኖስ ሰማዕት' },
    15: { en: 'Kirkos and Iyeluta, Silfakos', am: 'ቂርቆስና ኢየሉጣ፣ ስልፋኮስ' },
    16: { en: 'Kidane Mihret, Bishop Michael', am: 'ኪዳነ ምሕረት፣ ሚካኤል ጳጳስ' },
    17: { en: 'Saint Stephen, Luke of Amde Berhan', am: 'ቅዱስ እስጢፋኖስ፣ ሉቃስ ዘዓምደ ብርሃን' },
    18: { en: 'Apostle Philip, Saint Ewostatewos', am: 'ፊልጶስ ሐዋርያ፣ ቅዱስ ኤዎስጣቴዎስ' },
    19: { en: 'Saint Gabriel the Archangel, Arkadios', am: 'ቅዱስ ገብርኤል፣ አርቃዲዎስ' },
    20: { en: 'Hintseta (Dedication of the Church of Mary), Prophets Elisha and Haggai, Abba Selama', am: 'ሕንጸታ ለማርያም፣ ኤልሳዕ ነቢይ፣ ሐጌ ነቢይ፣ አባ ሰላማ መተርጉም' },
    21: { en: 'Feast of the Holy Virgin Mary, Mother of God', am: 'ቅድስት ድንግል ማርያም፣ የአምላክ እናት' },
    22: { en: 'Saint Uriel the Archangel, Jacob of the East, Deksios', am: 'ቅዱስ ዑራኤል፣ ያዕቆብ ምሥራቃዊ፣ ደቅስዮስ' },
    23: { en: 'Saint George, Martyr Longinus', am: 'ቅዱስ ጊዮርጊስ፣ ለጊኖስ ሰማዕት' },
    24: { en: 'Abune Tekle Haymanot, the 24 Heavenly Priests', am: 'አቡነ ተክለ ሃይማኖት፣ ሃያ አራቱ ካህናተ ሰማይ' },
    25: { en: 'Saint Mercurius, Anifnos', am: 'ቅዱስ መርቆሬዎስ፣ አኒፍኖስ' },
    26: { en: 'Saint Joseph, Prophet Hosea, Abune Habte Maryam', am: 'ቅዱስ ዮሴፍ፣ ሆሴዕ ነቢይ፣ አቡነ ሀብተ ማርያም' },
    27: { en: 'Medhane Alem (Savior of the World), Prophet Hezekiah', am: 'መድኃኔ ዓለም፣ ሕዝቅያስ ነቢይ' },
    28: { en: 'Amanuel, Constantine, Abraham', am: 'አማኑኤል፣ ቆስጠንጢኖስ፣ አብርሃም' },
    29: { en: 'Be’ale Wold (Feast of the Son), Samuel of Waldiba', am: 'በዓለ ወልድ፣ ሳሙኤል ዘዋልድባ' },
    30: { en: 'Saint Mark the Evangelist', am: 'ቅዱስ ማርቆስ ወንጌላዊ' }
  };
  // The big yearly feast of each monthly commemoration: [Ethiopian month, day]
  const ORTH_YEARLY = {
    1: [[9, 1]], 3: [[4, 3]], 5: [[11, 5]], 7: [[11, 7]], 10: [[1, 17]], 12: [[3, 12], [10, 12]], 15: [[5, 15]],
    16: [[6, 16]], 19: [[4, 19], [11, 19]], 21: [[3, 21]], 22: [[5, 22]], 23: [[8, 23]], 24: [[12, 24]], 27: [[7, 27]], 29: [[4, 29]]
  };

  const _hy = {};
  function holidaysForYear(ey) {
    const key = ey + '|' + S.islam;
    if (_hy[key]) return _hy[key];
    const start = ethToJDN(ey, 1, 1), end = ethToJDN(ey, 13, ethLen(ey, 13));
    const list = [];
    HOLIDAYS.forEach((h) => {
      if (h.eth) list.push(Object.assign({}, h, { jdn: ethToJDN(ey, h.eth[0], h.eth[1]) }));
      else if (h.greg) list.push(Object.assign({}, h, { jdn: gregToJDN(ey + 8, h.greg[0], h.greg[1]) }));
      else if (h.easter !== undefined) list.push(Object.assign({}, h, { jdn: orthodoxEaster(ey + 8) + h.easter }));
      else if (h.hijri && S.islam) {
        [ey + 7, ey + 8].forEach((gy) => islamicYear(gy).forEach((ev) => {
          if (ev.key === h.id && ev.jdn >= start && ev.jdn <= end) list.push(Object.assign({}, h, { jdn: ev.jdn, expected: true }));
        }));
      }
    });
    list.sort((a, b) => a.jdn - b.jdn);
    return (_hy[key] = list);
  }

  const FASTS = {
    prophets: {
      en: 'Fast of the Prophets (Tsome Nebiyat)',
      am: 'የነቢያት ጾም (ጾመ ነቢያት)',
      om: 'Soomaa Nabiyyootaa (Tsome Nebiyat)',
      ti: 'ጾመ ነቢያት',
      dEn: 'A long Advent fast before Genna (Ethiopian Christmas). The faithful abstain from animal products and prepare spiritually for the Nativity.',
      dAm: 'ከገና በፊት የሚጾም ረጅም የጾመ ነቢያት ነው። ምእመናን ከእንስሳት ምርት ይቆጠባሉ፤ ለልደተ ክርስቶስ በመንፈሳዊ ይዘጋጃሉ።',
      dOm: 'Soomaa dheeraa Genna (Ayyaana Dhaloota) dura. Amantootni oomisha bineensaa irraa of qusatu; hawaasumaaf qophaa’u.',
      dTi: 'ቅድሚ ገና ዝጾም ነዊሕ ጾመ ነቢያት እዩ። ምእመናን ካብ ፍረ እንስሳ ይቑጠቡ፤ ንልደተ ክርስቶስ ብመንፈሳዊ ይዳሎዉ።'
    },
    nineveh: {
      en: 'Fast of Nineveh (Tsome Nenewie)',
      am: 'ጾመ ነነዌ',
      om: 'Soomaa Nineveh (Tsome Nenewie)',
      ti: 'ጾመ ነነዌ',
      dEn: 'A three-day fast recalling the repentance of the people of Nineveh. It falls about two months before Great Lent.',
      dAm: 'የነነዌ ሕዝብ ንስሐ መታሰቢያ የሆነ የሦስት ቀን ጾም ነው። ከዐቢይ ጾም በፊት በሁለት ወር አካባቢ ይጀምራል።',
      dOm: 'Soomaa guyyaa sadii kan gabaasa garaa Nineveh yaadachiisu. Tsome Guddaa dura ji’a lamaan dhihaata.',
      dTi: 'ናይ ህዝቢ ነነዌ ንስሓ ዘኽትር ሰለስተ መዓልቲ ጾም እዩ። ቅድሚ ዓቢይ ጾም ኣብ ክልተ ወርሒ ይጅምር።'
    },
    lent: {
      en: 'Great Lent (Abiy Tsome)',
      am: 'ዐቢይ ጾም',
      om: 'Soomaa Guddaa (Abiy Tsome)',
      ti: 'ዓቢይ ጾም',
      dEn: 'The longest and most important Orthodox fast—about 55 days ending at Fasika (Easter). Strict fasting, prayer and almsgiving mark the season.',
      dAm: 'ከሁሉ ረጅሙና ዋነኛው የኦርቶዶክስ ጾም ሲሆን በግምት 55 ቀናት ይዘልቃል፤ በፋሲካ ያበቃል። ጥብቅ ጾም፣ ጸሎትና ምጽዋት የዚህ ወቅት ምልክቶች ናቸው።',
      dOm: 'Soomaa Ortodoksii dheeraa fi guddaa—guyyaa 55 natti dhihaata; Fasika irratti xumurama. Soomaa cimaa, kadhannaa fi gargaarsa yeroo kanaa.',
      dTi: 'እቲ ዝነውሐን ቀንዲን ናይ ኦርቶዶክስ ጾም ኮይኑ ኣስታት 55 መዓልቲ ይጸንሕ፤ ብፋሲካ ይውዳእ። ጽኑዕ ጾም፣ ጸሎትን ምጽዋትን ናይዚ ወቕቲ ምልክታት እዮም።'
    },
    apostles: {
      en: 'Fast of the Apostles (Tsome Hawariyat)',
      am: 'ጾመ ሐዋርያት',
      om: 'Soomaa Ergamtootaa (Tsome Hawariyat)',
      ti: 'ጾመ ሐዋርያት',
      dEn: 'Observed after Pentecost until the feast of Saints Peter and Paul. Length varies by the date of Easter.',
      dAm: 'ከጰንጠቆስጤ በኋላ እስከ የቅዱሳን ጴጥሮስና ጳውሎስ በዓል ድረስ ይጾማል። ርዝመቱ በፋሲካ ቀን ይለያያል።',
      dOm: 'Pentecost booda hanga ayyaana Qulqulluu Phexros fi Pawulositti. Dheerinni isaa guyyaa Fasika irratti hundaa’a.',
      dTi: 'ድሕሪ ጰንጠቆስጤ ክሳብ በዓል ቅዱሳን ጴጥሮስን ጳውሎስን ይጾም። ንውሓቱ ብዕለት ፋሲካ ይፈላለ።'
    },
    filseta: {
      en: 'Fast of the Assumption (Filseta)',
      am: 'ጾመ ፍልሰታ',
      om: 'Soomaa Filseta (Assumption)',
      ti: 'ጾመ ፍልሰታ',
      dEn: 'A two-week fast in Nehase before the feast of the Assumption of Saint Mary (Filseta).',
      dAm: 'በነሐሴ ወር ከቅድስት ማርያም የፍልሰታ በዓል በፊት የሚጾም የሁለት ሳምንት ጾም ነው።',
      dOm: 'Soomaa torban lamaa ji’a Nehase keessa, ayyaana Filseta Qulqulluu Maariiamaan dura.',
      dTi: 'ኣብ ወርሒ ነሓሰ ቅድሚ በዓል ፍልሰታ ቅድስቲ ማርያም ዝጾም ክልተ ሰሙን ጾም እዩ።'
    },
    ramadan: {
      en: 'Ramadan',
      am: 'ረመዳን',
      om: 'Ramadaan',
      ti: 'ረመዳን',
      dEn: 'The holy month of fasting in Islam. From dawn to sunset Muslims abstain from food, drink and other restrictions, focusing on prayer, Qur’an and charity. Ends with Eid al-Fitr.',
      dAm: 'በእስልምና የጾም ቅዱስ ወር ነው። ከንጋት እስከ ፀሐይ መጥለቅ ሙስሊሞች ከምግብ፣ ከመጠጥና ከሌሎች ይቆጠባሉ፤ በሶላት፣ በቁርአንና በምጽዋት ያተኩራሉ። በኢድ አል ፊጥር ያበቃል።',
      dOm: 'Ji’a qulqulluu soomaa Islaamaa. Ganamaa hanga dhi’uutti nyaataa fi dhugaatii dhiisan; salaata, Qur’aanaa fi gargaarsa irratti xiyyeeffatu. Eid al-Fitr irratti xumurama.',
      dTi: 'ኣብ ኢስላም ቅዱስ ወርሒ ጾም እዩ። ካብ ንጉሆ ክሳብ ዕራርቦ ምግቢን መስተን ይሓልፉ፤ ብሶላት፣ ቁርኣንን ምጽዋትን የተኩሩ። ብኢድ አል ፊጥር ይውዳእ።'
    }
  };
  const _fy = {};
  function fastsForYear(ey) {
    const key = ey + '|' + S.orthodox + '|' + S.islam;
    if (_fy[key]) return _fy[key];
    const ys = ethToJDN(ey, 1, 1), ye = ethToJDN(ey, 13, ethLen(ey, 13));
    const easter = orthodoxEaster(ey + 8);
    const out = [];
    if (S.orthodox) {
      out.push({ id: 'filseta', start: ethToJDN(ey, 12, 1), end: ethToJDN(ey, 12, 16) });
      out.push({ id: 'prophets', start: ethToJDN(ey, 3, 15), end: ethToJDN(ey, 4, 28) });
      out.push({ id: 'nineveh', start: easter - 69, end: easter - 67 });
      out.push({ id: 'lent', start: easter - 55, end: easter - 1 });
      const ap = { id: 'apostles', start: easter + 50, end: ethToJDN(ey, 11, 5) };
      if (ap.start <= ap.end) out.push(ap);
    }
    if (S.islam) {
      const ev = islamicYear(ey + 7).concat(islamicYear(ey + 8));
      ev.filter((e) => e.key === 'ramadan').forEach((r) => {
        const f = ev.filter((e) => e.key === 'fitr' && e.jdn > r.jdn)[0];
        const end = f ? f.jdn - 1 : r.jdn + 29;
        if (end >= ys && r.jdn <= ye) out.push({ id: 'ramadan', start: r.jdn, end: end });
      });
    }
    out.forEach((f) => { f.name = FASTS[f.id]; });
    out.sort((a, b) => a.start - b.start);
    return (_fy[key] = out);
  }
  function fastOn(j) {
    const ey = jdnToEth(j).y;
    return fastsForYear(ey).filter((f) => j >= f.start && j <= f.end)[0] || null;
  }

  function eventsOn(j) {
    const out = [];
    const e = jdnToEth(j);
    holidaysForYear(e.y).filter((h) => h.jdn === j).forEach((h) => {
      out.push({ type: 'public', title: L(h), sub: t('publicHoliday') + (h.expected ? ' · ' + t('expected') : ''), right: t('allDay') });
    });
    if (S.orthodox) {
      const k = e.m + '-' + e.d;
      (ORTH_ANNUAL[k] || []).forEach((x) => out.push({ type: 'orth', title: L(x), sub: t(x.cat === 'days' ? 'orthodoxDays' : 'annual'), right: t('allDay') }));
      if (ORTH_MONTHLY[e.d]) out.push({ type: 'orth', title: L(ORTH_MONTHLY[e.d]), sub: t('orthodoxDays'), right: t('allDay') });
    }
    if (S.googleEvents && GC.map[jdnToISO(j)]) GC.map[jdnToISO(j)].forEach((g) => out.push({ type: 'google', title: g.title, sub: g.cal || t('google'), right: g.time ? clockText(g.time) : t('allDay') }));
    AG.events.forEach((ev) => {
      if (isoToJDN(ev.date) === j) out.push({ type: 'user', title: ev.title, sub: ev.note || t('myEvent'), right: ev.time ? clockText(ev.time) : t('allDay') });
    });
    return out;
  }

  function upcoming(limit) {
    const today = todayJDN(), ey = jdnToEth(today).y, items = [];
    [ey, ey + 1].forEach((y) => {
      holidaysForYear(y).forEach((h) => { if (h.jdn >= today) items.push({ jdn: h.jdn, name: L(h), kind: 'public', expected: h.expected }); });
      fastsForYear(y).forEach((f) => { if (f.start > today) items.push({ jdn: f.start, name: L(f.name), kind: 'fast' }); });
    });
    items.sort((a, b) => a.jdn - b.jdn);
    const seen = {}, res = [];
    items.forEach((i) => { const k = i.jdn + i.name; if (!seen[k]) { seen[k] = 1; res.push(i); } });
    return res.slice(0, limit);
  }

  /* ==========================================================
     UI state
     ========================================================== */
  const TABS = ['calendar', 'converter', 'agenda', 'holidays', 'events', 'weather'];
  let tab = 'calendar';
  let selJDN = todayJDN();
  let viewMonth = monthOf(selJDN);
  let convSub = 'convert';
  const conv = { mode: 'eth', jdn: todayJDN(), ageMode: 'eth', ageJDN: todayJDN(), dmMode: 'eth', dmJDN: todayJDN(), dmOp: 1, dmY: 0, dmM: 0, dmD: 0 };
  let agSub = 'events';

  function monthOf(j) { const x = fromJDN(S.primary, j); return { y: x.y, m: x.m }; }

  /* ---------- toast & sheets ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function openSheet(opts) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap' + (opts.full ? ' full' : '') + (opts.plain ? ' plain' : '') + (opts.cls ? ' ' + opts.cls : '');
    wrap.innerHTML = '<div class="sheet-back"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><h2></h2><button class="x" aria-label="' + esc(t('close')) + '">✕</button></div><div class="sheet-body"></div></div>';
    $('h2', wrap).textContent = opts.title || '';
    if (opts.back) { const hd = $('.sheet-head', wrap), xb = $('.x', wrap); xb.textContent = '←'; xb.classList.add('back'); hd.insertBefore(xb, $('h2', wrap)); }
    const body = $('.sheet-body', wrap);
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    const close = () => closeSheet(wrap, opts.onClose);
    $('.sheet-back', wrap).onclick = close;
    $('.x', wrap).onclick = close;
    $('#sheetRoot').appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    wrap._close = close;
    return wrap;
  }
  function closeSheet(w, cb) {
    w.classList.remove('open');
    setTimeout(() => { w.remove(); if (cb) cb(); }, 230);
  }
  function chooseSheet(title, options, current, cb) {
    const body = document.createElement('div');
    body.innerHTML = '<div class="s-card">' + options.map((o) =>
      '<div class="choice" tabindex="0" data-v="' + esc(o.value) + '"><span>' + esc(o.label) + '</span>' + (String(o.value) === String(current) ? '<span class="tick">✓</span>' : '') + '</div>').join('') + '</div>';
    const sh = openSheet({ title: title, body: body });
    $$('.choice', body).forEach((c) => {
      const go = () => { sh._close(); cb(c.getAttribute('data-v')); };
      c.onclick = go;
      c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  /* ==========================================================
     Header & tabs
     ========================================================== */
  function renderHeader() {
    const j = todayJDN(), e = jdnToEth(j), g = jdnToGreg(j);
    const E = fmt(e.d) + '-' + fmt(e.m) + '-' + fmt(e.y), G = fmt(g.d) + '-' + fmt(g.m) + '-' + fmt(g.y);
    $('#hdrMain').textContent = S.primary === 'eth' ? E : G;
    $('#hdrSub').textContent = S.primary === 'eth' ? G : E;
  }
  function renderTabs() {
    $('#tabs').innerHTML = TABS.map((k) =>
      '<button class="tab' + (k === tab ? ' active' : '') + '" role="tab" data-tab="' + k + '">' + esc(t(k)) + '</button>').join('');
    const a = $('.tab.active');
    if (a && a.scrollIntoView) { const box = $('#tabs'); box.scrollLeft = a.offsetLeft - (box.clientWidth - a.clientWidth) / 2; }
  }
  function setTab(k) {
    tab = k;
    TABS.forEach((n) => { $('#v-' + n).hidden = n !== k; });
    renderTabs();
    renderView(k);
    window.scrollTo({ top: 0 });
  }
  function renderView(k) {
    ({ calendar: renderCalendar, converter: renderConverter, agenda: renderAgenda, holidays: renderHolidays,
       events: renderEventsTab, weather: renderWeather })[k]();
    updateFab();
  }
  function updateFab() {
    let f = $('#fab');
    if (tab === 'agenda') {
      if (!f) {
        f = document.createElement('button');
        f.id = 'fab'; f.className = 'fab'; f.textContent = '+'; f.setAttribute('aria-label', t('addEvent'));
        f.onclick = () => openAdd(agSub);
        document.body.appendChild(f);
      }
    } else if (f) f.remove();
  }

  /* ==========================================================
     Calendar view
     ========================================================== */
  const SVG_PREV = '<svg viewBox="0 0 24 24"><polyline points="15 4 7 12 15 20"/></svg>';
  const SVG_NEXT = '<svg viewBox="0 0 24 24"><polyline points="9 4 17 12 9 20"/></svg>';
  const SVG_SHARE = '<svg viewBox="0 0 24 24"><path d="M18 16.1c-.8 0-1.5.3-2 .8l-7.1-4.2c.1-.2.1-.5.1-.7s0-.5-.1-.7L16 7.2c.5.5 1.2.8 2 .8 1.7 0 3-1.3 3-3s-1.3-3-3-3-3 1.3-3 3c0 .2 0 .5.1.7L8 9.8C7.500 9.300 6.800 9 6 9c-1.700 0-3 1.300-3 3s1.300 3 3 3c.8 0 1.500-.3 2-.8l7.200 4.200c-.1.200-.1.400-.1.600 0 1.600 1.300 2.900 2.900 2.900s2.900-1.300 2.900-2.900-1.200-2.900-2.900-2.900z"/></svg>';

  function renderCalendar() {
    const el = $('#v-calendar'), p = S.primary, sec = p === 'eth' ? 'greg' : 'eth';
    const y = viewMonth.y, m = viewMonth.m;
    const firstJ = toJDN(p, { y: y, m: m, d: 1 }), len = monthLen(p, y, m);
    const lead = (weekday(firstJ) - S.weekStart + 7) % 7;
    const total = Math.ceil((lead + len) / 7) * 7;
    const today = todayJDN();

    let cells = '';
    for (let i = 0; i < total; i++) {
      const j = firstJ - lead + i, inM = i >= lead && i < lead + len;
      const a = fromJDN(p, j), b = fromJDN(sec, j);
      const evs = eventsOn(j);
      let dots = '';
      if (evs.some((e) => e.type === 'public')) dots += '<i class="dot red"></i>';

      cells += '<button class="cell' + (inM ? '' : ' out') + (j === today ? ' today' : '') + (j === selJDN ? ' sel' : '') + '" data-j="' + j + '">' +
        '<span class="sm">' + fmt(b.d) + '</span><span class="big">' + fmt(a.d) + '</span>' + (dots ? '<span class="dots">' + dots + '</span>' : '') + '</button>';
    }
    let dow = '';
    for (let i = 0; i < 7; i++) { const d = (S.weekStart + i) % 7; dow += '<div' + (d === 0 ? ' class="sun"' : '') + '>' + WD_SHORT[S.lang][d] + '</div>'; }

    el.innerHTML =
      '<div class="cal-head"><button class="nav" data-act="prev" aria-label="Previous">' + SVG_PREV + '</button>' +
      '<button class="cal-title" data-act="pickMonth">' + esc(monthName(p, m) + ' ' + fmt(y)) + '<i class="caret"></i></button>' +
      '<button class="nav" data-act="next" aria-label="Next">' + SVG_NEXT + '</button></div>' +
      '<div class="dow">' + dow + '</div><div class="grid" id="grid">' + cells + '</div>' +
      '<div id="detail"></div><div id="hscroll"></div>' +
      '<div class="up-head"><span>' + esc(t('comingUp')) + '</span><button data-act="seeAll">' + esc(t('seeAll')) + '</button></div>' +
      '<div class="card up-card" id="upcoming"></div>';
    renderDetail();
    renderHolidayStrip();
    renderUpcoming();
    bindSwipe($('#grid'));
  }
  function fastStartsOn(j) { return fastsForYear(jdnToEth(j).y).some((f) => f.start === j); }

  function renderDetail() {
    const j = selJDN, p = S.primary, sec = p === 'eth' ? 'greg' : 'eth';
    const a = fromJDN(p, j), evs = eventsOn(j), fast = fastOn(j);
    let h = '<div class="card day-card"><div class="day-top"><div class="day-num">' + fmt(a.d) + '</div>' +
      '<div class="day-info"><b>' + esc(monthName(p, a.m) + ' ' + fmt(a.y) + ' · ' + wdName(j)) + '</b><span>' + esc(dateLong(sec, j, true)) + '</span>' +
      (S.showHijri && hijriText(j) ? '<small>' + esc(t('hijri') + ': ' + hijriText(j)) + '</small>' : '') + '</div>' +
      '<button class="share-btn" data-act="share" aria-label="' + esc(t('share')) + '">' + SVG_SHARE + '</button></div>';
    if (fast) {
      const idx = j - fast.start + 1, tot = fast.end - fast.start + 1;
      h += '<div class="fast-row"><div class="fast-line"><span class="leaf">🍃</span><span>' + esc(L(fast.name)) + '</span><span class="spacer"></span>' +
        '<span class="cnt">' + fmt(idx) + ' <small>/ ' + fmt(tot) + '</small></span></div><div class="bar"><i style="width:' + (idx / tot * 100).toFixed(1) + '%"></i></div></div>';
    }
    h += '</div>';
    const hol = holidaysForYear(jdnToEth(j).y).filter((x) => x.jdn === j)[0];
    if (hol) h += '<div class="day-hero" style="background:' + (THEMES[hol.id] || THEMES.labour) + '"><span class="h-art">' + holidayPic(hol.id) + '</span><b>' + esc(L(hol)) + '</b></div>';
    h += '<div class="card ev-card">' + (evs.length ? evs.map((e) =>
      '<div class="ev"><span class="stripe' + (e.type === 'public' ? ' red' : '') + '"></span><div class="e-body"><div class="e-title">' + esc(e.title) + '</div><div class="e-sub">' + esc(e.sub) + '</div></div><div class="e-right">' + esc(e.right) + '</div></div>').join('')
      : '<div class="empty-line">' + esc(t('noEvents')) + '</div>') + '</div>';
    $('#detail').innerHTML = h;
  }
  function renderUpcoming() {
    const today = todayJDN(), ups = upcoming(3);
    $('#upcoming').innerHTML = ups.map((u) => {
      const n = u.jdn - today, e = jdnToEth(u.jdn), x = S.primary === 'eth' ? e : jdnToGreg(u.jdn);
      const sub = u.kind === 'public' ? t('publicHoliday') : '🍃 ' + t('fastBegins');
      return '<div class="ev"><span class="stripe' + (u.kind === 'public' ? ' red' : '') + '"></span><div class="e-body"><div class="e-title">' + esc(u.name) + '</div>' +
        '<div class="e-sub">' + esc(sub) + ' · <span class="' + (u.kind === 'public' ? 'in' : '') + '">' + esc(relText(n)) + '</span></div></div>' +
        '<div class="e-right"><b>' + fmt(x.d) + '</b>' + esc(monthName(S.primary, x.m)) + '</div></div>';
    }).join('');
  }

  function shiftMonth(dir) {
    const mode = S.primary, cnt = mode === 'eth' ? 13 : 12;
    let { y, m } = viewMonth; m += dir;
    if (m > cnt) { m = 1; y++; } else if (m < 1) { m = cnt; y--; }
    viewMonth = { y: y, m: m };
    renderCalendar();
  }
  function bindSwipe(el) {
    let x0 = null;
    el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 60) shiftMonth(dx < 0 ? 1 : -1);
    });
  }
  function goToJDN(j) {
    selJDN = j; viewMonth = monthOf(j);
    if (tab !== 'calendar') setTab('calendar'); else renderCalendar();
  }
  function shareSelected() {
    const j = selJDN;
    const txt = t('shareText') + ': ' + wdName(j) + ', ' + dateLong('eth', j, true) + ' | ' + dateLong('greg', j, true);
    const shares = LS.get('etcal.shares', []); shares.unshift({ text: txt, at: Date.now() }); LS.set('etcal.shares', shares.slice(0, 30));
    nativeShare({ title: t('shareText'), text: txt }, () => {
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast(t('copied')), () => toast(txt));
      else toast(txt);
    });
  }
  function openMonthPicker() {
    let j = selJDN;
    const body = document.createElement('div');
    body.innerHTML = '<div class="grab"></div><div class="mp-title">' + esc(t('selectMonthYear')) + '</div><div id="wheel"></div>' +
      '<div class="mp-foot"><button id="mpCancel">' + esc(t('cancel')) + '</button><button id="mpGo" class="ok">' + esc(t('ok')) + '</button></div>';
    const sh = openSheet({ title: '', body: body, plain: true });
    Wheel($('#wheel', body), S.primary, j, (v) => { j = v; }, { noDay: true });
    $('#mpCancel', body).onclick = () => sh._close();
    $('#mpGo', body).onclick = () => { sh._close(); viewMonth = monthOf(j); renderCalendar(); };
  }

  /* ==========================================================
     Wheel date picker (used by Converter / Age / Date Math)
     ========================================================== */
  const ROW = 52;
  function Wheel(host, mode, jdn, onChange, opts) {
    const keys = opts && opts.noDay ? ['m', 'y'] : ['m', 'd', 'y'];
    const rowH = opts && opts.noDay ? 40 : ROW;
    let cur = fromJDN(mode, jdn);
    host.classList.add('wheel');
    if (opts && opts.noDay) host.classList.add('two');
    host.innerHTML = '';
    const cols = {};
    keys.forEach((k) => {
      const c = document.createElement('div'); c.className = 'col'; c.dataset.k = k; host.appendChild(c); cols[k] = { el: c, items: [], idx: 0, timer: null };
    });
    function yearRange() { return mode === 'eth' ? [1892, 2100] : [1900, 2108]; }
    function fill(k) {
      let items = [];
      if (k === 'm') { const n = mode === 'eth' ? 13 : 12; for (let i = 1; i <= n; i++) items.push({ v: i, l: monthName(mode, i) }); }
      if (k === 'd') { const n = monthLen(mode, cur.y, cur.m); for (let i = 1; i <= n; i++) items.push({ v: i, l: fmt(i) }); }
      if (k === 'y') { const r = yearRange(); for (let i = r[0]; i <= r[1]; i++) items.push({ v: i, l: fmt(i) }); }
      const col = cols[k]; col.items = items;
      col.el.innerHTML = items.map((o, i) => '<div class="opt" data-i="' + i + '">' + esc(o.l) + '</div>').join('');
      const idx = Math.max(0, items.findIndex((o) => o.v === cur[k]));
      col.idx = idx; mark(k, idx);
      col.el.scrollTop = idx * rowH;
    }
    function mark(k, idx) {
      $$('.opt', cols[k].el).forEach((o, i) => { o.dataset.d = Math.min(3, Math.abs(i - idx)); });
    }
    function settle(k) {
      const col = cols[k];
      const idx = Math.max(0, Math.min(col.items.length - 1, Math.round(col.el.scrollTop / rowH)));
      col.el.scrollTo({ top: idx * rowH });
      const v = col.items[idx].v;
      if (cur[k] === v && col.idx === idx) return;
      col.idx = idx; cur[k] = v;
      if (k !== 'd') {
        const n = monthLen(mode, cur.y, cur.m);
        if (cur.d > n) cur.d = n;
        if (cols.d) fill('d');
      }
      emit();
    }
    function emit() { onChange(toJDN(mode, cur)); }
    keys.forEach((k) => {
      const col = cols[k];
      col.el.addEventListener('scroll', () => {
        const idx = Math.max(0, Math.min(col.items.length - 1, Math.round(col.el.scrollTop / rowH)));
        if (idx !== col.idx) { col.idx = idx; mark(k, idx); }
        clearTimeout(col.timer); col.timer = setTimeout(() => settle(k), 110);
      });
      col.el.addEventListener('click', (e) => {
        const o = e.target.closest('.opt'); if (o) col.el.scrollTo({ top: +o.dataset.i * rowH, behavior: 'smooth' });
      });
    });
    keys.forEach(fill);
    return {};
  }

  /* ==========================================================
     Converter view
     ========================================================== */
  function renderConverter() {
    const el = $('#v-converter');
    el.innerHTML = '<div class="conv"><div class="seg" id="convSeg">' +
      ['convert', 'age', 'dateMath'].map((k) => '<button data-sub="' + k + '" class="' + (k === convSub ? 'on' : '') + '">' + esc(t(k)) + '</button>').join('') + '</div><div id="convBody"></div></div>';
    $$('#convSeg button').forEach((b) => { b.onclick = () => { convSub = b.dataset.sub; renderConverter(); }; });
    ({ convert: drawConvert, age: drawAge, dateMath: drawDateMath })[convSub]($('#convBody'));
  }
  const modeSeg = (cur) => '<div class="seg small" id="modeSeg"><button data-m="eth" class="' + (cur === 'eth' ? 'on' : '') + '">' + esc(t('ethiopian')) + '</button><button data-m="greg" class="' + (cur === 'greg' ? 'on' : '') + '">' + esc(t('gregorian')) + '</button></div>';

  function drawConvert(body) {
    body.innerHTML = '<div class="card wheel-card"><span class="label">' + esc(t('selectDate')) + '</span>' + modeSeg(conv.mode) + '<div id="wheel"></div></div><div class="card result-card" id="convResult"></div>';
    $$('#modeSeg button').forEach((b) => { b.onclick = () => { conv.mode = b.dataset.m; drawConvert(body); }; });
    Wheel($('#wheel'), conv.mode, conv.jdn, (j) => { conv.jdn = j; showConvResult(); });
    showConvResult();
  }
  function showConvResult() {
    const other = conv.mode === 'eth' ? 'greg' : 'eth', j = conv.jdn, x = fromJDN(other, j);
    $('#convResult').innerHTML = '<div class="r-label">' + esc(t('result')) + '</div><div class="r-big">' + esc(wdName(j) + ', ' + monthName(other, x.m) + ' ' + fmt(x.d)) + ' <small>' + esc(fmt(x.y)) + '</small></div><hr><div class="r-line">' + esc(relText(j - todayJDN())) + '</div>';
  }

  function drawAge(body) {
    body.innerHTML = '<div class="card wheel-card"><span class="label">' + esc(t('birthDate')) + '</span>' + modeSeg(conv.ageMode) + '<div id="wheel"></div></div><div class="card result-card" id="ageResult"></div>';
    $$('#modeSeg button').forEach((b) => { b.onclick = () => { conv.ageMode = b.dataset.m; drawAge(body); }; });
    Wheel($('#wheel'), conv.ageMode, conv.ageJDN, (j) => { conv.ageJDN = j; showAge(); });
    showAge();
  }
  function showAge() {
    const mode = conv.ageMode, today = todayJDN(), el = $('#ageResult');
    if (conv.ageJDN > today) { el.innerHTML = '<div class="r-label">' + esc(t('result')) + '</div><div class="r-line" style="margin-top:10px">' + esc(t('futureDate')) + '</div>'; return; }
    const a = fromJDN(mode, conv.ageJDN), b = fromJDN(mode, today);
    let y = b.y - a.y, m = b.m - a.m, d = b.d - a.d;
    if (d < 0) { m--; d += mode === 'eth' ? 30 : gregLen(b.m === 1 ? b.y - 1 : b.y, b.m === 1 ? 12 : b.m - 1); }
    if (m < 0) { m += mode === 'eth' ? 13 : 12; y--; }
    let ny = b.y; let nb = toJDN(mode, { y: ny, m: a.m, d: Math.min(a.d, monthLen(mode, ny, a.m)) });
    if (nb < today) { ny++; nb = toJDN(mode, { y: ny, m: a.m, d: Math.min(a.d, monthLen(mode, ny, a.m)) }); }
    el.innerHTML = '<div class="r-label">' + esc(t('result')) + '</div><div class="r-big">' + esc(fmt(y) + ' ' + t('years')) + ' <small>' + esc(fmt(m) + ' ' + t('months') + ', ' + fmt(d) + ' ' + t('days')) + '</small></div><hr>' +
      '<div class="r-meta">' + esc(t('totalDays')) + ': <b>' + esc(fmt(today - conv.ageJDN)) + '</b></div>' +
      '<div class="r-meta">' + esc(t('nextBirthday')) + ': <b>' + esc(relText(nb - today)) + '</b> · ' + esc(wdName(nb) + ', ' + dateLong(mode, nb, true)) + '</div>';
  }

  function drawDateMath(body) {
    body.innerHTML = '<div class="card wheel-card"><span class="label">' + esc(t('startDate')) + '</span>' + modeSeg(conv.dmMode) + '<div id="wheel"></div></div>' +
      '<div class="card"><div class="seg small" id="opSeg"><button data-o="1" class="' + (conv.dmOp === 1 ? 'on' : '') + '">' + esc(t('add')) + '</button><button data-o="-1" class="' + (conv.dmOp === -1 ? 'on' : '') + '">' + esc(t('subtract')) + '</button></div>' +
      '<div class="dm-grid"><label class="field"><span>' + esc(t('years')) + '</span><input type="number" min="0" id="dmY" value="' + conv.dmY + '"></label>' +
      '<label class="field"><span>' + esc(t('months')) + '</span><input type="number" min="0" id="dmM" value="' + conv.dmM + '"></label>' +
      '<label class="field"><span>' + esc(t('days')) + '</span><input type="number" min="0" id="dmD" value="' + conv.dmD + '"></label></div></div>' +
      '<div class="card result-card" id="dmResult"></div>';
    $$('#modeSeg button').forEach((b) => { b.onclick = () => { conv.dmMode = b.dataset.m; drawDateMath(body); }; });
    $$('#opSeg button').forEach((b) => { b.onclick = () => { conv.dmOp = +b.dataset.o; $$('#opSeg button').forEach((x) => x.classList.toggle('on', x === b)); showDM(); }; });
    ['dmY', 'dmM', 'dmD'].forEach((id) => { $('#' + id).oninput = (e) => { conv[id] = Math.max(0, parseInt(e.target.value, 10) || 0); showDM(); }; });
    Wheel($('#wheel'), conv.dmMode, conv.dmJDN, (j) => { conv.dmJDN = j; showDM(); });
    showDM();
  }
  function showDM() {
    const mode = conv.dmMode, s = fromJDN(mode, conv.dmJDN), perYear = mode === 'eth' ? 13 : 12;
    const total = s.y * perYear + (s.m - 1) + conv.dmOp * (conv.dmY * perYear + conv.dmM);
    const y = Math.floor(total / perYear), m = (total % perYear + perYear) % perYear + 1;
    const d = Math.min(s.d, monthLen(mode, y, m));
    const j = toJDN(mode, { y: y, m: m, d: d }) + conv.dmOp * conv.dmD;
    const e = jdnToEth(j), g = jdnToGreg(j), first = mode === 'eth' ? 'eth' : 'greg', second = mode === 'eth' ? 'greg' : 'eth';
    const f = fromJDN(first, j), sc = fromJDN(second, j);
    $('#dmResult').innerHTML = '<div class="r-label">' + esc(t('resultDate')) + '</div><div class="r-big">' + esc(wdName(j) + ', ' + monthName(first, f.m) + ' ' + fmt(f.d)) + ' <small>' + esc(fmt(f.y)) + '</small></div><hr>' +
      '<div class="r-line">' + esc(monthName(second, sc.m) + ' ' + fmt(sc.d) + ', ' + fmt(sc.y)) + '</div><div class="r-meta">' + esc(relText(j - todayJDN())) + '</div>';
    void e; void g;
  }

  /* ==========================================================
     Agenda view
     ========================================================== */
  function renderAgenda() {
    const el = $('#v-agenda');
    const cnt = { events: AG.events.length, tasks: AG.tasks.length, notes: AG.notes.length };
    let list = '';
    if (agSub === 'events') {
      list = AG.events.slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).map((e) => {
        const j = isoToJDN(e.date);
        const extra = []; if (e.time) extra.push(clockText(e.time)); if (e.remindMin) extra.push(t('remIn', { n: String(e.remindMin) })); if (e.repeat && e.repeat !== 'none') extra.push(t('rep_' + e.repeat) || e.repeat); return '<div class="card item"><span class="stripe"></span><div class="i-body"><div class="i-title">' + esc(e.title) + '</div><div class="i-sub">' + esc(wdName(j) + ', ' + dateLong(S.primary, j, true) + (extra.length ? ' · ' + extra.join(' · ') : '')) + (e.note ? '\n' + esc(e.note) : '') + '</div></div><button class="del" data-del="events" data-id="' + e.id + '" aria-label="' + esc(t('delete')) + '">✕</button></div>';
      }).join('');
    } else if (agSub === 'tasks') {
      list = AG.tasks.map((k) =>
        '<div class="card item"><button class="chk' + (k.done ? ' on' : '') + '" data-chk="' + k.id + '" aria-label="done">' + (k.done ? '✓' : '') + '</button><div class="i-body"><div class="i-title' + (k.done ? ' done' : '') + '">' + esc(k.title) + '</div>' + (k.date ? '<div class="i-sub">' + esc(dateLong(S.primary, isoToJDN(k.date), true)) + '</div>' : '') + '</div><button class="del" data-del="tasks" data-id="' + k.id + '" aria-label="' + esc(t('delete')) + '">✕</button></div>').join('');
    } else {
      list = AG.notes.map((n) =>
        '<div class="card item"><span class="stripe"></span><div class="i-body"><div class="i-title">' + esc(n.title) + '</div>' + (n.text ? '<div class="i-sub">' + esc(n.text) + '</div>' : '') + '</div><button class="del" data-del="notes" data-id="' + n.id + '" aria-label="' + esc(t('delete')) + '">✕</button></div>').join('');
    }
    const emptyKey = { events: 'emptyEvents', tasks: 'emptyTasks', notes: 'emptyNotes' }[agSub];
    el.innerHTML = '<div class="agenda"><div class="seg">' +
      ['events', 'tasks', 'notes'].map((k) => '<button data-ag="' + k + '" class="' + (k === agSub ? 'on' : '') + '">' + esc(t(k)) + ' (' + fmt(cnt[k]) + ')</button>').join('') + '</div>' +
      (list || '<div class="agenda-empty">' + esc(t(emptyKey)) + '</div>') + '</div>';
  }
  function openAdd(kind) {
    const titleKey = { events: 'addEvent', tasks: 'addTask', notes: 'addNote' }[kind];
    const body = document.createElement('div');
    const remOpts = [
      ['0', t('remAtTime')],
      ['5', t('remMin', { n: '5' })],
      ['10', t('remMin', { n: '10' })],
      ['15', t('remMin', { n: '15' })],
      ['30', t('remMin', { n: '30' })],
      ['60', t('remHour', { n: '1' })],
      ['360', t('remHour', { n: '6' })],
      ['1440', t('remDay', { n: '1' })]
    ].map((o) => '<option value="' + o[0] + '">' + esc(o[1]) + '</option>').join('');
    const repOpts = [
      ['none', t('repNone')],
      ['daily', t('repDaily')],
      ['weekly', t('repWeekly')],
      ['monthly', t('repMonthly')]
    ].map((o) => '<option value="' + o[0] + '">' + esc(o[1]) + '</option>').join('');
    body.innerHTML = '<div class="form"><label class="field"><span>' + esc(t('title')) + '</span><input id="fTitle" type="text" maxlength="120" autocomplete="off"></label>' +
      (kind !== 'notes' ? '<label class="field"><span>' + esc(t('date')) + '</span><input id="fDate" type="date" value="' + jdnToISO(selJDN) + '"></label>' : '') +
      (kind === 'events' ? '<label class="field"><span>' + esc(t('time')) + '</span><input id="fTime" type="time"></label>' +
        '<label class="field"><span>' + esc(t('reminder')) + '</span><select id="fRem">' + remOpts + '</select></label>' +
        '<label class="field"><span>' + esc(t('repeat')) + '</span><select id="fRep">' + repOpts + '</select></label>' : '') +
      (kind !== 'tasks' ? '<label class="field"><span>' + esc(t('note')) + '</span><textarea id="fNote"></textarea></label>' : '') +
      '<div class="form-actions"><button class="btn ghost" id="fCancel">' + esc(t('cancel')) + '</button><button class="btn" id="fSave">' + esc(t('save')) + '</button></div></div>';
    const sh = openSheet({ title: t(titleKey), body: body });
    $('#fCancel', body).onclick = () => sh._close();
    $('#fSave', body).onclick = () => {
      const title = $('#fTitle', body).value.trim();
      if (!title) { $('#fTitle', body).focus(); return; }
      const id = String(Date.now());
      if (kind === 'events') {
        const rem = parseInt(($('#fRem', body) && $('#fRem', body).value) || '0', 10) || 0;
        const rep = (($('#fRep', body) && $('#fRep', body).value) || 'none');
        AG.events.push({
          id: id,
          title: title,
          date: $('#fDate', body).value || jdnToISO(selJDN),
          time: $('#fTime', body).value,
          note: $('#fNote', body).value.trim(),
          remindMin: rem,
          repeat: rep
        });
      }
      if (kind === 'tasks') AG.tasks.push({ id: id, title: title, date: $('#fDate', body).value, done: false });
      if (kind === 'notes') AG.notes.push({ id: id, title: title, text: $('#fNote', body).value.trim() });
      saveAG(); scheduleReminders(); sh._close(); agSub = kind;
      if (tab === 'agenda') renderAgenda(); else if (tab === 'calendar') renderCalendar();
    };
    setTimeout(() => $('#fTitle', body).focus(), 260);
  }

  /* ==========================================================
     Holidays & Events tabs
     ========================================================== */
  const SVG_GO = '<svg viewBox="0 0 24 24"><polyline points="9 4 17 12 9 20"/></svg>';

  /* ---------- Holiday artwork (inline SVG scenes) ---------- */
  function holidayArt(id) {
    const g = 'hg_' + id;
    const sky = (a, b, c) => '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset=".55" stop-color="' + b + '"/><stop offset="1" stop-color="' + c + '"/></linearGradient></defs><rect width="200" height="200" fill="url(#' + g + ')"/>';
    const circ = (x, y, r, c, o) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"' + (o ? ' opacity="' + o + '"' : '') + '/>';
    const rect = (x, y, w, h, c) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
    const hills = (c1, c2) => '<path d="M0 135 L35 105 L65 125 L105 85 L145 120 L200 98 V200 H0Z" fill="' + c1 + '" opacity=".85"/><path d="M0 165 Q50 135 100 160 T200 150 V200 H0Z" fill="' + c2 + '"/>';
    const person = (x, y, c) => circ(x, y - 8, 3, c) + '<path d="M' + (x - 4) + ' ' + (y + 10) + ' Q' + x + ' ' + (y - 6) + ' ' + (x + 4) + ' ' + (y + 10) + 'Z" fill="' + c + '"/>';
    const crowd = (n, y, cols) => { let o = ''; for (let i = 0; i < n; i++) o += person(8 + i * (184 / n), y + (i % 3) * 4, cols[i % cols.length]); return o; };
    const stars = (n) => { let o = ''; for (let i = 0; i < n; i++) o += circ((i * 37) % 200, 6 + (i * 53) % 85, i % 3 ? 0.9 : 1.4, '#fff', 0.85); return o; };
    const church = (x, y, c, glow) => rect(x - 22, y - 26, 44, 26, c) + '<path d="M' + (x - 24) + ' ' + (y - 26) + ' L' + x + ' ' + (y - 44) + ' L' + (x + 24) + ' ' + (y - 26) + 'Z" fill="' + c + '"/>' + rect(x - 1, y - 56, 2, 13, c) + rect(x - 4, y - 53, 8, 2, c) +
      '<path d="M' + (x - 5) + ' ' + y + ' L' + (x - 5) + ' ' + (y - 11) + ' Q' + x + ' ' + (y - 19) + ' ' + (x + 5) + ' ' + (y - 11) + ' L' + (x + 5) + ' ' + y + 'Z" fill="' + glow + '"/>';
    const mosque = (x, y, c, skyc) => {
      let o = '<path d="M' + (x - 26) + ' ' + y + ' L' + (x - 26) + ' ' + (y - 16) + ' Q' + (x - 26) + ' ' + (y - 52) + ' ' + x + ' ' + (y - 52) + ' Q' + (x + 26) + ' ' + (y - 52) + ' ' + (x + 26) + ' ' + (y - 16) + ' L' + (x + 26) + ' ' + y + 'Z" fill="' + c + '"/>';
      o += rect(x - 1, y - 62, 2, 11, c) + circ(x, y - 68, 5, '#f5c75a') + circ(x + 2, y - 69, 4.2, skyc);
      [-44, 44].forEach((d) => { o += rect(x + d - 4, y - 52, 8, 52, c) + '<path d="M' + (x + d - 5) + ' ' + (y - 52) + ' L' + (x + d) + ' ' + (y - 68) + ' L' + (x + d + 5) + ' ' + (y - 52) + 'Z" fill="' + c + '"/>' + circ(x + d, y - 32, 1.8, '#ffcf70'); });
      return o + rect(0, y, 200, 200 - y, c);
    };
    const flame = (x, y, s) => '<path d="M' + x + ' ' + (y - 80 * s) + ' Q' + (x + 32 * s) + ' ' + (y - 40 * s) + ' ' + (x + 26 * s) + ' ' + y + ' Q' + x + ' ' + (y + 20 * s) + ' ' + (x - 26 * s) + ' ' + y + ' Q' + (x - 32 * s) + ' ' + (y - 40 * s) + ' ' + x + ' ' + (y - 80 * s) + 'Z" fill="#ff7a1a"/>' +
      '<path d="M' + x + ' ' + (y - 48 * s) + ' Q' + (x + 16 * s) + ' ' + (y - 22 * s) + ' ' + (x + 12 * s) + ' ' + y + ' Q' + x + ' ' + (y + 10 * s) + ' ' + (x - 12 * s) + ' ' + y + ' Q' + (x - 16 * s) + ' ' + (y - 22 * s) + ' ' + x + ' ' + (y - 48 * s) + 'Z" fill="#ffd24a"/>';
    let b;
    switch (id) {
      case 'newyear': {
        let fl = ''; for (let i = 0; i < 16; i++) fl += circ(8 + i * 12.5, 172 + (i * 7) % 18, 2.8, '#ffd33d');
        b = sky('#f6b26b', '#b07a8c', '#35422b') + circ(135, 92, 24, '#ffe3a0') + hills('#6c6478', '#3b5a2c') + fl; break;
      }
      case 'meskel':
        b = sky('#1d1030', '#7a2a2a', '#e8832a') + circ(100, 130, 52, '#ff9a3a', 0.35) + flame(100, 150, 1) + stars(8) + crowd(14, 172, ['#150a12']); break;
      case 'peoples':
        b = sky('#8fb0c8', '#a8946a', '#3a3524') + hills('#6f7f66', '#3a4a2c') + crowd(12, 168, ['#e8423c', '#f2c230', '#2f9e5b', '#ffffff', '#3a7bd5']); break;
      case 'genna':
        b = sky('#0a1230', '#1d2450', '#5a4a30') + stars(22) + circ(150, 38, 12, '#f3e6b0') + circ(100, 150, 62, '#ffcf70', 0.18) + church(100, 176, '#11142a', '#ffcf70') + rect(0, 176, 200, 24, '#0b0e20'); break;
      case 'timket': {
        let pp = ''; for (let i = 0; i < 7; i++) { const x = 18 + i * 27; pp += person(x, 150, '#f4f1e6') + '<path d="M' + (x - 9) + ' 136 Q' + x + ' 120 ' + (x + 9) + ' 136Z" fill="#e0b050"/>'; }
        b = sky('#2c5a6a', '#1f7276', '#e0b050') + hills('#2d5a52', '#1b4d55') + rect(0, 160, 200, 40, '#1b5560') + '<ellipse cx="100" cy="182" rx="70" ry="6" fill="#e0b050" opacity=".35"/>' + pp; break;
      }
      case 'martyrs':
        b = sky('#151a28', '#2f3444', '#8a6a3a') + circ(145, 120, 44, '#ffb454', 0.22) + church(55, 182, '#0c0f18', '#ffb454') + rect(141, 128, 9, 46, '#f1e6c8') + '<path d="M145.500 106 Q154 118 145.500 128 Q137 118 145.500 106Z" fill="#ffb454"/><path d="M145.500 114 Q149 120 145.500 126 Q142 120 145.500 114Z" fill="#fff3c4"/>' + rect(0, 182, 200, 18, '#0c0f18'); break;
      case 'adwa':
        b = sky('#e0a850', '#9a7a3a', '#264a2a') + circ(100, 100, 30, '#ffe9a8', 0.85) + hills('#5a5a34', '#2f4a24') + rect(0, 182, 200, 6, '#2f9e44') + rect(0, 188, 200, 6, '#fcd116') + rect(0, 194, 200, 6, '#da121a'); break;
      case 'fitr':
        b = sky('#1a1830', '#4a3550', '#d89a3a') + stars(10) + mosque(100, 178, '#120f1e', '#2c2342') + rect(34, 40, 10, 16, '#ffb454') + rect(37, 34, 4, 6, '#ffb454') + circ(39, 48, 14, '#ffb454', 0.2); break;
      case 'adha':
        b = sky('#1f3350', '#5c4a48', '#d79a3d') + circ(150, 44, 14, '#ffe9a8') + stars(6) + mosque(88, 178, '#111826', '#3f4458'); break;
      case 'mawlid':
        b = sky('#1f2e24', '#5d5a2a', '#cfa84b') + stars(10) + mosque(100, 180, '#0f1a12', '#33402a'); break;
      case 'goodfriday':
        b = sky('#6b3a80', '#3d2a55', '#150f28') + '<path d="M0 160 Q100 120 200 160 V200 H0Z" fill="#0d0a1a"/>' + rect(98, 70, 4, 60, '#0d0a1a') + rect(86, 82, 28, 4, '#0d0a1a') + rect(58, 100, 3, 36, '#0d0a1a') + rect(52, 108, 15, 3, '#0d0a1a') + rect(140, 100, 3, 36, '#0d0a1a') + rect(134, 108, 15, 3, '#0d0a1a'); break;
      case 'labour':
        b = sky('#d9964a', '#8a7a38', '#364a24') + circ(150, 70, 20, '#ffe3a0') + '<path d="M0 130 Q100 108 200 130 V200H0Z" fill="#7c7a34"/><path d="M0 152 Q100 130 200 152 V200H0Z" fill="#5e6a2c"/><path d="M0 174 Q100 154 200 174 V200H0Z" fill="#3f5a24"/>' + person(60, 140, '#2a2a1a') + person(130, 162, '#2a2a1a'); break;
      case 'easter':
        b = sky('#f0b860', '#a08a52', '#2d4a2e') + circ(100, 112, 30, '#fff1b8', 0.9) + hills('#6a7a48', '#2d4a2e') + church(100, 176, '#1d2a1d', '#ffe08a'); break;
      case 'patriots': {
        let sk = ''; for (let i = 0; i < 9; i++) sk += rect(8 + i * 21, 128 + (i * 17) % 28, 16, 80, '#2a2d24');
        b = sky('#c08a40', '#6b6a58', '#2c4628') + sk + rect(38, 52, 2, 60, '#2a2d24') + rect(40, 52, 26, 5, '#2f9e44') + rect(40, 57, 26, 5, '#fcd116') + rect(40, 62, 26, 5, '#da121a'); break;
      }
      default: b = sky('#b9783a', '#7a6532', '#3a4a2a') + hills('#5a5a34', '#2f4a24');
    }
    return '<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + b + '</svg>';
  }

  // Real photos: drop images/<holiday-id>.jpg next to index.html. If a file is missing, the drawn scene is used.
  function holidayPic(id) {
    return holidayArt(id) + '<img class="h-photo" src="images/' + id + '.jpg" alt="" loading="lazy" onerror="this.style.display=\'none\'">';
  }
  function holidayCardHTML(h, attrs) {
    const e = jdnToEth(h.jdn), g = jdnToGreg(h.jdn), p = S.primary;
    const a = p === 'eth' ? e : g, gs = p === 'eth' ? g : e, sec = p === 'eth' ? 'greg' : 'eth';
    return '<button class="h-card" ' + attrs + ' style="background:' + (THEMES[h.id] || THEMES.labour) + '"><span class="h-art">' + holidayPic(h.id) + '</span>' +
      '<span class="hm">' + esc(monthName(p, a.m)) + '</span><span class="hd">' + fmt(a.d) + '</span><span class="hw">' + esc(wdName(h.jdn)) + '</span>' +
      '<span class="hn">' + esc(L(h)) + '</span><span class="hg">' + esc((isAm() ? monthName(sec, gs.m) : monthName(sec, gs.m).slice(0, 3)) + ' ' + fmt(gs.d) + ', ' + fmt(gs.y)) + (h.expected ? '<i>' + esc(t('expected')) + '</i>' : '') + '</span>' +
      '<span class="go">' + SVG_GO + '</span></button>';
  }
  function renderHolidays() {
    const list = holidaysForYear(jdnToEth(todayJDN()).y);
    $('#v-holidays').innerHTML = '<div class="h-grid">' + list.map((h, i) => holidayCardHTML(h, 'data-h="' + i + '"')).join('') + '</div>';
  }
  // Horizontally scrolling holiday pictures inside the Calendar tab
  function renderHolidayStrip() {
    const el = $('#hscroll'); if (!el) return;
    const today = todayJDN(), ey = jdnToEth(today).y;
    let list = [];
    [ey, ey + 1].forEach((y) => holidaysForYear(y).forEach((h) => { if (h.jdn >= today) list.push(h); }));
    list = list.slice(0, 10);
    el.innerHTML = list.length ? '<div class="up-head"><span>' + esc(t('holidays')) + '</span><button data-act="holidaysTab">' + esc(t('seeAll')) + '</button></div><div class="h-strip">' +
      list.map((h) => holidayCardHTML(h, 'data-hj="' + h.jdn + '" data-hid="' + h.id + '"')).join('') + '</div>' : '';
  }
  function openHolidayDetail(h) {
    const j = h.jdn, n = j - todayJDN();
    const body = document.createElement('div');
    const desc = isAm() ? (h.dAm || h.dEn) : (h.dEn || h.dAm);
    body.innerHTML = '<div class="detail-hero detail-hero-pro" style="background:' + (THEMES[h.id] || THEMES.labour) + '">' +
      holidayPic(h.id) +
      '<div class="detail-hero-fade"></div></div>' +
      '<div class="card detail-card-pro"><b class="detail-title">' + esc(L(h)) + '</b>' +
      '<div class="detail-p" style="margin:6px 0 2px">' + esc(wdName(j)) + '</div>' +
      '<div class="detail-p" style="margin-bottom:2px">' + esc(dateLong('eth', j, true)) + '<br>' + esc(dateLong('greg', j, true)) +
      (h.expected ? ' <span class="coral">(' + esc(t('expected')) + ')</span>' : '') + '</div>' +
      '<div class="coral" style="font-weight:700;margin-top:6px">' + esc(relText(n)) + '</div></div>' +
      '<div class="card detail-desc-pro"><p class="detail-p" style="margin:0;line-height:1.65">' + esc(desc) + '</p></div>';
    openSheet({ title: L(h), body: body });
  }
  /* ---------- Events tab: Orthodox monthly days & Muslim (Hijri) months ---------- */
  const HIJRI_MONTHS = {
    en: ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhu al-Qadah', 'Dhu al-Hijjah'],
    am: ['ሙሐረም', 'ሰፈር', 'ረቢዑል አወል', 'ረቢዑል አኺር', 'ጀማደል ኡላ', 'ጀማደል አኺር', 'ረጀብ', 'ሻዕባን', 'ረመዳን', 'ሸዋል', 'ዙልቂዕዳ', 'ዙልሒጃ']
  };
  // Important Islamic days: [Hijri month, day]
  const HIJRI_DAYS = [
    { m: 1, d: 1, en: 'Islamic New Year', am: 'የሂጅራ አዲስ ዓመት' },
    { m: 1, d: 10, en: 'Day of Ashura', am: 'የዓሹራ ቀን' },
    { m: 3, d: 12, en: 'Mawlid (Birth of the Prophet)', am: 'መውሊድ (የነቢዩ ልደት)' },
    { m: 7, d: 27, en: "Isra and Mi'raj", am: 'ኢስራእ ወል ሚዕራጅ' },
    { m: 8, d: 15, en: "Mid-Sha'ban", am: 'የሻዕባን አጋማሽ' },
    { m: 9, d: 1, en: 'Ramadan fasting begins', am: 'የረመዳን ጾም ይጀምራል' },
    { m: 9, d: 27, en: 'Laylat al-Qadr (expected)', am: 'ለይለቱል ቀድር (ይጠበቃል)' },
    { m: 10, d: 1, en: 'Eid al-Fitr', am: 'ኢድ አል ፊጥር' },
    { m: 12, d: 9, en: 'Day of Arafah', am: 'የዓረፋ ቀን' },
    { m: 12, d: 10, en: 'Eid al-Adha (Arefa)', am: 'ኢድ አል አድሐ (አረፋ)' }
  ];
  // Fallback when the phone has no Umm al-Qura calendar: tabular Islamic calendar
  function tabularHijri(j) {
    let l = j - 1948440 + 10632;
    const n = Math.floor((l - 1) / 10631);
    l = l - 10631 * n + 354;
    const jj = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
    l = l - Math.floor((30 - jj) / 15) * Math.floor((17719 * jj) / 50) - Math.floor(jj / 16) * Math.floor((15238 * jj) / 43) + 29;
    const m = Math.floor((24 * l) / 709);
    return { year: 30 * n + jj - 30, month: m, day: l - Math.floor((709 * m) / 24) };
  }
  function hijriAt(j) {
    const h = hijriOf(j);
    return (h && h.year && h.month && h.day) ? h : tabularHijri(j + (S.hijriAdj || 0));
  }
  HIJRI_MONTHS.om = HIJRI_MONTHS.en; HIJRI_MONTHS.ti = HIJRI_MONTHS.am;
  const hijriMonthName = (m) => (HIJRI_MONTHS[S.lang] || HIJRI_MONTHS.en)[m - 1];
  const _hym = {};
  // The 12 months of Hijri year hy: [{ m, start, end }] as JDNs
  function hijriYearMonths(hy) {
    if (_hym[hy]) return _hym[hy];
    const today = todayJDN(), ht = hijriAt(today);
    const begin = today + Math.round((hy - ht.year) * 354.37 - ((ht.month - 1) * 29.53 + ht.day)) - 8;
    const starts = {};
    let next = null;
    for (let j = begin; j < begin + 400; j++) {
      const h = hijriAt(j);
      if (h.day !== 1) continue;
      if (h.year === hy && !starts[h.month]) starts[h.month] = j;
      if (h.year === hy + 1 && h.month === 1) { next = j; break; }
    }
    const out = [];
    for (let m = 1; m <= 12; m++) {
      if (!starts[m]) continue;
      const end = (starts[m + 1] || (m === 12 ? next : null) || starts[m] + 29) - 1;
      out.push({ m: m, start: starts[m], end: end });
    }
    return (_hym[hy] = out);
  }
  function ethShort(j) { return dateLong('eth', j, true); }

  let evSub = LS.get('etcal.evSub', 'orth') === 'islam' ? 'islam' : 'orth';
  function renderEventsTab() {
    const today = todayJDN(), te = jdnToEth(today);
    let html = '<div class="list-pad ev-page"><div class="seg ev-seg">' +
      '<button data-evsub="orth" class="' + (evSub === 'orth' ? 'on' : '') + '">' + esc(t('evOrthodox')) + '</button>' +
      '<button data-evsub="islam" class="' + (evSub === 'islam' ? 'on' : '') + '">' + esc(t('evMuslim')) + '</button></div>';
    if (evSub === 'orth') {
      html += '<p class="ev-note">' + esc(t('evOrthSub')) + '</p><div class="ev-list">';
      for (let d = 1; d <= 30; d++) {
        html += '<button type="button" class="ev-row' + (d === te.d && te.m < 13 ? ' cur' : '') + '" data-orth="' + d + '">' +
          '<span class="ev-num">' + fmt(d) + '</span><span class="ev-txt"><b>' + esc(L(ORTH_MONTHLY[d])) + '</b></span><span class="ev-chev">›</span></button>';
      }
      html += '</div>';
    } else {
      const h = hijriAt(today), months = hijriYearMonths(h.year);
      html += '<p class="ev-note">' + esc(t('evTodayHijri')) + ': <b class="ev-strong">' + fmt(h.day) + ' ' + esc(hijriMonthName(h.month)) + ' ' + fmt(h.year) + '</b></p>' +
        '<p class="ev-note">' + esc(t('evHijriYear')) + ' · ' + fmt(h.year) + '</p><div class="ev-list">';
      months.forEach((mo) => {
        html += '<button type="button" class="ev-row' + (mo.m === h.month ? ' cur' : '') + '" data-hm="' + mo.m + '" data-hy="' + h.year + '">' +
          '<span class="ev-num">' + fmt(mo.m) + '</span><span class="ev-txt"><b>' + esc(hijriMonthName(mo.m)) + '</b></span><span class="ev-chev">›</span></button>';
      });
      html += '</div><p class="ev-note small">' + esc(t('evMoonNote')) + '</p>';
    }
    $('#v-events').innerHTML = html + '</div>';
    $('#v-events').onclick = (event) => {
      const sb = event.target.closest('[data-evsub]');
      if (sb) { evSub = sb.dataset.evsub; LS.set('etcal.evSub', evSub); renderEventsTab(); return; }
      const o = event.target.closest('[data-orth]');
      if (o) { openOrthDay(Number(o.dataset.orth)); return; }
      const hm = event.target.closest('[data-hm]');
      if (hm) openHijriMonth(Number(hm.dataset.hy), Number(hm.dataset.hm));
    };
    const cur = $('#v-events .ev-row.cur');
    if (cur && evSub === 'orth' && cur.scrollIntoView && te.d > 6) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 30);
  }
  function dateBlock(j) {
    const n = j - todayJDN();
    return '<div class="ev-date"><b>' + esc(wdName(j)) + ', ' + esc(dateLong('eth', j, true)) + '</b><small>' + esc(dateLong('greg', j, true)) + ' · ' + esc(relText(n)) + '</small></div>';
  }
  function goDateButton(j) { return '<button class="ev-go" data-goj="' + j + '">' + esc(t('evShowCal')) + '</button>'; }
  function wireGo(sh) {
    $('.sheet-body', sh).addEventListener('click', (e) => {
      const b = e.target.closest('[data-goj]');
      if (!b) return;
      const j = Number(b.dataset.goj);
      sh._close(); setTimeout(() => goToJDN(j), 240);
    });
  }
  function openOrthDay(d) {
    const today = todayJDN(), te = jdnToEth(today), next = [];
    let y = te.y, m = te.m;
    if (m === 13 || te.d > d) { m++; if (m > 12) { m = 1; y++; } }
    while (next.length < 4) { next.push(ethToJDN(y, m, d)); m++; if (m > 12) { m = 1; y++; } }
    const names = L(ORTH_MONTHLY[d]).split(/[፣,]\s*/).filter(Boolean);
    let yearly = '';
    (ORTH_YEARLY[d] || []).forEach((md) => {
      let j = ethToJDN(te.y, md[0], md[1]); if (j < today) j = ethToJDN(te.y + 1, md[0], md[1]);
      yearly += '<div class="ev-sub-row">' + dateBlock(j) + goDateButton(j) + '</div>';
    });
    const body = '<div class="card ev-hero"><span class="ev-big">' + fmt(d) + '</span><div><b>' + esc(t('evEveryMonth', { n: fmt(d) })) + '</b>' +
      '<small>' + esc(t('evOrthodox')) + '</small></div></div>' +
      '<div class="s-sec">' + esc(t('evCommemorated')) + '</div><div class="card ev-names">' + names.map((n) => '<div>✝ ' + esc(n) + '</div>').join('') + '</div>' +
      (yearly ? '<div class="s-sec">' + esc(t('evYearly')) + '</div><div class="card">' + yearly + '</div>' : '') +
      '<div class="s-sec">' + esc(t('evNextDates')) + '</div><div class="card">' + next.map((j) => '<div class="ev-sub-row">' + dateBlock(j) + goDateButton(j) + '</div>').join('') + '</div>';
    wireGo(openSheet({ title: t('evDayN', { n: fmt(d) }), body: body }));
  }
  function openHijriMonth(hy, m) {
    const mo = hijriYearMonths(hy).filter((x) => x.m === m)[0];
    if (!mo) return;
    const days = HIJRI_DAYS.filter((x) => x.m === m);
    const len = mo.end - mo.start + 1;
    const body = '<div class="card ev-hero"><span class="ev-big">' + fmt(m) + '</span><div><b>' + esc(hijriMonthName(m) + ' ' + hy) + '</b>' +
      '<small>' + esc(t('evDaysLong', { n: fmt(len) })) + '</small></div></div>' +
      '<div class="s-sec">' + esc(t('evStarts')) + '</div><div class="card"><div class="ev-sub-row">' + dateBlock(mo.start) + goDateButton(mo.start) + '</div></div>' +
      '<div class="s-sec">' + esc(t('evEnds')) + '</div><div class="card"><div class="ev-sub-row">' + dateBlock(mo.end) + goDateButton(mo.end) + '</div></div>' +
      (days.length ? '<div class="s-sec">' + esc(t('evImportant')) + '</div><div class="card">' + days.map((x) => {
        const j = mo.start + x.d - 1;
        return '<div class="ev-sub-row"><div class="ev-date"><b>☪ ' + esc(L(x)) + '</b><small>' + fmt(x.d) + ' ' + esc(hijriMonthName(m)) + ' · ' + esc(wdName(j) + ', ' + dateLong('eth', j, true)) + ' · ' + esc(dateLong('greg', j, true)) + '</small></div>' + goDateButton(j) + '</div>';
      }).join('') + '</div>' : '') +
      '<p class="ev-note small">' + esc(t('evMoonNote')) + '</p>';
    wireGo(openSheet({ title: hijriMonthName(m), body: body }));
  }

  /* ==========================================================
     Weather (Open-Meteo, no key needed)
     ========================================================== */
  const CITIES = [
    { id: 'addis', en: 'Addis Ababa', am: 'አዲስ አበባ', lat: 9.03, lon: 38.74 },
    { id: 'dire', en: 'Dire Dawa', am: 'ድሬዳዋ', lat: 9.6, lon: 41.86 },
    { id: 'bahir', en: 'Bahir Dar', am: 'ባሕር ዳር', lat: 11.59, lon: 37.39 },
    { id: 'hawassa', en: 'Hawassa', am: 'ሐዋሳ', lat: 7.06, lon: 38.48 },
    { id: 'mekelle', en: 'Mekelle', am: 'መቀሌ', lat: 13.49, lon: 39.47 },
    { id: 'gondar', en: 'Gondar', am: 'ጎንደር', lat: 12.6, lon: 37.47 },
    { id: 'adama', en: 'Adama', am: 'አዳማ', lat: 8.54, lon: 39.27 },
    { id: 'jimma', en: 'Jimma', am: 'ጅማ', lat: 7.67, lon: 36.83 },
    { id: 'harar', en: 'Harar', am: 'ሐረር', lat: 9.31, lon: 42.12 },
    { id: 'lalibela', en: 'Lalibela', am: 'ላሊበላ', lat: 12.03, lon: 39.04 }
  ];
  const WX = {
    en: { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 51: 'Drizzle', 61: 'Rain', 71: 'Snow', 80: 'Rain showers', 95: 'Thunderstorm' },
    am: { 0: 'ጠራ ሰማይ', 1: 'አብዛኛው ጠራ', 2: 'ከፊል ደመናማ', 3: 'ደመናማ', 45: 'ጭጋግ', 51: 'ጠል', 61: 'ዝናብ', 71: 'በረዶ', 80: 'ካፊያ', 95: 'ነጎድጓድ' }
  };
  function wxKey(c) { if (c === 0) return 0; if (c === 1) return 1; if (c === 2) return 2; if (c === 3) return 3; if (c <= 48) return 45; if (c <= 57) return 51; if (c <= 67) return 61; if (c <= 77) return 71; if (c <= 82) return 80; return 95; }
  const WX_ICON = { 0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 51: '🌦️', 61: '🌧️', 71: '❄️', 80: '🌧️', 95: '⛈️' };
  const wxIcon = (c) => WX_ICON[wxKey(c)];
  const wxCache = {}, wxPending = {};
  const curCity = () => CITIES.find((c) => c.id === S.weatherCity) || CITIES[0];
  /* Fetch (and cache for 15 min) the forecast for a city. */
  function fetchWx(city) {
    const cached = wxCache[city.id];
    if (cached && Date.now() - cached.at < 15 * 60 * 1000) return Promise.resolve(cached.data);
    if (wxPending[city.id]) return wxPending[city.id];
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + city.lat + '&longitude=' + city.lon +
      '&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=auto';
    wxPending[city.id] = fetch(url).then((r) => { if (!r.ok) throw new Error('bad'); return r.json(); }).then((data) => {
      wxCache[city.id] = { at: Date.now(), data: data };
      LS.set('etcal.wx', { id: city.id, at: Date.now(), data: data });
      return data;
    }).finally(() => { delete wxPending[city.id]; });
    return wxPending[city.id];
  }
  (function restoreWx() {           // keep last forecast so day cells show weather offline too
    const saved = LS.get('etcal.wx', null);
    if (saved && saved.data && saved.id) wxCache[saved.id] = { at: 0, data: saved.data };
  })();

  /* Small weather badge for a calendar day cell (next 7 days only). */
  function cellWx(j) {
    /* Weather badges on day cells removed — weather tab still works */
    return '';
  }
  /* Load forecast in the background and redraw the month grid when it arrives. */
  let wxCalTried = 0;
  function ensureCalWx() {
    const c = wxCache[curCity().id];
    if (c && Date.now() - c.at < 15 * 60 * 1000) return;
    if (Date.now() - wxCalTried < 60 * 1000) return;
    wxCalTried = Date.now();
    fetchWx(curCity()).then(() => { if (tab === 'calendar') renderCalendar(); }).catch(() => { /* offline: keep cached */ });
  }

  function renderWeather() {
    const el = $('#v-weather'), city = curCity();
    const cached = wxCache[city.id];
    if (cached) drawWeather(city, cached.data);
    else el.innerHTML = '<div class="center-msg">' + esc(t('loading')) + '</div>';
    if (cached && Date.now() - cached.at < 15 * 60 * 1000) return;
    fetchWx(city).then((data) => { if (tab === 'weather') drawWeather(city, data); }).catch(() => {
      if (tab !== 'weather' || cached) return;
      el.innerHTML = '<div class="center-msg">' + esc(t('offline')) + '<br><button class="btn" id="wxRetry">' + esc(t('retry')) + '</button></div>';
      $('#wxRetry').onclick = renderWeather;
    });
  }
  function drawWeather(city, d) {
    const cur = d.current, code = cur.weather_code, key = wxKey(code);
    const hrs = d.hourly, startIdx = Math.max(0, hrs.time.findIndex((x) => x >= cur.time));
    let hours = '';
    for (let i = 0; i < 24 && startIdx + i < hrs.time.length; i++) {
      const k = startIdx + i, cp = clockParts(Number(hrs.time[k].slice(11, 13)), 0), hh = esc(cp.time.replace(':00', '')) + '<small class="hr-part">' + esc(cp.part) + '</small>';
      hours += '<div class="hour"><span>' + (i === 0 ? esc(t('now')) : hh) + '</span><span class="ic">' + wxIcon(hrs.weather_code[k]) + '</span><b>' + Math.round(hrs.temperature_2m[k]) + '°</b></div>';
    }
    const days = d.daily; let rows = '';
    const lo = Math.min.apply(null, days.temperature_2m_min), hi = Math.max.apply(null, days.temperature_2m_max), span = Math.max(1, hi - lo);
    days.time.forEach((ds, i) => {
      const p = ds.split('-').map(Number), wd = new Date(p[0], p[1] - 1, p[2]).getDay();
      const pr = days.precipitation_probability_max ? days.precipitation_probability_max[i] : 0;
      const mn = days.temperature_2m_min[i], mx = days.temperature_2m_max[i];
      const left = ((mn - lo) / span * 100).toFixed(0), width = Math.max(8, (mx - mn) / span * 100).toFixed(0);
      rows += '<div class="dayrow"><b>' + esc(i === 0 ? t('today') : (isAm() ? WD_LONG[S.lang][wd] : WD_LONG[S.lang][wd].slice(0, 3))) + '</b><span class="ic">' + wxIcon(days.weather_code[i]) + '</span>' +
        '<span class="pr">' + (pr > 0 ? '💧' + pr + '%' : '') + '</span>' +
        '<span class="lo">' + Math.round(mn) + '°</span><span class="bar"><i style="left:' + left + '%;width:' + width + '%"></i></span><span class="hi">' + Math.round(mx) + '°</span></div>';
    });
    $('#v-weather').innerHTML =
      '<div class="wx-hero">' +
        '<div class="wx-top"><button class="city-pill" id="cityBtn"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>' + esc(L(city)) + ' <span class="cv">⌄</span></button></div>' +
        '<div class="wx-main"><div class="wx-icon">' + WX_ICON[key] + '</div>' +
          '<div class="wx-now"><div class="wx-temp">' + fmt(Math.round(cur.temperature_2m)) + '<sup>°C</sup></div><div class="wx-desc">' + esc(WX[S.lang][key]) + '</div></div>' +
          '<div class="wx-meta"><span>' + esc(t('feelsLike')) + ' ' + Math.round(cur.apparent_temperature) + '°</span><span>↑ ' + Math.round(days.temperature_2m_max[0]) + '°  ↓ ' + Math.round(days.temperature_2m_min[0]) + '°</span></div>' +
        '</div></div>' +
      '<div class="wx-cards"><div class="card"><h4>' + esc(t('hourly')) + '</h4><div class="hours">' + hours + '</div></div><div class="card"><h4>' + esc(t('forecast7')) + '</h4>' + rows + '</div></div>';
    $('#cityBtn').onclick = () => chooseSheet(t('city'), CITIES.map((c) => ({ value: c.id, label: L(c) })), S.weatherCity, (v) => { S.weatherCity = v; saveS(); wxCalTried = 0; renderWeather(); });
  }

  /* ==========================================================
     News (live Amharic headlines) & Football (leagues)
     ========================================================== */
  /* News sources. type 'rss' = RSS/Atom feed, 'tg' = public Telegram channel (t.me/s/NAME).
     Add or remove sources here. A source that fails is skipped. */
  const NEWS_SOURCES = [
    { name: 'BBC Amharic', type: 'rss', url: 'https://feeds.bbci.co.uk/amharic/rss.xml' },
    { name: 'Tikvah Ethiopia', type: 'tg', url: 'https://t.me/s/tikvahethiopia' },
    { name: 'Fana TV', type: 'rss', url: 'https://www.fanabc.com/feed/' },
    { name: 'DW Amharic', type: 'rss', url: 'https://rss.dw.com/rdf/rss-amh-all' },
    { name: 'Ethiopian Reporter', type: 'rss', url: 'https://www.ethiopianreporter.com/feed/' }
  ];
  const NEWS_TTL = 15 * 60 * 1000;   // refresh after 15 minutes

  /* Download text from another website.
     1) Android app: native download (no browser limits)  2) direct  3) public CORS helpers */
  let fetchSeq = 0;
  const fetchCbs = {};
  window.__etcalFetchDone = function (id, ok, text) {
    const cb = fetchCbs[id]; if (!cb) return; delete fetchCbs[id]; cb(ok, text);
  };
  function fetchText(url, minLen, validate) {
    const min = minLen === undefined ? 200 : minLen;
    if (S.proxyBase && url.indexOf(S.proxyBase) !== 0 && !/api\.sofascore/.test(url)) {
      // your own server first, the free public proxies only if it fails
      return fetchText(S.proxyBase + '/fetch?url=' + encodeURIComponent(url), min, validate).catch(() => { const keep = S.proxyBase; S.proxyBase = ''; const r = fetchText(url, min, validate); S.proxyBase = keep; return r; });
    }
    if (hasBridge('fetchText')) {
      return new Promise((resolve, reject) => {
        const id = 'f' + (++fetchSeq);
        const timer = setTimeout(() => { delete fetchCbs[id]; reject(new Error('timeout')); }, 20000);
        fetchCbs[id] = (ok, text) => { clearTimeout(timer); ok ? resolve(text) : reject(new Error('net')); };
        try { BRIDGE.fetchText(id, url); } catch (e) { clearTimeout(timer); delete fetchCbs[id]; reject(e); }
      });
    }
    const e = encodeURIComponent(url);
    const ok = (txt) => { if (!txt || txt.length < min) throw new Error('empty'); if (validate) validate(txt); return txt; };
    return firstOk([
      getText(url, 12000).then(ok),
      getText('https://api.allorigins.win/get?url=' + e, 15000).then((t) => ok(JSON.parse(t).contents)),
      getText('https://api.codetabs.com/v1/proxy?quest=' + e, 15000).then(ok),
      getText('https://corsproxy.io/?url=' + e, 15000).then(ok)
    ]);
  }

  const stripHtml = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  function firstImg(html) { const m = /<img[^>]+src=["']([^"']+)["']/i.exec(html || ''); return m ? m[1] : ''; }

  function parseFeed(xmlText, src) {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) return [];
    let nodes = Array.from(doc.getElementsByTagName('item'));
    const atom = !nodes.length;
    if (atom) nodes = Array.from(doc.getElementsByTagName('entry'));
    const txt = (el, tag) => { const n = el.getElementsByTagName(tag)[0]; return n ? n.textContent.trim() : ''; };
    return nodes.slice(0, 25).map((it) => {
      let link = txt(it, 'link');
      if (atom || !link) { const l = it.getElementsByTagName('link')[0]; if (l && l.getAttribute('href')) link = l.getAttribute('href'); }
      const date = txt(it, 'pubDate') || txt(it, 'dc:date') || txt(it, 'published') || txt(it, 'updated');
      let img = '';
      ['media:thumbnail', 'media:content', 'enclosure'].some((tag) => {
        const n = it.getElementsByTagName(tag)[0];
        if (n && n.getAttribute('url') && (tag !== 'enclosure' || /image/.test(n.getAttribute('type') || 'image'))) { img = n.getAttribute('url'); return true; }
        return false;
      });
      if (!img) img = firstImg(txt(it, 'content:encoded')) || firstImg(txt(it, 'description'));
      return { title: stripHtml(txt(it, 'title')), link: link, img: img, time: Date.parse(date) || 0, src: src.name };
    }).filter((x) => x.title && x.link);
  }

  function parseTelegram(html, src) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('.tgme_widget_message')).map((m) => {
      const textEl = m.querySelector('.tgme_widget_message_text');
      if (!textEl) return null;
      const text = (textEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 12) return null;
      const linkEl = m.querySelector('.tgme_widget_message_date');
      const timeEl = m.querySelector('time[datetime]');
      const ph = m.querySelector('.tgme_widget_message_photo_wrap, .tgme_widget_message_video_thumb, .link_preview_image');
      const bg = ph ? /url\(['"]?([^'")]+)/.exec(ph.getAttribute('style') || '') : null;
      return {
        title: text.length > 160 ? text.slice(0, 157) + '…' : text,
        link: linkEl ? linkEl.getAttribute('href') : src.url.replace('/s/', '/'),
        img: bg ? bg[1] : '', time: timeEl ? Date.parse(timeEl.getAttribute('datetime')) || 0 : 0, src: src.name
      };
    }).filter(Boolean).reverse().slice(0, 20);
  }

  /* first promise that succeeds wins (like Promise.any, works on older phones) */
  function firstOk(promises) {
    return new Promise((resolve, reject) => {
      let left = promises.length; if (!left) reject(new Error('none'));
      promises.forEach((p) => p.then(resolve, () => { if (--left === 0) reject(new Error('all failed')); }));
    });
  }
  function getText(u, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), ms || 15000);
    return fetch(u, ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' })
      .then((r) => { clearTimeout(timer); if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .catch((e) => { clearTimeout(timer); throw e; });
  }
  const nonEmpty = (items) => { if (!items || !items.length) throw new Error('empty'); return items; };

  /* rss2json gives ready JSON for RSS feeds (works in browsers and preview apps) */
  function viaRss2json(src) {
    return getText('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(src.url)).then((txt) => {
      const j = JSON.parse(txt); if (j.status !== 'ok') throw new Error('rss2json');
      return (j.items || []).slice(0, 25).map((it) => ({
        title: stripHtml(it.title), link: it.link,
        img: it.thumbnail || (it.enclosure && /image/.test(it.enclosure.type || 'image') ? it.enclosure.link : '') || firstImg(it.content) || firstImg(it.description),
        time: Date.parse((it.pubDate || '').replace(' ', 'T') + 'Z') || Date.parse(it.pubDate) || 0, src: src.name
      })).filter((x) => x.title && x.link);
    });
  }

  /* Get one source's headlines, trying several routes at the same time */
  function getSource(src) {
    const parse = (txt) => nonEmpty(src.type === 'tg' ? parseTelegram(txt, src) : parseFeed(txt, src));
    if (hasBridge('fetchText')) return fetchText(src.url).then(parse);       // Android app: direct, reliable
    const e = encodeURIComponent(src.url);
    const routes = [
      getText(src.url).then(parse),                                                     // works if the site allows it
      getText('https://api.allorigins.win/get?url=' + e).then((t) => parse(JSON.parse(t).contents || '')),
      getText('https://api.codetabs.com/v1/proxy?quest=' + e).then(parse),
      getText('https://corsproxy.io/?url=' + e).then(parse)
    ];
    if (src.type === 'rss') routes.push(viaRss2json(src).then(nonEmpty));
    return firstOk(routes);
  }

  function mergeNews(lists) {
    const seen = {};
    return [].concat.apply([], lists)
      .filter((x) => { const k = x.title.slice(0, 60); if (seen[k]) return false; seen[k] = 1; return true; })
      .sort((a, b) => b.time - a.time).slice(0, 80);
  }
  /* onPart(data) is called every time one more source arrives, so news appears fast */
  function loadNews(force, onPart) {
    const cached = LS.get('etcal.news', null);
    if (!force && cached && Date.now() - cached.at < NEWS_TTL) return Promise.resolve(cached);
    const got = [];
    return Promise.all(NEWS_SOURCES.map((src) => getSource(src).then((items) => {
      got.push(items);
      if (onPart) onPart({ at: Date.now(), items: mergeNews(got) });
    }).catch(() => { /* this source is down right now */ }))).then(() => {
      const items = mergeNews(got);
      if (!items.length) { if (cached) return cached; throw new Error('no news'); }
      const data = { at: Date.now(), items: items };
      LS.set('etcal.news', data);
      return data;
    });
  }

  function ago(ms) {
    const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
    const am = isAm();
    if (m < 60) return am ? 'ከ' + m + ' ደቂቃ በፊት' : m + ' min ago';
    const h = Math.round(m / 60);
    if (h < 24) return am ? 'ከ' + h + ' ሰዓት በፊት' : h + 'h ago';
    const d = Math.round(h / 24);
    return am ? 'ከ' + d + ' ቀን በፊት' : d + 'd ago';
  }

  let newsBusy = false;
  function renderNews(force) {
    const el = $('#v-news');
    const cached = LS.get('etcal.news', null);
    if (cached && cached.items) drawNews(cached);
    else el.innerHTML = '<div class="news-wrap"><div class="news-upd">' + esc(t('loading')) + '</div>' + '<div class="news-card skel"><span class="n-img"></span><div class="n-body"><i></i><i></i><i></i></div></div>'.repeat(5) + '</div>';
    if (newsBusy) return;
    if (!force && cached && Date.now() - cached.at < NEWS_TTL) return;
    newsBusy = true;
    const btn = $('#newsRefresh'); if (btn) btn.classList.add('spin');
    let shown = false;
    loadNews(true, cached ? null : (part) => { if (tab === 'news') { shown = true; drawNews(part, true); } })
      .then((d) => { if (tab === 'news') drawNews(d); }).catch(() => {
      if (shown) return;
      if (tab !== 'news') return;
      if (cached) { toast(t('offline')); const b = $('#newsRefresh'); if (b) b.classList.remove('spin'); return; }
      el.innerHTML = '<div class="center-msg">' + esc(t('offline')) + '<br><button class="btn" id="newsRetry">' + esc(t('retry')) + '</button></div>';
      $('#newsRetry').onclick = () => renderNews(true);
    }).finally(() => { newsBusy = false; });
  }
  function drawNews(d, stillLoading) {
    const upd = isAm() ? 'የተዘመነው ' + ago(d.at) : 'Updated ' + ago(d.at);
    const keepY = window.scrollY;
    $('#v-news').innerHTML = '<div class="news-wrap"><div class="news-top"><span class="news-upd">' + esc(upd) + '</span>' +
      '<button class="news-ref" id="newsRefresh" aria-label="Refresh"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg></button></div>' +
      d.items.map((n, i) => '<a class="news-card" href="#" data-n="' + i + '">' +
        '<span class="n-img">' + (n.img ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(n.img) + '" alt="" onerror="this.remove()">' : '') + '</span>' +
        '<div class="n-body"><b class="n-title">' + esc(n.title) + '</b><div class="n-meta"><span>' + esc(n.src) + '</span>' +
        (n.time ? '<span>' + esc(ago(n.time)) + '</span>' : '') + '</div></div></a>').join('') + '</div>';
    $$('#v-news [data-n]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); openExternal(d.items[+a.dataset.n].link); }; });
    $('#newsRefresh').onclick = () => renderNews(true);
    if (stillLoading) $('#newsRefresh').classList.add('spin');
    window.scrollTo(0, keepY);
  }

  /* ---------- Football: live tables & fixtures ----------
     Data: Sofascore public JSON (unofficial; no key). In the Android app it is downloaded
     natively; in a browser it goes through the same helpers as the news. */
  const SOFA_HOSTS = ['https://api.sofascore.com/api/v1', 'https://www.sofascore.com/api/v1'];
  const SOFA_IMG = 'https://api.sofascore.app/api/v1';
  const LEAGUES = [
    { id: 'ethiopia', ut: 16601, am: 'የኢትዮጵያ ፕሪሚየር ሊግ', en: 'Ethiopian Premier League', code: 'ETH', color: '#1f8b4c' },
    { id: 'premier', ut: 17, am: 'የእንግሊዝ ፕሪሚየር ሊግ', en: 'English Premier League', code: 'EPL', color: '#3d195b' },
    { id: 'ucl', ut: 7, am: 'UEFA ሻምፒዮንስ ሊግ', en: 'UEFA Champions League', code: 'UCL', color: '#0b1e5b' },
    { id: 'bundesliga', ut: 35, am: 'ቡንደስሊጋ', en: 'Bundesliga', code: 'BL', color: '#d20515' },
    { id: 'laliga', ut: 8, am: 'ላ ሊጋ', en: 'LaLiga', code: 'LL', color: '#ff4b44' },
    { id: 'seriea', ut: 23, am: 'ሴሪ ኤ', en: 'Serie A', code: 'SA', color: '#0a3d91' }
  ];
  const lgName = (l) => isAm() ? l.am : l.en;
  const teamImg = (id) => SOFA_IMG + '/team/' + id + '/image';

  // Ask both Sofascore addresses AT THE SAME TIME and use whichever answers first
  // (before: one after the other, so a slow/blocked first address made every page wait)
  const sofaInflight = {};
  function sofa(path) {
    if (sofaInflight[path]) return sofaInflight[path];
    const hosts = (S.proxyBase ? [S.proxyBase + '/sofa'] : []).concat(SOFA_HOSTS);
    const p = firstOk(hosts.map((h) => fetchText(h + path, 2, JSON.parse).then((txt) => JSON.parse(txt))));
    sofaInflight[path] = p;
    const done = () => { delete sofaInflight[path]; };
    p.then(done, done);
    return p;
  }
  /* cached JSON (minutes). With ctx, an old copy is shown AT ONCE (ctx.stale = true) and refreshed afterwards. */
  function sofaCached(path, minutes, force, ctx) {
    const key = 'etcal.fb.' + path;
    const c = LS.get(key, null);
    const fresh = c && Date.now() - c.at < minutes * 60000;
    if (!force && c && (fresh || ctx)) { if (!fresh && ctx) ctx.stale = true; return Promise.resolve(c.data); }
    return sofa(path).then((data) => { LS.set(key, { at: Date.now(), data: data }); return data; })
      .catch((e) => { if (c) return c.data; throw e; });
  }
  function currentSeason(l, force, ctx) {
    // the season changes once a year: keep it 7 days and never wait for it when we already know it
    return sofaCached('/unique-tournament/' + l.ut + '/seasons', 7 * 24 * 60, force, ctx || {}).then((d) => {
      if (!d.seasons || !d.seasons.length) throw new Error('no season');
      return d.seasons[0].id;
    });
  }

  function renderFootball() {
    $('#v-football').innerHTML = '<div class="league-list">' + LEAGUES.map((l, i) =>
      '<button class="league-row" data-lg="' + i + '"><span class="lg-logo" style="--lg:' + l.color + '"><em>' + l.code + '</em>' +
      '<img src="' + SOFA_IMG + '/unique-tournament/' + l.ut + '/image" alt="" loading="lazy" onload="this.parentNode.classList.add(\'has-img\')" onerror="this.remove()"></span>' +
      '<span class="lg-name">' + esc(lgName(l)) + '</span></button>').join('') + '</div>';
    $$('#v-football [data-lg]').forEach((b) => { b.onclick = () => openLeague(LEAGUES[+b.dataset.lg]); });
    prefetchFootball();
  }
  // While the league list is on screen, quietly download every league's table, so tapping a league opens instantly
  let fbPrefetched = 0;
  function prefetchFootball() {
    if (Date.now() - fbPrefetched < 5 * 60000) return;
    fbPrefetched = Date.now();
    LEAGUES.forEach((l, i) => setTimeout(() => {
      currentSeason(l).then((sid) => sofaCached('/unique-tournament/' + l.ut + '/season/' + sid + '/standings/total', 10)).catch(() => { /* offline */ });
    }, i * 250));
  }

  function openLeague(l) {
    const body = document.createElement('div');
    body.innerHTML = '<div class="lg-tabs"><button data-lt="fix">' + esc(t('fixtures')) + '</button><button data-lt="table" class="on">' + esc(t('standings')) + '</button></div>' +
      '<div class="lg-content" id="lgContent"></div>';
    openSheet({ title: lgName(l), body: body, full: true, back: true, cls: 'about league-page' });
    let cur = 'table';
    const show = (which, force) => {
      cur = which;
      $$('[data-lt]', body).forEach((b) => b.classList.toggle('on', b.dataset.lt === which));
      const box = $('#lgContent', body); box.dataset.want = which;
      (which === 'table' ? drawTable : drawFixtures)(l, box, force);
    };
    $$('[data-lt]', body).forEach((b) => { b.onclick = () => show(b.dataset.lt); });
    show('table');
    // pull-to-refresh style: tap the active tab again to reload
    $$('[data-lt]', body).forEach((b) => b.addEventListener('dblclick', () => show(cur, true)));
  }
  const fbLoading = () => '<div class="center-msg"><span class="fb-spin"></span>' + esc(t('loading')) + '</div>';
  function fbError(el, retry) {
    el.innerHTML = '<div class="center-msg">' + esc(t('offline')) + '<br><button class="btn">' + esc(t('retry')) + '</button></div>';
    $('.btn', el).onclick = retry;
  }
  const logoImg = (id) => '<img class="tm-logo" loading="lazy" src="' + teamImg(id) + '" alt="" onerror="this.style.visibility=\'hidden\'">';

  function drawTable(l, el, force, quiet) {
    const ctx = {};
    if (!quiet) el.innerHTML = fbLoading();
    currentSeason(l, force, ctx).then((sid) => sofaCached('/unique-tournament/' + l.ut + '/season/' + sid + '/standings/total', 10, force, force ? null : ctx)).then((d) => {
      if (!el.isConnected || el.dataset.want !== 'table') return;   // user left this tab
      const tables = (d.standings || []).filter((x) => x.rows && x.rows.length);
      if (!tables.length) { el.innerHTML = '<div class="center-msg">' + esc(t('noTable')) + '</div>'; return; }
      el.innerHTML = tables.map((tb) =>
        (tables.length > 1 ? '<div class="st-group">' + esc(tb.name || '') + '</div>' : '') +
        '<div class="st-head"><span></span><span></span><span>P</span><span>GD</span><span>PTS</span></div>' +
        tb.rows.map((r) => {
          const gd = (r.scoresFor || 0) - (r.scoresAgainst || 0);
          const promo = r.promotion ? ' style="--promo:' + (/relegation/i.test(r.promotion.text || '') ? '#e5484d' : /champions/i.test(r.promotion.text || '') ? '#3b82f6' : '#f5a524') + '"' : '';
          return '<div class="st-row' + (r.promotion ? ' promo' : '') + '"' + promo + '><span class="st-pos">' + r.position + '</span>' +
            '<span class="st-team">' + logoImg(r.team.id) + '<b>' + esc(r.team.shortName || r.team.name) + '</b></span>' +
            '<span>' + (r.matches || 0) + '</span><span>' + (gd > 0 ? '+' + gd : gd) + '</span><span class="st-pts">' + (r.points || 0) + '</span></div>';
        }).join('')).join('');
      if (ctx.stale && !quiet) drawTable(l, el, true, true);   // old copy shown → refresh it in the background
    }).catch(() => { if (!quiet) fbError(el, () => drawTable(l, el, true)); });
  }

  /* Match time: English "3:30 PM"; Amharic uses the Ethiopian clock with the part of the day
     (ከጠዋቱ 3:30 = 9:30 AM, ከሰዓት 9:30 = 3:30 PM, ከምሽቱ 2:00 = 8:00 PM, ከሌሊቱ 7:00 = 1:00 AM) */
  function matchTime(d) {
    const c = clockParts(d.getHours(), d.getMinutes());
    return { main: c.time, sub: c.part, intl: c.intl, full: isAm() ? c.text + (S.lang === 'am' ? ' ሰዓት' : '') : c.text };
  }
  const fxStore = {};
  function openMatch(e) {
    const d = new Date(e.startTimestamp * 1000), mt = matchTime(d);
    const j = toJDN('greg', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
    const st = e.status ? e.status.type : '';
    const hs = e.homeScore && e.homeScore.current, as = e.awayScore && e.awayScore.current;
    const played = (st === 'finished' || st === 'inprogress') && hs !== undefined;
    const team = (tm) => '<div class="mx-team">' + logoImg(tm.id).replace('tm-logo', 'tm-logo mx-logo') + '<b>' + esc(tm.name || tm.shortName) + '</b></div>';
    const statusTxt = st === 'finished' ? t('fullTime') : st === 'inprogress' ? t('live') : (st === 'postponed' || st === 'canceled') ? t('postponed') : t('notStarted');
    const row = (k, v) => v ? '<div class="mx-row"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>' : '';
    const body = '<div class="card mx-hero">' + team(e.homeTeam) +
      '<div class="mx-mid">' + (played ? '<span class="mx-score' + (st === 'inprogress' ? ' live' : '') + '">' + hs + ' - ' + as + '</span>' :
        '<span class="mx-time">' + esc(mt.main) + '</span><small>' + esc(mt.sub) + '</small>') + '<em>' + esc(statusTxt) + '</em></div>' + team(e.awayTeam) + '</div>' +
      '<div class="card mx-info">' +
      row(t('date'), wdName(j) + ', ' + dateLong('eth', j, true)) +
      row(t('gregDate'), dateLong('greg', j, true)) +
      row(t('kickoff'), isAm() ? mt.full + ' (' + mt.intl + ')' : mt.full) +
      row(t('round'), e.roundInfo && e.roundInfo.round ? String(e.roundInfo.round) : '') +
      row(t('stadium'), e.venue && (e.venue.stadium ? e.venue.stadium.name : e.venue.name)) +
      row(t('competition'), e.tournament && e.tournament.name) + '</div>';
    openSheet({ title: (e.homeTeam.shortName || e.homeTeam.name) + ' – ' + (e.awayTeam.shortName || e.awayTeam.name), body: body });
  }

  function drawFixtures(l, el, force, quiet) {
    const ctx = {}, sc = force ? null : ctx;
    if (!quiet) el.innerHTML = fbLoading();
    currentSeason(l, force, ctx).then((sid) => Promise.all([
      sofaCached('/unique-tournament/' + l.ut + '/season/' + sid + '/events/last/0', 5, force, sc).catch(() => ({ events: [] })),
      sofaCached('/unique-tournament/' + l.ut + '/season/' + sid + '/events/next/0', 5, force, sc).catch(() => ({ events: [] }))
    ])).then(([last, next]) => {
      if (!el.isConnected || el.dataset.want !== 'fix') return;
      if (ctx.stale && !quiet) setTimeout(() => drawFixtures(l, el, true, true), 0);
      const past = (last.events || []).slice(-15);
      const up = (next.events || []).slice(0, 30);
      const all = past.concat(up).sort((x, y) => x.startTimestamp - y.startTimestamp);
      if (!all.length) { el.innerHTML = '<div class="center-msg">' + esc(t('noMatches')) + '</div>'; return; }
      let html = '', lastDay = '';
      all.forEach((e) => {
        const d = new Date(e.startTimestamp * 1000);
        const j = toJDN('greg', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
        const day = wdName(j) + ', ' + dateLong(isAm() ? 'eth' : 'greg', j, false);
        if (day !== lastDay) { html += '<div class="fx-day">' + esc(day) + '</div>'; lastDay = day; }
        const st = e.status ? e.status.type : '';
        const hs = e.homeScore && e.homeScore.current, as = e.awayScore && e.awayScore.current;
        const mid = (st === 'finished' || st === 'inprogress') && hs !== undefined
          ? '<span class="fx-score' + (st === 'inprogress' ? ' live' : '') + '">' + hs + ' - ' + as + '</span>' + (st === 'inprogress' ? '<small class="fx-live">' + esc(t('live')) + '</small>' : '<small>FT</small>')
          : st === 'postponed' || st === 'canceled' ? '<span class="fx-time">—</span><small>' + esc(t('postponed')) + '</small>'
          : (() => { const mt = matchTime(d); return '<span class="fx-time">' + esc(mt.main) + '</span><small class="fx-part">' + esc(mt.sub) + '</small>'; })();
        const win = st === 'finished' ? (hs > as ? 'h' : hs < as ? 'a' : '') : '';
        fxStore[e.id] = e;
        html += '<div class="fx-row" role="button" tabindex="0" data-mx="' + e.id + '"><span class="fx-team home' + (win === 'h' ? ' win' : '') + '"><b>' + esc(e.homeTeam.shortName || e.homeTeam.name) + '</b>' + logoImg(e.homeTeam.id) + '</span>' +
          '<span class="fx-mid">' + mid + '</span>' +
          '<span class="fx-team away' + (win === 'a' ? ' win' : '') + '">' + logoImg(e.awayTeam.id) + '<b>' + esc(e.awayTeam.shortName || e.awayTeam.name) + '</b></span></div>';
      });
      el.innerHTML = html;
      el.onclick = (ev) => { const r = ev.target.closest('[data-mx]'); if (r && fxStore[r.dataset.mx]) openMatch(fxStore[r.dataset.mx]); };
      const firstUp = el.querySelectorAll('.fx-row')[past.length];   // scroll to the next match
      if (firstUp && past.length) setTimeout(() => firstUp.scrollIntoView({ block: 'center' }), 60);
    }).catch(() => { if (!quiet) fbError(el, () => drawFixtures(l, el, true)); });
  }

  /* ==========================================================
     Home-screen widgets: picker sheet + data for the Android widgets
     ========================================================== */
  const WIDGETS = ['day', 'bigday', 'fast', 'count', 'holiday', 'agenda', 'progress'];
  let widgetPick = 'day';
  function nextHoliday(j) {
    const ey = jdnToEth(j).y;
    const list = holidaysForYear(ey).concat(holidaysForYear(ey + 1)).filter((h) => h.jdn >= j);
    return list[0] || null;
  }
  function nextCountdown(j) {
    // next holiday OR the start of the next fast, whichever comes first
    const u = [];
    const ey = jdnToEth(j).y;
    [ey, ey + 1].forEach((y) => {
      holidaysForYear(y).forEach((h) => { if (h.jdn > j) u.push({ jdn: h.jdn, name: L(h) }); });
      fastsForYear(y).forEach((f) => { if (f.start > j) u.push({ jdn: f.start, name: L(f.name) }); });
    });
    u.sort((a, b) => a.jdn - b.jdn);
    return u[0] || null;
  }
  const ethGregLine = (j) => dateLong('eth', j, false) + ' · ' + dateLong('greg', j, false);
  // Everything a widget shows on day j, already translated (the Android widget only displays it)
  function widgetData(j) {
    const e = jdnToEth(j), g = jdnToGreg(j), wd = wdName(j);
    const greg = dateLong('greg', j, true);
    const out = {};
    out.day = { label: wd, big: fmt(e.d), title: monthName('eth', e.m), sub: fmt(e.y), foot: greg };
    out.bigday = { label: wd, big: fmt(e.d), title: monthName('eth', e.m), sub: fmt(e.y), foot: greg };
    const f = fastOn(j);
    if (f) out.fast = { big: fmt(j - f.start + 1), sub: t('wOfDays', { n: fmt(f.end - f.start + 1) }), title: L(f.name), foot: t('wDaysLeft', { n: fmt(f.end - j) }) };
    else {
      const nf = upcoming(30).filter((x) => x.kind === 'fast')[0];
      out.fast = nf ? { big: fmt(nf.jdn - j), sub: t('wDaysToGo'), title: nf.name, foot: ethGregLine(nf.jdn) } : { big: '–', sub: '', title: t('noFastSeason'), foot: '' };
    }
    const c = nextCountdown(j);
    out.count = c ? { big: fmt(c.jdn - j), sub: t('wDaysToGo'), title: c.name, foot: ethGregLine(c.jdn) } : { big: '–', sub: '', title: '', foot: '' };
    const h = nextHoliday(j);
    out.holiday = h ? { id: h.id, big: h.jdn === j ? '🎉' : fmt(h.jdn - j), sub: h.jdn === j ? t('today') : t('wDaysToGo'), title: L(h), foot: ethGregLine(h.jdn) } : { big: '–', sub: '', title: '', foot: '' };
    const iso = jdnToISO(j);
    const evs = AG.events.filter((x) => x.date === iso).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    out.agenda = { title: monthName('eth', e.m) + ' ' + fmt(e.d), label: wd, sub: greg, foot: t('wEventsN', { n: fmt(evs.length) }),
      items: evs.slice(0, 4).map((x) => ({ time: x.time ? clockText(x.time) : t('allDay'), title: x.title })),
      lines: evs.length ? evs.slice(0, 4).map((x) => (x.time ? clockText(x.time) : t('allDay')) + '   ' + x.title).join('\n') : t('noEvents') };
    const yStart = ethToJDN(e.y, 1, 1), yLen = e.y % 4 === 3 ? 366 : 365, yd = j - yStart + 1, ml = ethLen(e.y, e.m);
    out.progress = { t1: monthName('eth', e.m), v1: fmt(e.d) + ' / ' + fmt(ml), p1: Math.round(e.d / ml * 100),
      t2: fmt(e.y), v2: fmt(yd) + ' / ' + fmt(yLen), p2: Math.round(yd / yLen * 100), foot: t('wDaysLeftYear', { n: fmt(yLen - yd), y: fmt(e.y) }) };
    void g;
    return out;
  }
  // Send 60 days of widget data to Android so the widgets stay right even if the app is not opened
  function pushWidgetData() {
    if (!hasBridge('saveWidgetData')) return;
    try {
      const j0 = todayJDN(), days = {};
      for (let j = j0 - 1; j < j0 + 180; j++) days[jdnToISO(j)] = widgetData(j);
      BRIDGE.saveWidgetData(JSON.stringify({ days: days, names: WIDGETS.reduce((o, k) => { o[k] = t('w_' + k); return o; }, {}) }));
    } catch (e) { /* ignore */ }
  }
  function widgetPreview(k, d) {
    const x = d[k];
    switch (k) {
      case 'day': return '<div class="wp wp-day"><span class="wp-pill">' + esc(x.label) + '</span><div class="wp-row"><span class="wp-num">' + esc(x.big) + '</span><span><b>' + esc(x.title) + '</b><small>' + esc(x.sub) + '</small></span></div><div class="wp-foot">' + esc(x.foot) + '</div></div>';
      case 'bigday': return '<div class="wp wp-big"><div class="wp-head">' + esc(x.label) + '</div><b>' + esc(x.title) + '</b><span class="wp-huge">' + esc(x.big) + '</span><small>' + esc(x.sub) + '</small></div>';
      case 'fast': return '<div class="wp wp-center"><span class="wp-leaf">🌿</span><span class="wp-num c">' + esc(x.big) + '</span><small>' + esc(x.sub) + '</small><b>' + esc(x.title) + '</b><small>' + esc(x.foot) + '</small></div>';
      case 'count': return '<div class="wp wp-center"><span class="wp-num c xl">' + esc(x.big) + '</span><small>' + esc(x.sub) + '</small><b>' + esc(x.title) + '</b><small>' + esc(x.foot) + '</small></div>';
      case 'holiday': return '<div class="wp wp-hol" style="background:' + (THEMES[x.id] || THEMES.labour) + '"><span class="wp-art">' + (x.id ? holidayPic(x.id) : '') + '</span><span class="wp-hnum">' + esc(x.big) + '</span><small>' + esc(x.sub) + '</small><b>' + esc(x.title) + '</b><small>' + esc(x.foot) + '</small></div>';
      case 'agenda': return '<div class="wp wp-agenda"><div class="wp-ahead"><b>' + esc(x.title) + '</b> <span class="coral">' + esc(x.label) + '</span><span class="wp-chip">' + esc(x.foot) + '</span></div><small>' + esc(x.sub) + '</small><div class="wp-line"></div>' +
        (x.items.length ? x.items.map((it, i) => '<div class="wp-ev"><i style="background:' + ['#4a8cff', '#3ecf8e', '#f5b82e', '#b072ff'][i % 4] + '"></i><span>' + esc(it.time) + '</span><b>' + esc(it.title) + '</b></div>').join('') : '<small class="wp-empty">' + esc(t('noEvents')) + '</small>') + '</div>';
      case 'progress': return '<div class="wp wp-prog"><div class="wp-pr"><span><i></i><b>' + esc(x.t1) + '</b></span><small>' + esc(x.v1) + '</small></div><div class="wp-bar"><span style="width:' + x.p1 + '%"></span></div><div class="wp-pct">' + x.p1 + '%</div>' +
        '<div class="wp-pr"><span><i></i><b>' + esc(x.t2) + '</b></span><small>' + esc(x.v2) + '</small></div><div class="wp-bar"><span style="width:' + x.p2 + '%"></span></div><div class="wp-pct">' + x.p2 + '%</div><div class="wp-line"></div><small>' + esc(x.foot) + '</small></div>';
    }
    return '';
  }
  function openWidgetPicker() {
    const d = widgetData(todayJDN());
    const body = document.createElement('div');
    const paint = () => {
      body.innerHTML = '<div class="grab"></div><h3 class="wg-title">' + esc(t('wAddTitle')) + '</h3><p class="wg-sub">' + esc(t('wAddSub')) + '</p><div class="wg-grid">' +
        WIDGETS.map((k) => '<button type="button" class="wg-item' + (k === 'holiday' || k === 'agenda' || k === 'progress' ? ' wide' : '') + (k === widgetPick ? ' sel' : '') + '" data-wk="' + k + '">' +
          widgetPreview(k, d) + '<span class="wg-name">' + esc(t('w_' + k)) + '</span></button>').join('') + '</div>' +
        '<p class="wg-sub">' + esc(t('wMore')) + '</p><div class="wg-bar"><button class="wg-add" data-wadd="1">' + esc(t('wAddBtn')) + '</button></div>';
    };
    paint();
    const sh = openSheet({ title: '', body: body, cls: 'widget-sheet' });
    body.addEventListener('click', (e) => {
      const it = e.target.closest('[data-wk]');
      if (it) {
        widgetPick = it.dataset.wk;
        $$('.wg-item', body).forEach((b) => b.classList.toggle('sel', b === it));
        const add = $('.wg-add', body); add.classList.add('ready'); add.textContent = t('wAddBtn') + ' · ' + t('w_' + widgetPick);
        return;
      }
      if (e.target.closest('[data-wadd]')) addWidgetToHome(widgetPick, sh);
    });
  }
  function addWidgetToHome(k, sh) {
    if (hasBridge('pinWidget')) {
      pushWidgetData();
      let ok = true;
      try { ok = BRIDGE.pinWidget(k) !== false; } catch (e) { ok = false; }
      if (ok) { sh._close(); toast(t('wPinAsk')); } else toast(t('wNoPin'));
      return;
    }
    // No Android code here (HTML preview app or browser): a web page cannot place widgets, so explain how
    const body = '<div class="card wg-help"><div class="wg-help-ico">▦</div><b>' + esc(t('wNeedApk')) + '</b><p>' + esc(t('wNeedApkSub')) + '</p></div>' +
      '<div class="s-sec">' + esc(t('wHowTo')) + '</div><div class="card wg-steps">' +
      ['wStep1', 'wStep2', 'wStep3', 'wStep4'].map((k, i) => '<div><span>' + (i + 1) + '</span><p>' + esc(t(k)) + '</p></div>').join('') + '</div>' +
      (deferredPrompt ? '<button class="ev-go wg-install" data-install="1">' + esc(t('wInstallWeb')) + '</button>' : '');
    const help = openSheet({ title: t('w_' + k), body: body });
    $('.sheet-body', help).addEventListener('click', (e) => {
      if (e.target.closest('[data-install]') && deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; help._close(); }
    });
  }

  /* ==========================================================
     Native features (Android app): reminders, phone calendar, backup, purchases
     ========================================================== */
  // ---- reminders: schedule real Android notifications (AlarmManager) for the next 90 days ----
  let remTimer = 0;
  function buildReminders() {
    const list = [], now = Date.now(), j0 = todayJDN(), ey = jdnToEth(j0).y;
    const at8 = (j) => { const g = jdnToGreg(j); return new Date(g.y, g.m - 1, g.d, 8, 0, 0).getTime(); };
    if (S.holidayReminders) {
      holidaysForYear(ey).concat(holidaysForYear(ey + 1)).forEach((h) => {
        if (h.jdn >= j0 && h.jdn < j0 + 90) list.push({ id: 'h' + h.jdn + (h.id || ''), at: at8(h.jdn), title: L(h), text: t('reminderBody') });
      });
    }
    if (S.orthReminders && S.orthodox) {
      for (let j = j0; j < j0 + 90; j++) {
        const e = jdnToEth(j);
        (ORTH_ANNUAL[e.m + '-' + e.d] || []).forEach((x, i) => list.push({ id: 'o' + j + '_' + i, at: at8(j), title: L(x), text: t(x.cat === 'days' ? 'orthodoxDays' : 'annual') }));
      }
    }
    const pushEventAt = (ev, j, suffix) => {
      if (j < j0 - 1 || j > j0 + 400) return;
      const g = jdnToGreg(j);
      let hh = 9, mi = 0;
      if (ev.time) { const p = String(ev.time).split(':').map(Number); hh = p[0] || 0; mi = p[1] || 0; }
      const eventAt = new Date(g.y, g.m - 1, g.d, hh, mi, 0).getTime();
      const advance = (parseInt(ev.remindMin, 10) || 0) * 60 * 1000;
      const at = eventAt - advance;
      list.push({
        id: 'u' + ev.id + (suffix || ''),
        at: at,
        title: ev.title,
        text: (ev.time ? clockText(ev.time) : t('allDay')) + (advance ? ' · ' + t('remIn', { n: String(ev.remindMin) }) : '')
      });
    };
    AG.events.forEach((ev) => {
      const base = isoToJDN(ev.date);
      if (!base) return;
      const rep = ev.repeat || 'none';
      if (rep === 'none') {
        pushEventAt(ev, base, '');
      } else if (rep === 'daily') {
        for (let k = 0; k < 90; k++) pushEventAt(ev, base + k, '_d' + k);
      } else if (rep === 'weekly') {
        for (let k = 0; k < 26; k++) pushEventAt(ev, base + k * 7, '_w' + k);
      } else if (rep === 'monthly') {
        const g0 = jdnToGreg(base);
        for (let k = 0; k < 12; k++) {
          let m = g0.m + k, y = g0.y;
          while (m > 12) { m -= 12; y++; }
          const dim = new Date(y, m, 0).getDate();
          const d = Math.min(g0.d, dim);
          pushEventAt(ev, toJDN('greg', { y: y, m: m, d: d }), '_m' + k);
        }
      }
    });
    return list.filter((r) => r.at > now).sort((a, b) => a.at - b.at).slice(0, 200);
  }
  function scheduleReminders() {
    if (!hasBridge('scheduleReminders')) return;
    clearTimeout(remTimer);
    remTimer = setTimeout(() => { try { BRIDGE.scheduleReminders(JSON.stringify(buildReminders())); } catch (e) { /* ignore */ } }, 600);
  }
  function askNotifications() {
    if (hasBridge('requestNotificationPermission')) { try { BRIDGE.requestNotificationPermission(); } catch (e) { /* ignore */ } }
    else if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  }

  // ---- phone calendar (Google Calendar and any other calendar on the phone) ----
  const GC = { map: {} };         // 'YYYY-MM-DD' -> [{ title, time, cal }]
  let calPending = '';
  const calReady = () => hasBridge('readCalendarEvents');
  function gcalPermission(then) {
    if (!calReady()) { toast(t('googleNote')); return false; }
    if (BRIDGE.hasCalendarPermission()) return true;
    calPending = then || '';
    BRIDGE.requestCalendarPermission();
    return false;
  }
  window.__calPerm = (ok) => {
    if (!ok) { toast(t('calPermNeed')); return; }
    const what = calPending; calPending = '';
    gcalRefresh();
    if (what === 'sync') syncToPhoneCalendar(true);
    if (what === 'choose') openChooseCalendars();
  };
  function gcalRefresh() {
    GC.map = {};
    if (!S.googleEvents || !calReady() || !BRIDGE.hasCalendarPermission()) return;
    try {
      const j0 = todayJDN(), a = jdnToGreg(j0 - 40), b = jdnToGreg(j0 + 400);
      const raw = BRIDGE.readCalendarEvents(new Date(a.y, a.m - 1, a.d).getTime(), new Date(b.y, b.m - 1, b.d).getTime(), (S.gcals || []).join(','));
      JSON.parse(raw || '[]').forEach((x) => {
        const d = new Date(x.s);
        const iso = x.ad ? d.toISOString().slice(0, 10) : jdnToISO(toJDN('greg', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }));
        (GC.map[iso] = GC.map[iso] || []).push({ title: x.t || '', time: x.ad ? '' : pad2(d.getHours()) + ':' + pad2(d.getMinutes()), cal: x.c || '' });
      });
    } catch (e) { GC.map = {}; }
    try { renderView(tab); } catch (e) { /* not ready yet */ }
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  function syncToPhoneCalendar(quiet) {
    if (!gcalPermission('sync')) return;
    const todo = AG.events.filter((e) => !e.gid).map((e) => ({ id: e.id, title: e.title, note: e.note || '', date: e.date, time: e.time || '' }));
    if (!todo.length) { if (!quiet) toast(t('calNothing')); return; }
    try {
      const done = JSON.parse(BRIDGE.syncCalendar(JSON.stringify(todo)) || '{}');
      let n = 0;
      AG.events.forEach((e) => { if (done[e.id]) { e.gid = done[e.id]; n++; } });
      LS.set('etcal.agenda', AG);
      toast(t('calSynced', { n: fmt(n) }));
    } catch (e) { toast(t('offline')); }
  }
  function openChooseCalendars() {
    if (!gcalPermission('choose')) return;
    let cals = [];
    try { cals = JSON.parse(BRIDGE.listCalendars() || '[]'); } catch (e) { cals = []; }
    if (!cals.length) { toast(t('calNone')); return; }
    const chosen = {};
    (S.gcals && S.gcals.length ? S.gcals : cals.map((c) => String(c.id))).forEach((id) => { chosen[id] = true; });
    const body = document.createElement('div');
    const paint = () => {
      body.innerHTML = '<div class="card">' + cals.map((c) => '<div class="s-row" data-cal="' + c.id + '"><div class="r-txt"><b>' + esc(c.name) + '</b><small>' + esc(c.account || '') + '</small></div>' +
        '<span class="sw' + (chosen[c.id] ? ' on' : '') + '"></span></div>').join('') + '</div>';
    };
    paint();
    const sh = openSheet({ title: t('calChooseTitle'), body: body, onClose: () => {
      const ids = cals.map((c) => String(c.id)).filter((id) => chosen[id]);
      S.gcals = ids.length === cals.length ? [] : ids; saveS(); gcalRefresh();
    } });
    body.addEventListener('click', (e) => { const r = e.target.closest('[data-cal]'); if (r) { chosen[r.dataset.cal] = !chosen[r.dataset.cal]; paint(); } });
    void sh;
  }

  // ---- backup / restore (JSON file) ----
  const BACKUP_SKIP = /^etcal\.(fb\.|lastNotify|news)/;
  function backupJSON() {
    const o = { app: 'ethiopian-calendar', version: 1, savedAt: new Date().toISOString(), data: {} };
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf('etcal.') === 0 && !BACKUP_SKIP.test(k)) o.data[k] = localStorage.getItem(k);
    }
    return JSON.stringify(o);
  }
  function exportBackup() {
    const json = backupJSON();
    if (hasBridge('saveBackup')) { BRIDGE.saveBackup(json); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = 'ethiopian-calendar-backup.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast(t('backupDone'));
  }
  window.__backupSaved = (ok) => toast(t(ok ? 'backupDone' : 'backupFail'));
  window.__restoreBackup = (text) => {
    try {
      const o = JSON.parse(text);
      if (!o || o.app !== 'ethiopian-calendar' || !o.data) throw new Error('bad');
      Object.keys(o.data).forEach((k) => { if (k.indexOf('etcal.') === 0 && !BACKUP_SKIP.test(k)) localStorage.setItem(k, o.data[k]); });
      toast(t('restoreDone'));
      setTimeout(() => location.reload(), 900);
    } catch (e) { toast(t('restoreFail')); }
  };
  function importBackup() {
    if (hasBridge('pickBackup')) { BRIDGE.pickBackup(); return; }
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => window.__restoreBackup(String(r.result)); r.readAsText(f); };
    inp.click();
  }
  function openBackup() {
    $('.sheet-body', sh).addEventListener('click', (e) => {
      const r = e.target.closest('[data-bk]'); if (!r) return;
      if (r.dataset.bk === 'save') exportBackup(); else importBackup();
    });
  }

  // ---- own data server (optional): football + news through your Cloudflare Worker ----
  function openDataServer() {
    const body = '<p class="ev-note">' + esc(t('dataServerHint')) + '</p><div class="card"><input class="ds-input" type="url" inputmode="url" placeholder="https://…" value="' + esc(S.proxyBase || '') + '"></div>' +
      '<button class="ev-go ds-save">' + esc(t('save')) + '</button>';
    const sh = openSheet({ title: t('dataServer'), body: body });
    $('.ds-save', sh).onclick = () => {
      let v = ($('.ds-input', sh).value || '').trim().replace(/\/+$/, '');
      if (v && !/^https:\/\/[^\s]+$/i.test(v)) { toast('https://…'); return; }
      S.proxyBase = v; saveS(); sh._close(); toast(t('saved'));
      Object.keys(localStorage).filter((k) => k.indexOf('etcal.fb.') === 0).forEach((k) => localStorage.removeItem(k));
    };
  }

  // ---- Google Play purchase ("support the app") ----
  window.__proState = (owned, msg) => { S.pro = !!owned; saveS(); paintSettings(); if (msg) toast(t(owned ? 'proThanks' : 'offline')); };
  function buyPro() {
    if (S.pro) { toast(t('proThanks')); return; }
    if (!hasBridge('buyPro')) { toast(t('proOnlyAndroid')); return; }
    try { BRIDGE.buyPro(); } catch (e) { toast(t('proOnlyAndroid')); }
  }

  // ---- privacy policy / terms shown inside the app (no website needed) ----
  function openPolicy(kind) {
    const text = kind === 'terms' ? t('termsBody') : t('policyBody') + CONFIG.email;
    openSheet({ title: t(kind === 'terms' ? 'termsTitle' : 'policyTitle'), body: '<div class="card policy">' + text.split('\n\n').map((p) => '<p>' + esc(p) + '</p>').join('') + '</div>' });
  }

  /* ==========================================================
     Settings
     ========================================================== */
  const ACCENTS = ['#ff6b5e', '#4aa3ff', '#3ecf8e', '#b072ff', '#f5b82e', '#ff7ab6'];
  let settingsSheet = null, deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });

  function srow(icon, label, opt) {
    opt = opt || {};
    const right = opt.toggle !== undefined ? '<span class="sw' + (opt.toggle ? ' on' : '') + '"></span>' :
      '<span class="r-val">' + (opt.val ? esc(opt.val) : '') + (opt.swatch ? '<i class="swatch"></i>' : '') + '<span class="chev">›</span></span>';
    return '<div class="s-row" tabindex="0" data-set="' + opt.key + '"><span class="r-ico">' + icon + '</span><div class="r-txt"><b>' + esc(label) + '</b>' + (opt.sub ? '<small>' + esc(opt.sub) + '</small>' : '') + '</div>' + right + '</div>';
  }
  const adjLabel = (n) => (!n ? t('dayNone') : n > 0 ? t('dayPlus', { n: fmt(n) }) : t('dayMinus', { n: fmt(-n) }));
  function settingsHTML() {
    const wk = { 0: t('sunday'), 1: t('monday'), 6: t('saturday') }[S.weekStart];
    const fs = { small: t('small'), medium: t('medium'), large: t('large') }[S.fontSize];
    return '<div class="s-sec">' + esc(t('quickActions')) + '</div><div class="quick">' +
      '<button class="q-btn" data-set="today"><span class="q-ico" style="background:#ffe1e6">📅</span>' + esc(t('today')) + '</button>' +
      '<button class="q-btn" data-set="addEvent"><span class="q-ico" style="background:#dcf5e3">➕</span>' + esc(t('addEvent')) + '</button>' +
      '<button class="q-btn" data-set="widget"><span class="q-ico" style="background:#eadcff">▦</span>' + esc(t('addWidget')) + '</button>' +
      '<button class="q-btn" data-set="pickDate"><span class="q-ico" style="background:#dbeaff">🔎</span>' + esc(t('pickDate')) + '</button></div>' +
      '<div class="s-sec">' + esc(t('calendar')) + '</div><div class="s-card">' +
      srow('🗓️', t('calendarType'), { key: 'primary', val: S.primary === 'eth' ? t('ethGreg') : t('gregEth') }) +
      srow('📆', t('weekStarts'), { key: 'weekStart', val: wk }) +
      srow('G', t('showGoogle'), { key: 'googleEvents', toggle: S.googleEvents }) +
      srow('🔄', t('syncGoogle'), { key: 'googleSync', toggle: S.googleSync }) + '</div>' +
      '<div class="s-sec">' + esc(t('faith')) + '</div><div class="s-card">' +
      srow('✝', t('orthodox'), { key: 'orthodox', toggle: S.orthodox, sub: t('orthodoxSub') }) +
      srow('☪', t('islam'), { key: 'islam', toggle: S.islam, sub: t('islamSub') }) +
      srow('🗓', t('showHijri'), { key: 'showHijri', toggle: S.showHijri }) +
      srow('🌙', t('hijriAdjust'), { key: 'hijriAdj', sub: t('hijriAdjSub'), val: adjLabel(S.hijriAdj) }) +
      srow('📖', t('fasting'), { key: 'fasting' }) + '</div>' +
      '<div class="s-sec">' + esc(t('notifications')) + '</div><div class="s-card">' +
      srow('🔔', t('holidayReminders'), { key: 'holidayReminders', toggle: S.holidayReminders }) +
      srow('🔔', t('orthReminders'), { key: 'orthReminders', toggle: S.orthReminders }) + '</div>' +
      '<div class="s-sec">' + esc(t('appearance')) + '</div><div class="s-card">' +
      srow('🌐', t('language'), { key: 'language', val: { en: 'English', am: 'አማርኛ', om: 'Afaan Oromoo', ti: 'ትግርኛ' }[S.lang] }) +
      srow('🎨', t('theme'), { key: 'theme', val: (S.theme === 'dark' ? t('dark') : t('light')) + ' · ' + t('classic'), swatch: true }) +
      srow('Aa', t('fontSize'), { key: 'fontSize', val: fs }) + '</div>' +
      '<div class="s-sec">' + esc(t('more')) + '</div><div class="s-card more-card">' +
      mrow('share', t('myShares'), 'myShares') + mrow('share', t('share'), 'share') + mrow('star', t('rate'), 'rate') +
      mrow('help', t('help'), 'help') + mrow('info', t('about'), 'about') + '</div>';
  }
  /* "More" rows: outline icons + chevron (Share opens the Android share sheet with the Play Store link) */
  const MORE_IC = {
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>',
    help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="3.8"/><path d="M5.5 5.5l3.8 3.8M14.7 14.7l3.8 3.8M18.5 5.5l-3.8 3.8M9.3 14.7l-3.8 3.8"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>',
    server: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><polyline points="9 5 16 12 9 19"/></svg>'
  };
  function mrow(ico, label, key) {
    return '<div class="s-row m-row" tabindex="0" data-set="' + key + '"><span class="m-ico">' + MORE_IC[ico] + '</span>' +
      '<div class="r-txt"><b>' + esc(label) + '</b></div><span class="m-chev">' + MORE_IC.chev + '</span></div>';
  }
  function openSettings() {
    settingsSheet = openSheet({ title: t('settings'), body: document.createElement('div'), full: true, onClose: () => { settingsSheet = null; } });
    paintSettings();
    // Listeners live on the persistent .sheet-body, so re-painting never removes them
    const sb = $('.sheet-body', settingsSheet);
    sb.addEventListener('click', (e) => { const r = e.target.closest('[data-set]'); if (r) settingAction(r.dataset.set); });
    sb.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { const r = e.target.closest('[data-set]'); if (r) { e.preventDefault(); settingAction(r.dataset.set); } }
    });
  }
  function paintSettings() {
    if (!settingsSheet) return;
    const b = $('.sheet-body', settingsSheet), top = b.scrollTop;
    b.innerHTML = settingsHTML(); b.scrollTop = top;
    $('h2', settingsSheet).textContent = t('settings');
  }
  function refreshAll() {
    applyAppearance(); renderHeader(); renderTabs(); renderView(tab); paintSettings(); pushWidgetData(); scheduleReminders();
  }
  function flip(key) { S[key] = !S[key]; saveS(); }

  function settingAction(k) {
    const closeThen = (fn) => { if (settingsSheet) settingsSheet._close(); setTimeout(fn, 240); };
    switch (k) {
      case 'today': closeThen(() => goToJDN(todayJDN())); break;
      case 'addEvent': closeThen(() => openAdd('events')); break;
      case 'pickDate': closeThen(openPickDate); break;
      case 'widget': closeThen(openWidgetPicker); break;
      case 'primary':
        chooseSheet(t('calendarType'), [{ value: 'eth', label: t('ethGreg') }, { value: 'greg', label: t('gregEth') }], S.primary, (v) => { S.primary = v; saveS(); viewMonth = monthOf(selJDN); refreshAll(); });
        break;
      case 'weekStart':
        chooseSheet(t('weekStarts'), [{ value: 1, label: t('monday') }, { value: 0, label: t('sunday') }, { value: 6, label: t('saturday') }], S.weekStart, (v) => { S.weekStart = +v; saveS(); refreshAll(); });
        break;
      case 'googleEvents':
        flip(k); paintSettings();
        if (!calReady()) toast(t('googleNote')); else if (S.googleEvents && gcalPermission('refresh')) gcalRefresh(); else gcalRefresh();
        break;
      case 'googleSync':
        flip(k); paintSettings();
        if (!calReady()) toast(t('googleNote')); else if (S.googleSync) syncToPhoneCalendar(false);
        break;
      case 'hijriAdj':
        chooseSheet(t('hijriAdjust'), [-2, -1, 0, 1, 2].map((n) => ({ value: n, label: adjLabel(n) })), S.hijriAdj || 0, (v) => {
          S.hijriAdj = +v; saveS();
          Object.keys(_hy).forEach((x) => delete _hy[x]); Object.keys(_hym).forEach((x) => delete _hym[x]);
          refreshAll();
        });
        break;

      case 'orthodox': case 'islam': case 'showHijri': flip(k); refreshAll(); break;
      case 'holidayReminders':
        flip(k); paintSettings();
        if (S.holidayReminders) askNotifications();
        scheduleReminders();
        break;
      case 'orthReminders': flip(k); paintSettings(); if (S.orthReminders) askNotifications(); scheduleReminders(); break;
      case 'fasting': openFasting(); break;
      case 'language':
        chooseSheet(t('language'), [{ value: 'en', label: 'English' }, { value: 'am', label: 'አማርኛ' }, { value: 'om', label: 'Afaan Oromoo' }, { value: 'ti', label: 'ትግርኛ' }], S.lang, (v) => { S.lang = v; saveS(); document.documentElement.lang = S.lang; refreshAll(); });
        break;
      case 'theme': openThemeSheet(); break;
      case 'numType':
        chooseSheet(t('numberType'), [{ value: 'latin', label: t('numLatin') }, { value: 'geez', label: t('numGeez') }], S.numType, (v) => { S.numType = v; saveS(); refreshAll(); });
        break;
      case 'fontSize':
        chooseSheet(t('fontSize'), [{ value: 'small', label: t('small') }, { value: 'medium', label: t('medium') }, { value: 'large', label: t('large') }], S.fontSize, (v) => { S.fontSize = v; saveS(); refreshAll(); });
        break;
      case 'myShares': openShares(); break;
      case 'share': shareApp(); break;
      case 'rate': openRate(); break;
      case 'help': sendFeedback(); break;
      case 'about': openAbout(); break;
    }
  }

  /* ==========================================================
     Share app / Rate app / About
     ========================================================== */
  /* Open any link outside the app (Telegram, website, email, Play Store web page). */
  function openExternal(url) {
    if (hasBridge('openUrl')) { BRIDGE.openUrl(url); return; }
    if (IS_WEBVIEW || /^(mailto|tel|sms|market|intent):/i.test(url)) { location.href = url; return; }
    const w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) { /* ignore */ } } else location.href = url;
  }

  /* Share text using the phone's own share sheet (WhatsApp, Telegram, SMS, Gmail …). */
  function nativeShare(d, fallback) {
    const full = d.text + (d.url ? '\n' + d.url : '');
    const fb = fallback || (() => shareFallback(d));
    // 1) Android app (WebView) with our bridge → real Android share chooser
    if (hasBridge('shareText')) { try { BRIDGE.shareText(full, d.title || ''); return; } catch (e) { /* continue */ } }
    // 2) Browsers / PWA / Trusted Web Activity → Web Share API
    if (navigator.share) {
      navigator.share(d.url ? { title: d.title, text: d.text, url: d.url } : { title: d.title, text: d.text })
        .catch((err) => { if (!err || err.name !== 'AbortError') fb(); });
      return;
    }
    // 3) Chrome on Android without Web Share → Android SEND intent
    if (IS_ANDROID && !IS_WEBVIEW) {
      location.href = 'intent:#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.TEXT=' +
        encodeURIComponent(full) + ';end';
      return;
    }
    // 4) Anything else → our own list of share apps
    fb();
  }
  function shareApp() {
    // Share ONLY the Play Store link → the share sheet shows the link with a "Copy" button on top
    nativeShare({ title: '', text: PLAY_URL });
  }
  /* Share sheet that looks like Android's: the link + Copy on top, app grid below.
     Used when the phone's own share sheet can't be opened (browser, other app builders). */
  const SH_IC = {
    wa: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm0 16.4a7.4 7.4 0 0 1-3.8-1l-.3-.2-2.7.7.7-2.6-.2-.3A7.4 7.4 0 1 1 12 19.4zm4-5.5c-.2-.1-1.3-.7-1.5-.7-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6 6 0 0 1-3-2.6c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.4c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.300c.1.200 1.600 2.500 4 3.500 1.500.600 2 .700 2.800.600.400-.100 1.300-.500 1.500-1.100.200-.500.200-1 .100-1.100l-.400-.200z"/></svg>',
    tg: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M20.7 4.3L2.9 11.2c-1.200.500-1.200 1.200-.200 1.500l4.600 1.400 1.700 5.400c.200.600.400.800.800.800s.600-.200.900-.500l2.200-2.100 4.600 3.400c.800.500 1.400.200 1.600-.800l3-14.100c.300-1.200-.500-1.800-1.400-1.400zM8.800 14.100l9.300-5.900-7.300 6.900-.300 3.100z"/></svg>',
    fb: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M13.5 21v-7.600h2.600l.4-3h-3V8.500c0-.900.300-1.500 1.500-1.500h1.600V4.300c-.300 0-1.200-.1-2.300-.1-2.300 0-3.900 1.400-3.900 4v2.200H7.800v3h2.600V21z"/></svg>',
    ms: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M12 3C6.900 3 3 6.700 3 11.500c0 2.500 1 4.700 2.800 6.200V21l2.600-1.400c1.100.300 2.300.500 3.600.500 5.100 0 9-3.700 9-8.500S17.100 3 12 3zm.9 11.400l-2.300-2.400-4.400 2.400 4.900-5.200 2.300 2.400 4.400-2.400z"/></svg>',
    gm: '<svg viewBox="0 0 24 24"><path fill="none" stroke="#ea4335" stroke-width="2.200" stroke-linejoin="round" d="M3.500 18V7l8.500 6.300L20.500 7v11"/><path fill="none" stroke="#4285f4" stroke-width="2.200" d="M3.500 7v11h3"/><path fill="none" stroke="#34a853" stroke-width="2.200" d="M20.500 7v11h-3"/></svg>',
    em: '<svg viewBox="0 0 24 24"><rect x="3" y="5.500" width="18" height="13" rx="2" fill="none" stroke="#fff" stroke-width="2"/><path d="M3.500 7.500L12 13l8.500-5.500" fill="none" stroke="#fff" stroke-width="2"/></svg>',
    sms: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 3V6a2 2 0 0 1 2-2zm3 6.500a1.200 1.200 0 1 0 0 .1zm5 0a1.200 1.200 0 1 0 0 .1zm5 0a1.200 1.200 0 1 0 0 .1z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M17.500 3.500h3l-6.600 7.500 7.700 9.500h-6l-4.700-5.900-5.400 5.900H2.500l7-7.900-7.400-9.100h6.100l4.300 5.400zm-1 15.300h1.700L7.600 5.100H5.800z"/></svg>',
    in: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M5 8.500h3V19H5zM6.500 4a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400zM10 8.500h2.900v1.400c.400-.800 1.400-1.700 3-1.700 3.100 0 3.700 2 3.700 4.700V19h-3v-5.400c0-1.300 0-2.900-1.800-2.900s-2 1.400-2 2.800V19H10z"/></svg>',
    vb: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M12 2.800c-4.800 0-8.500 1.600-8.500 8 0 3.500 1.100 5.500 3 6.600v3.300l2.800-2.400c.900.200 1.800.200 2.700.200 4.800 0 8.500-1.600 8.500-8s-3.700-7.700-8.500-7.700zm3.900 11.300c-.400.600-1.100.900-1.800.700-2.800-1-4.900-3.100-5.900-5.900-.200-.700.100-1.400.700-1.800l.600-.300c.300-.100.600 0 .800.200l1 1.500c.200.300.100.700-.200.900l-.400.300c.500 1.200 1.400 2.100 2.600 2.600l.300-.400c.200-.300.600-.400.900-.200l1.500 1c.200.200.300.500.200.800z"/></svg>',
    rd: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M21 11.800a2 2 0 0 0-3.400-1.400 9.500 9.500 0 0 0-5-1.500l1-4.400 3 .700a1.400 1.400 0 1 0 .200-1l-3.500-.800-1.200 5.500a9.500 9.500 0 0 0-5 1.500 2 2 0 1 0-2.200 3.200v.600c0 3 3.500 5.300 7.700 5.300s7.700-2.400 7.700-5.300v-.600a2 2 0 0 0 .700-1.800zM8 13.300a1.300 1.300 0 1 1 2.600 0 1.300 1.300 0 0 1-2.600 0zm7.300 3.400c-.900.900-2.600 1-3.300 1s-2.400-.100-3.300-1a.400.400 0 0 1 .500-.500c.600.600 1.800.800 2.800.800s2.200-.200 2.800-.800a.400.400 0 0 1 .500.500zm-.200-2.100a1.300 1.300 0 1 1 0-2.600 1.300 1.300 0 0 1 0 2.600z"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.800" fill="#fff"/><circle cx="12" cy="12" r="1.800" fill="#fff"/><circle cx="18" cy="12" r="1.800" fill="#fff"/></svg>'
  };
  function shareFallback(d) {
    const msg = d.text + (d.url ? '\n' + d.url : ''), link = d.url || (/^https?:\/\//.test(d.text) ? d.text : PLAY_URL);
    const M = encodeURIComponent(msg), U = encodeURIComponent(link);
    const A = IS_ANDROID && !SAFE_LINKS_ONLY;   // app links (whatsapp://, tg:// …) only where they work
    const apps = [
      ['WhatsApp', 'wa', '#25d366', A ? 'whatsapp://send?text=' + M : 'https://wa.me/?text=' + M],
      ['Telegram', 'tg', '#2aabee', A ? 'tg://msg?text=' + M : 'https://t.me/share/url?url=' + U],
      ['Facebook', 'fb', '#1877f2', 'https://www.facebook.com/sharer/sharer.php?u=' + U],
      SAFE_LINKS_ONLY ? null : ['Messenger', 'ms', '#0a7cff', A ? 'fb-messenger://share?link=' + U : 'https://www.facebook.com/dialog/send?link=' + U + '&app_id=0&redirect_uri=' + U],
      ['Gmail', 'gm', '#ffffff', A ? 'googlegmail:///co?body=' + M : 'https://mail.google.com/mail/?view=cm&body=' + M],
      SAFE_LINKS_ONLY ? null : ['Email', 'em', '#5f6b7a', 'mailto:?body=' + M],
      SAFE_LINKS_ONLY ? null : ['Messages', 'sms', '#34b7f1', 'sms:?body=' + M],
      ['X', 'x', '#000000', 'https://twitter.com/intent/tweet?text=' + M],
      ['LinkedIn', 'in', '#0a66c2', 'https://www.linkedin.com/sharing/share-offsite/?url=' + U],
      SAFE_LINKS_ONLY ? null : ['Viber', 'vb', '#7360f2', A ? 'viber://forward?text=' + M : 'https://www.viber.com'],
      ['Reddit', 'rd', '#ff4500', 'https://www.reddit.com/submit?url=' + U],
      [t('moreApps'), 'more', '#3c4043', 'more']
    ].filter(Boolean);
    const body = document.createElement('div');
    body.innerHTML = '<div class="grab"></div>' +
      '<div class="sh-top"><div class="sh-link">' + esc(msg) + '</div><button class="sh-copy" id="shCopy">' + esc(t('copy')) + '</button></div>' +
      '<div class="sh-grid">' + apps.map((a, i) => '<button class="sh-app" data-sh="' + i + '"><span class="sh-ic" style="background:' + a[2] + '">' + SH_IC[a[1]] + '</span><span class="sh-lb">' + esc(a[0]) + '</span></button>').join('') + '</div>';
    const sh = openSheet({ body: body, plain: true, cls: 'share-sheet' });
    $$('[data-sh]', body).forEach((b) => {
      b.onclick = () => {
        const a = apps[+b.dataset.sh]; sh._close();
        if (a[3] !== 'more') { setTimeout(() => openExternal(a[3]), 150); return; }
        // "More": every other installed app through Android's own share list
        if (navigator.share) navigator.share({ text: msg }).catch(() => {});
        else if (SAFE_LINKS_ONLY) copyText(msg);
        else if (A) location.href = 'intent:#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.TEXT=' + M + ';end';
        else copyText(msg);
      };
    });
    $('#shCopy', body).onclick = () => { copyText(msg); sh._close(); };
  }
  function copyText(txt) {
    const done = () => toast(t('copied'));
    if (navigator.clipboard && window.isSecureContext !== false) { navigator.clipboard.writeText(txt).then(done, () => legacyCopy(txt) ? done() : toast(txt)); return; }
    if (legacyCopy(txt)) done(); else toast(txt);
  }
  function legacyCopy(txt) {
    try {
      const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }

  /* Help / Feedback: open an email draft (Gmail etc.) To: support, Subject: Calendar Support. */
  function sendFeedback() {
    if (hasBridge('sendEmail')) { try { BRIDGE.sendEmail(CONFIG.email, CONFIG.emailSubject, ''); return; } catch (e) { /* continue */ } }
    if (SAFE_LINKS_ONLY) {   // no mailto: here → open Gmail compose page instead
      location.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(CONFIG.email) + '&su=' + encodeURIComponent(CONFIG.emailSubject);
      return;
    }
    location.href = 'mailto:' + CONFIG.email + '?subject=' + encodeURIComponent(CONFIG.emailSubject);
  }

  /* Rate: open this app's page inside the Google Play Store app. */
  function openRate() {
    LS.set('etcal.rated', Date.now());
    // 1) Android app (WebView) with our bridge → Play Store app (falls back to web inside Java)
    if (hasBridge('openPlayStore')) { try { BRIDGE.openPlayStore(CONFIG.playStoreId); return; } catch (e) { /* continue */ } }
    // 2) Other Android WebView wrappers usually hand market:// links to the Play Store
    if (IS_WEBVIEW) { location.href = PLAY_URL; return; }   // https link: never "ERR_UNKNOWN_URL_SCHEME"
    // 3) Chrome on Android → intent that opens the Play Store app, web page as fallback
    if (IS_ANDROID) {
      location.href = 'intent://details?id=' + CONFIG.playStoreId +
        '#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url=' + encodeURIComponent(PLAY_URL) + ';end';
      return;
    }
    // 4) Desktop / iPhone → Play Store web page
    openExternal(PLAY_URL);
  }

  const AIC = {
    cal: '<svg viewBox="0 0 24 24"><rect x="3.500" y="5" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg>',
    party: '<svg viewBox="0 0 24 24"><path d="M4 20l4.500-12 7.500 7.500z"/><path d="M13 5l.8 2M18 8.500l2 .8M15.500 10.500l3-3M10 4l1 1.500"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M4 9h15l-3.500-3.500M20 15H5l3.500 3.500"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/></svg>',
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5.500" r="2.500"/><circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="18.500" r="2.500"/><path d="M8.200 10.800l7.600-3.800M8.200 13.200l7.600 3.800"/></svg>',
    tg: '<svg viewBox="0 0 24 24"><path d="M21 4L3 11l6 2.200L11 19l3.200-4 4.800 3.600z"/><path d="M9 13.200L21 4"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="M3.500 7.500L12 13l8.500-5.500"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><polyline points="9 5 16 12 9 19"/></svg>'
  };
  function openAbout() {
    const g = jdnToGreg(todayJDN());
    const subHtml = (sub) => esc(sub).replace('⇄', '<i class="ab-arr">' + AIC.swap + '</i>');
    const row = (ico, bg, fg, title, sub) => '<div class="ab-row"><span class="ab-ico" style="background:' + bg + ';color:' + fg + '">' + AIC[ico] + '</span><div class="ab-txt"><b>' + esc(title) + '</b><span>' + subHtml(sub) + '</span></div></div>';
    const link = (act, ico, bg, fg, title, sub) => '<button class="ab-row ab-link" data-ab="' + act + '"><span class="ab-ico' + (bg ? '' : ' plain') + '"' + (bg ? ' style="background:' + bg + ';color:' + fg + '"' : '') + '>' + AIC[ico] + '</span><div class="ab-txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div><span class="ab-chev">' + AIC.chev + '</span></button>';
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="ab-hero"><div class="app-ico"><span class="ai-top">መስከረም</span><span class="ai-num">1</span></div>' +
      '<h3>' + esc(t('about') === 'About' ? 'Ethiopian Calendar' : 'የኢትዮጵያ ቀን መቁጠሪያ') + '</h3><p>' + esc(t('aboutTagline')) + '</p>' +
      '<div class="ab-ver"><b>' + esc(t('version') + ' ' + CONFIG.version) + '</b><i>•</i><span>' + esc(monthName('greg', g.m) + ' ' + fmt(g.y)) + '</span></div></div>' +
      '<div class="ab-sec">' + esc(t('whatsInside')) + '</div><div class="ab-card">' +
      row('cal', '#ffe3e6', '#e5484d', t('ethCalTitle'), t('ethCalSub')) +
      row('party', '#fff0d9', '#f08a00', t('holFastTitle'), t('holFastSub')) +
      row('swap', '#dff4ee', '#12936f', t('convTitle'), t('convSub')) +
      row('list', '#e2eeff', '#3b82f6', t('evRemTitle'), t('evRemSub')) +
      row('sun', '#e2f1ff', '#2b8de0', t('wxTitle'), t('wxSub')) + '</div>' +
      '<div class="ab-sec">' + esc(t('enjoying')) + '</div><div class="ab-two">' +
      '<button class="ab-rate" data-ab="rate"><span class="stars">★★★★★</span><b>' + esc(t('rateApp')) + '</b></button>' +
      '<button class="ab-share" data-ab="share"><span class="sh-ico">' + AIC.share + '</span><b>' + esc(t('shareApp')) + '</b><span>' + esc(t('tellFriend')) + '</span></button></div>' +
      '<div class="ab-sec">' + esc(t('connect')) + '</div>' +
      '<div class="ab-card">' + link('telegram', 'tg', '#e2eeff', '#2b8de0', t('telegram'), t('joinCommunity')) + '</div>' +
      '<div class="ab-card" style="margin-top:14px">' + link('email', 'mail', '', '', t('emailSupport'), CONFIG.email) + link('web', 'globe', '', '', t('visitWebsite'), CONFIG.website) + '</div>' +
      '<div class="ab-foot"><button data-ab="privacy">' + esc(t('privacy')) + '</button><i>•</i><button data-ab="terms">' + esc(t('terms')) + '</button></div>';
    openSheet({ title: t('about'), body: body, full: true, back: true, cls: 'about' });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ab]'); if (!b) return;
      const a = b.dataset.ab;
      if (a === 'rate') openRate();
      else if (a === 'share') shareApp();
      else if (a === 'telegram') openExternal(CONFIG.telegram);
      else if (a === 'email') sendFeedback();
      else if (a === 'web') openExternal('https://' + CONFIG.website);
      else if (a === 'privacy') openPolicy('privacy');
      else if (a === 'terms') openPolicy('terms');
    });
  }

  function openThemeSheet() {
    const body = document.createElement('div');
    const draw = () => {
      body.innerHTML = '<div class="seg small"><button data-th="dark" class="' + (S.theme === 'dark' ? 'on' : '') + '">' + esc(t('dark')) + '</button><button data-th="light" class="' + (S.theme === 'light' ? 'on' : '') + '">' + esc(t('light')) + '</button></div>' +
        '<div class="s-sec">' + esc(t('accentColor')) + '</div><div class="swatches">' + ACCENTS.map((c) => '<button data-ac="' + c + '" class="' + (S.accent === c ? 'on' : '') + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div>';
      $$('[data-th]', body).forEach((b) => { b.onclick = () => { S.theme = b.dataset.th; saveS(); refreshAll(); draw(); }; });
      $$('[data-ac]', body).forEach((b) => { b.onclick = () => { S.accent = b.dataset.ac; saveS(); refreshAll(); draw(); }; });
    };
    openSheet({ title: t('theme'), body: body }); draw();
  }
  function openFasting() {
    const ey = jdnToEth(todayJDN()).y;
    const today = todayJDN();
    const all = fastsForYear(ey);
    const orth = all.filter((f) => f.id !== 'ramadan');
    const mus = all.filter((f) => f.id === 'ramadan');
    const lang = S.lang || 'en';
    const descOf = (f) => {
      const n = f.name || {};
      if (lang === 'am') return n.dAm || n.dEn || '';
      if (lang === 'om') return n.dOm || n.dEn || '';
      if (lang === 'ti') return n.dTi || n.dEn || '';
      return n.dEn || n.dAm || '';
    };
    const statusOf = (f) => {
      const total = f.end - f.start + 1;
      if (today < f.start) return { kind: 'soon', html: '<span class="fast-soon">' + esc(relText(f.start - today)) + '</span>', day: 0, total: total };
      if (today > f.end) return { kind: 'done', html: '<span class="fast-done">' + esc(t('done')) + '</span>', day: total, total: total };
      const day = today - f.start + 1;
      return { kind: 'now', html: '<span class="fast-now">' + esc(t('fastDay', { a: fmt(day), b: fmt(total) })) + '</span>', day: day, total: total };
    };
    const openDetail = (f) => {
      const st = statusOf(f);
      const desc = descOf(f);
      const pct = st.kind === 'now' ? Math.min(100, Math.round((st.day / st.total) * 100)) : (st.kind === 'done' ? 100 : 0);
      const body = document.createElement('div');
      body.className = 'fast-detail';
      body.innerHTML =
        '<div class="fast-detail-card">' +
          '<div class="fast-detail-name">' + esc(L(f.name)) + '</div>' +
          '<div class="fast-detail-dates">' + esc(dateLong(S.primary, f.start, true)) + ' – ' + esc(dateLong(S.primary, f.end, true)) + '</div>' +
          '<div class="fast-detail-meta">' + st.html +
            '<span class="fast-total">' + esc(t('daysTotal', { n: fmt(st.total) })) + '</span></div>' +
          (st.kind === 'now' || st.kind === 'done'
            ? '<div class="fast-progress"><i style="width:' + pct + '%"></i></div>'
            : '') +
        '</div>' +
        (desc
          ? '<div class="s-sec">' + esc(t('aboutThisFast')) + '</div><div class="card fast-desc-card"><p class="fast-desc-full">' + esc(desc) + '</p></div>'
          : '');
      openSheet({ title: L(f.name), body: body, back: true });
    };
    const row = (f, idx, group) => {
      const st = statusOf(f);
      const id = group + '-' + idx;
      return '<button type="button" class="fast-item fast-row-btn" data-fid="' + esc(id) + '" aria-label="' + esc(L(f.name) + ' — ' + t('tapDetails')) + '">' +
        '<div class="fast-row-main">' +
          '<b>' + esc(L(f.name)) + '</b>' +
          '<span class="fast-dates">' + esc(dateLong(S.primary, f.start, true)) + ' – ' + esc(dateLong(S.primary, f.end, true)) + '</span>' +
          st.html +
        '</div>' +
        '<span class="fast-chev" aria-hidden="true">›</span>' +
      '</button>';
    };
    const body = document.createElement('div');
    body.className = 'fast-list-wrap';
    let html = '';
    html += '<p class="ev-note">' + esc(t('fastingIntro')) + '</p>';
    html += '<div class="s-sec">✝ ' + esc(t('orthodox')) + '</div><div class="card fast-list">';
    html += orth.length ? orth.map((f, i) => row(f, i, 'o')).join('') : '<div class="fast-item"><span>' + esc(t('noFastSeason')) + '</span></div>';
    html += '</div>';
    html += '<div class="s-sec">☪ ' + esc(t('islam')) + '</div><div class="card fast-list">';
    html += mus.length ? mus.map((f, i) => row(f, i, 'm')).join('') : '<div class="fast-item"><span>' + esc(t('noFastSeason')) + '</span></div>';
    html += '</div>';
    body.innerHTML = html;
    const map = {};
    orth.forEach((f, i) => { map['o-' + i] = f; });
    mus.forEach((f, i) => { map['m-' + i] = f; });
    $$('.fast-row-btn', body).forEach((btn) => {
      btn.onclick = () => {
        const f = map[btn.getAttribute('data-fid')];
        if (f) openDetail(f);
      };
    });
    openSheet({ title: t('fastingTitle') + ' · ' + fmt(ey), body: body });
  }

  function openShares() {
    const list = LS.get('etcal.shares', []);
    openSheet({ title: t('myShares'), body: list.length ? '<div class="s-card">' + list.map((s) => '<div class="fast-item"><b>' + esc(s.text) + '</b><span>' + esc(new Date(s.at).toLocaleString()) + '</span></div>').join('') + '</div>' : '<div class="center-msg">' + esc(t('noShares')) + '</div>' });
  }
  function openPickDate() {
    let mode = S.primary, j = selJDN;
    const body = document.createElement('div');
    const draw = () => {
      body.innerHTML = modeSeg(mode) + '<div id="wheel"></div><div class="form-actions"><button class="btn" id="pdGo">' + esc(t('done')) + '</button></div>';
      $$('#modeSeg button', body).forEach((b) => { b.onclick = () => { mode = b.dataset.m; draw(); }; });
      Wheel($('#wheel', body), mode, j, (v) => { j = v; });
      $('#pdGo', body).onclick = () => { sh._close(); goToJDN(j); };
    };
    const sh = openSheet({ title: t('pickDate'), body: body }); draw();
  }

  /* ---------- appearance ---------- */
  function applyAppearance() {
    const r = document.documentElement;
    r.dataset.theme = S.theme;
    r.style.setProperty('--accent', S.accent);
    r.style.setProperty('--accent-soft', S.accent + '29');
    r.style.setProperty('--fs', { small: '14px', medium: '16px', large: '18px' }[S.fontSize]);
    r.lang = S.lang;
    const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = S.theme === 'dark' ? '#101116' : '#f5f5f8';
  }

  /* ==========================================================
     Global events
     ========================================================== */
  document.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; }
    if (e.target.closest('#menuBtn')) { openSettings(); return; }
    if (e.target.closest('#todayTitle')) { goToJDN(todayJDN()); toast(t('goToday')); return; }

    const v = e.target.closest('.view'); if (!v) return;
    const cell = e.target.closest('.cell');
    if (cell) {
      selJDN = +cell.dataset.j;
      const mo = monthOf(selJDN);
      if (mo.y !== viewMonth.y || mo.m !== viewMonth.m) viewMonth = mo;
      renderCalendar(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'prev') shiftMonth(-1);
      else if (a === 'next') shiftMonth(1);
      else if (a === 'pickMonth') openMonthPicker();
      else if (a === 'seeAll') setTab('events');
      else if (a === 'holidaysTab') setTab('holidays');
      else if (a === 'share') shareSelected();
      return;
    }
    const hx = e.target.closest('[data-hj]');
    if (hx) { const jd = +hx.dataset.hj, hh = holidaysForYear(jdnToEth(jd).y).filter((x) => x.jdn === jd && x.id === hx.dataset.hid)[0]; if (hh) openHolidayDetail(hh); return; }
    const hc = e.target.closest('[data-h]');
    if (hc) { const list = holidaysForYear(jdnToEth(todayJDN()).y); openHolidayDetail(list[+hc.dataset.h]); return; }
    const ag = e.target.closest('[data-ag]'); if (ag) { agSub = ag.dataset.ag; renderAgenda(); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const k = del.dataset.del, gone = AG[k].filter((x) => x.id === del.dataset.id)[0];
      if (gone && gone.gid && hasBridge('deleteCalendarEvent')) { try { BRIDGE.deleteCalendarEvent(String(gone.gid)); } catch (x) { /* ignore */ } }
      AG[k] = AG[k].filter((x) => x.id !== del.dataset.id); saveAG(); scheduleReminders(); renderAgenda(); return;
    }
    const chk = e.target.closest('[data-chk]');
    if (chk) { const tk = AG.tasks.find((x) => x.id === chk.dataset.chk); if (tk) { tk.done = !tk.done; saveAG(); renderAgenda(); } }
  });

  /* ---------- holiday reminder (while the page is open) ---------- */
  function maybeNotify() {
    if (hasBridge('scheduleReminders')) return;     // the Android app schedules real notifications itself
    if (!S.holidayReminders || !('Notification' in window) || Notification.permission !== 'granted') return;
    const j = todayJDN(), last = LS.get('etcal.lastNotify', 0);
    if (last === j) return;
    const h = eventsOn(j).filter((x) => x.type === 'public')[0];
    if (h) { try { new Notification(h.title, { body: t('reminderBody') }); } catch (e) { /* ignore */ } LS.set('etcal.lastNotify', j); }
  }

  /* ---------- keep "today" fresh ---------- */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderHeader(); if (tab === 'calendar') renderCalendar(); } });

  /* ==========================================================
     Init
     ========================================================== */
  /* ---------- PWA: service worker (offline) ---------- */
  function registerSW() {
    // Service workers only run on https:// (or localhost), not in file:// previews or the Android assets
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './' }).then((reg) => {
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing; if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) toast(t('updated'));
          });
        });
      }).catch(() => { /* not supported here */ });
    });
    // a NEW version took over (not the very first install) → reload once to use the new files
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return; reloaded = true; location.reload();
    });
  }

  /* Android back button: MainActivity calls this first; returns true if a sheet/page was closed. */
  window.__etcalBack = function () {
    const open = $$('#sheetRoot .sheet-wrap.open');
    if (open.length) { open[open.length - 1]._close(); return true; }
    if (tab !== 'calendar') { setTab('calendar'); return true; }
    return false;
  };

  applyAppearance();
  renderHeader();
  // open a tab from the URL (home-screen shortcuts): index.html?tab=converter
  const startTab = new URLSearchParams(location.search).get('tab');
  setTab(TABS.indexOf(startTab) >= 0 ? startTab : 'calendar');
  registerSW();
  maybeNotify();
  setTimeout(() => {
    pushWidgetData(); scheduleReminders(); gcalRefresh();
    if (S.googleSync && calReady() && BRIDGE.hasCalendarPermission()) syncToPhoneCalendar(true);
    if (hasBridge('isPro')) { try { S.pro = !!BRIDGE.isPro(); } catch (e) { /* ignore */ } }
  }, 400);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pushWidgetData(); scheduleReminders(); gcalRefresh(); } });
  window.__etcalOpenWidgets = openWidgetPicker;
  window.__etcalSetTab = (k) => { if (TABS.indexOf(k) >= 0) setTab(k); };
})();
