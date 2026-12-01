/**
 * Navigation, page titles, the shell chrome and the Arabic shell labels.
 * Import `t` from `strings.ts`, not this module (ADR 0051).
 */

export const nav = {
  watch: 'Watch',
  study: 'Study',
  markets: 'Markets',
  screener: 'Screener',
  portfolio: 'Portfolio',
  alerts: 'Alerts',
  journal: 'Journal',
  status: 'Status',
  lab: 'Lab',
  ask: 'Ask',
  settings: 'Settings',
  signOut: 'Sign out',
  primary: 'Main sections',
} as const;

/** Page titles and subtitles (Marsad v2); translated in `ar` below. */
export const pages = {
  watch: {
    title: 'Watch',
    subtitle:
      'Morning brief, watchlist with company names, latest news, calendar and sectors. Prices are end of day.',
  },
  study: {
    title: 'Study',
    subtitle:
      'Search a company: chart, snapshot, news, filings, financials, holders and the thesis.',
  },
  regime: {
    title: 'Regime',
    subtitle:
      'The market label and why, the recession filter, Fear and Greed, the capitulation watch and what the S&P did next. End of day, from documented rules.',
  },
  markets: {
    title: 'Markets',
    subtitle:
      'The regime label and why, the movers of the last completed session, the sector funds, and the earnings, ex-dividend and macro calendar.',
  },
  screener: {
    title: 'Screener',
    subtitle:
      'Filter the tracked tickers by the nightly summary: returns, the 52-week range, averages, volume, dividends and earnings dates.',
  },
  alerts: {
    title: 'Alerts',
    subtitle:
      'Every alert carries its trigger, plan, risk history, checklist, bear case and sources. No buy or sell advice.',
  },
  portfolio: {
    title: 'Portfolio',
    subtitle:
      'Summary, holdings, exposure and what needs your review on one page; then each view in full. End of day.',
  },
  journal: {
    title: 'Journal',
    subtitle:
      'What you did: trades and their adherence, the position sizer with the manual Sahm ticket, and the weekly review.',
  },
  lab: {
    title: 'Lab',
    subtitle: 'Eleven playbooks. Each earns live status only through out-of-sample tests.',
  },
  status: { title: 'Status', subtitle: 'Every row of source_status, job runs and costs.' },
  ask: {
    title: 'Ask',
    subtitle:
      'A question about your Marsad data, answered by Claude from read-only tools. Every figure is checked and cited. Marsad never advises.',
  },
  settings: {
    title: 'Settings',
    subtitle:
      'Language, theme, notifications, portfolio limits, Shariah limits, AI caps and security.',
  },
} as const;

export const footer =
  'Alert-only observatory. Never places orders and never gives personal buy or sell recommendations.' as const;

export const clock = { et: 'ET', local: 'local' } as const;

export const shell = {
  logoArabic: '\u0645\u0631\u0635\u062F',
  logoArabicFull: 'مرصد السوق',
  more: 'More',
  close: 'Close',
  market: {
    regular: 'Open',
    earlyClose: 'Open, early close',
    preMarket: 'Pre-market',
    afterHours: 'After hours',
    closed: 'Closed',
    holiday: (name: string) => `Closed, ${name}`,
    uncovered: 'Calendar not loaded',
    unknown: 'Market state unavailable',
  },
  fresh: 'All fresh',
  stale: (n: number) => `${n} stale`,
  unchecked: (n: number) => `${n} unchecked`,
  noSources: 'No source status yet',
  healthUnknown: 'Health unavailable',
  chipExtra: (health: string) => `. ${health}. Show times and source health`,
  chipAria: (market: string, health: string) =>
    `${market}. ${health}. Show times and source health`,
  marketTitle: 'Market and data',
  attention: (n: number) =>
    n === 0
      ? 'Every source is fresh'
      : `${n} ${n === 1 ? 'source needs' : 'sources need'} attention`,
  badgeStale: 'Stale',
  badgeUnchecked: 'Not judged',
  newYork: 'New York (ET)',
  local: 'Riyadh',
  nextOpen: (when: string) => `Next regular open: ${when}.`,
  uncoveredNote:
    'The holiday calendar is not loaded, so the session and session-dependent freshness cannot be judged.',
  staleTitle: 'Past its silence limit',
  uncheckedTitle: 'Calendar not loaded, cannot judge',
  allFresh: 'Every reporting source is within its silence limit for this session.',
  openStatus: 'Open Status for every source',
  pull: {
    idle: 'Pull to refresh',
    release: 'Release to refresh',
    refreshing: 'Refreshing',
    updated: (time: string) => `Updated ${time} ET`,
  },
} as const;

type Texts<T> = { [K in keyof T]: T[K] extends string ? string : Texts<T[K]> };

/**
 * Arabic (Marsad v2): navigation, page titles and subtitles and the notices. Everything else stays in English
 * for now; numbers, tickers, dates and times keep their left-to-right order inside Arabic text.
 */
export const ar: {
  nav: Texts<typeof nav>;
  pages: Texts<typeof pages>;
  footer: string;
} = {
  nav: {
    watch: 'المراقبة',
    study: 'الدراسة',
    markets: 'الأسواق',
    screener: 'الفرز',
    portfolio: 'المحفظة',
    alerts: 'التنبيهات',
    journal: 'السجل',
    lab: 'المختبر',
    status: 'الحالة',
    ask: 'اسأل',
    settings: 'الإعدادات',
    signOut: 'تسجيل الخروج',
    primary: 'الأقسام الرئيسية',
  },
  pages: {
    watch: {
      title: 'المراقبة',
      subtitle:
        'ملخص الصباح وقائمة المراقبة وآخر الأخبار والتقويم والقطاعات. الأسعار بنهاية اليوم.',
    },
    study: {
      title: 'الدراسة',
      subtitle:
        'ابحث عن شركة: الرسم البياني والملخص والأخبار والإفصاحات والقوائم المالية والملاك والأطروحة.',
    },
    regime: {
      title: 'النظام السوقي',
      subtitle:
        'تصنيف السوق وسببه، ومرشح الركود، والخوف والطمع، ومراقبة الاستسلام البيعي، وما فعله مؤشر S&P بعدها. بنهاية اليوم ووفق قواعد موثقة.',
    },
    markets: {
      title: 'الأسواق',
      subtitle:
        'تسمية النظام السوقي وسببها، وأكبر المتحركين في آخر جلسة مكتملة، وصناديق القطاعات، وتقويم الأرباح والتوزيعات والاقتصاد الكلي.',
    },
    screener: {
      title: 'الفرز',
      subtitle:
        'تصفية الأسهم المتابَعة حسب الملخص الليلي: العوائد ونطاق 52 أسبوعًا والمتوسطات والحجم والتوزيعات ومواعيد الأرباح.',
    },
    alerts: {
      title: 'التنبيهات',
      subtitle: 'كل تنبيه مع المحفز والخطة وسجل المخاطر وقائمة التحقق وحالة الهبوط والمصادر.',
    },
    portfolio: {
      title: 'المحفظة',
      subtitle:
        'الملخص والمراكز والتعرض وما يحتاج إلى مراجعتك في صفحة واحدة، ثم كل عرض بالتفصيل. بيانات نهاية اليوم.',
    },
    journal: {
      title: 'السجل',
      subtitle:
        'ما فعلته: الصفقات والالتزام بالخطة، وحاسبة الحجم مع تذكرة سهم اليدوية، والمراجعة الأسبوعية.',
    },
    lab: {
      title: 'المختبر',
      subtitle: 'إحدى عشرة استراتيجية لا تصبح حية إلا بعد اختبار خارج العينة.',
    },
    status: { title: 'الحالة', subtitle: 'حالة مصادر البيانات والمهام والتكاليف.' },
    ask: {
      title: 'اسأل',
      subtitle:
        'سؤال عن بيانات مرصد يجيب عنه Claude بأدوات للقراءة فقط. كل رقم مُتحقق منه ومنسوب لمصدره. مرصد لا يقدم نصائح.',
    },
    settings: {
      title: 'الإعدادات',
      subtitle:
        'اللغة والمظهر والتنبيهات وحدود المحفظة والحدود الشرعية وحدود الذكاء الاصطناعي والأمان.',
    },
  },
  footer: 'مرصد للتنبيهات فقط. لا ينفذ أوامر ولا يقدم توصيات شراء أو بيع شخصية.',
};

/**
 * The home redesign shell (Claude Design handoff "Marsad home", 2026-11-28): left menu, top bar, ticker strip and
 * command palette. English here; `homeAr` below carries the Arabic of every label the shell shows.
 */
export const home = {
  menu: {
    watch: 'Watch',
    markets: 'Markets',
    portfolio: 'Portfolio',
    screener: 'Screener',
    study: 'Study',
    journal: 'Journal',
    lab: 'Lab',
    alerts: 'Alerts',
    regime: 'Regime',
    ask: 'Ask',
    status: 'Status',
    settings: 'Settings',
  },
  mainNav: 'Main menu',
  dockNav: 'Main tabs',
  dockMenu: 'Menu',
  search: 'Search tickers or commands',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  account: 'Account',
  signOut: 'Sign out',
  alertsAria: (n: number) => (n === 0 ? 'Alerts, none new' : `Alerts, ${n} new`),
  alertsTip: 'Alerts sent in the last 24 hours',
  strip: 'Ticker prices',
  density: 'Row density',
  compact: 'Compact',
  comfortable: 'Comfortable',
  darkTheme: 'Dark theme',
  lightTheme: 'Light theme',
  language: 'العربية',
  collapseMenu: 'Collapse menu',
  expandMenu: 'Expand menu',
  shortcut: (keys: string) => `Shortcut: ${keys}`,
  riyadh: 'Riyadh',
  session: {
    pre: 'Pre',
    open: 'Open',
    after: 'After',
    closed: 'Closed',
    unknown: 'Session unknown',
    opensAt: (when: string) => `Opens ${when} ET`,
    earlyClose: (when: string) => `Early close ${when} ET`,
    closesAt: (when: string) => `Closes ${when} ET`,
    afterTo: (when: string) => `After hours to ${when} ET`,
    nextOpen: (when: string) => `Opens ${when} ET`,
    holiday: (name: string) => `Closed, ${name}`,
    uncovered: 'Holiday calendar not loaded',
    tip: (note: string, zone: string) =>
      `US equities session|${note}|Times in New York (ET) and ${zone}`,
  },
  fresh: {
    checking: 'Checking freshness',
    unavailable: 'Unavailable',
    tipPrices: (label: string) => `Prices: ${label}`,
    tipFilings: 'Filings: SEC EDGAR as published',
    tipHalts: 'Halts: Nasdaq Trader, polled each minute',
    tipNone: 'No price data has been stored yet',
    lastClose: (date: string) => `Last stored close: ${date}`,
    tipDelayed: 'Source: Massive stocks snapshot, 15 minutes delayed (Stocks Starter)',
  },
  palette: {
    title: 'Command palette',
    placeholder: 'Search tickers, pages and actions',
    none: 'No matches',
    hint: 'Arrow keys to move · Enter to run · Esc to close',
    pages: 'Pages',
    tickers: 'Tickers',
    actions: 'Actions',
    openTicker: (t: string) => `Quick look: ${t}`,
    studyTicker: (t: string) => `Open ${t} in Study`,
    /** Search with delayed prices (ADR 0060). */
    market: 'Stocks and ETFs',
    searching: 'Searching',
    searchFailed: 'Search is unavailable right now.',
    priceUnavailable: 'Price unavailable',
    stale: (time: string) => `Stale, last value ${time} ET`,
    check: 'Check',
    checkNote: 'Moved more than 25%: check for a split or a bad print before trusting it.',
    kind: { CS: 'Stock', ETF: 'ETF', ADRC: 'ADR' } as Record<string, string>,
  },
  noValue: 'Data unavailable',
} as const;

/** The same shape as `home`, with every literal widened to string, so the Arabic must fill every key. */
type Widen<T> = T extends (...a: infer A) => string
  ? (...a: A) => string
  : T extends string
    ? string
    : { [K in keyof T]: Widen<T[K]> };

export const homeAr: Widen<typeof home> = {
  menu: {
    watch: 'المراقبة',
    markets: 'الأسواق',
    portfolio: 'المحفظة',
    screener: 'الفرز',
    study: 'الدراسة',
    journal: 'السجل',
    lab: 'المختبر',
    alerts: 'التنبيهات',
    regime: 'النظام السوقي',
    ask: 'اسأل',
    status: 'الحالة',
    settings: 'الإعدادات',
  },
  mainNav: 'القائمة الرئيسية',
  dockNav: 'التبويبات الرئيسية',
  dockMenu: 'القائمة',
  search: 'ابحث عن رمز أو أمر',
  openMenu: 'افتح القائمة',
  closeMenu: 'أغلق القائمة',
  account: 'الحساب',
  signOut: 'تسجيل الخروج',
  alertsAria: (n: number) => (n === 0 ? 'التنبيهات، لا جديد' : `التنبيهات، ${n} جديدة`),
  alertsTip: 'التنبيهات المرسلة خلال آخر 24 ساعة',
  strip: 'أسعار الرموز',
  density: 'كثافة الصفوف',
  compact: 'مضغوط',
  comfortable: 'مريح',
  darkTheme: 'المظهر الداكن',
  lightTheme: 'المظهر الفاتح',
  language: 'English',
  collapseMenu: 'طي القائمة',
  expandMenu: 'توسيع القائمة',
  shortcut: (keys: string) => `الاختصار: ${keys}`,
  riyadh: 'الرياض',
  session: {
    pre: 'ما قبل الافتتاح',
    open: 'مفتوح',
    after: 'ما بعد الإغلاق',
    closed: 'مغلق',
    unknown: 'حالة الجلسة غير معروفة',
    opensAt: (when: string) => `يفتح ${when} بتوقيت نيويورك`,
    earlyClose: (when: string) => `إغلاق مبكر ${when} بتوقيت نيويورك`,
    closesAt: (when: string) => `يغلق ${when} بتوقيت نيويورك`,
    afterTo: (when: string) => `ما بعد الإغلاق حتى ${when} بتوقيت نيويورك`,
    nextOpen: (when: string) => `يفتح ${when} بتوقيت نيويورك`,
    holiday: (name: string) => `مغلق، ${name}`,
    uncovered: 'تقويم العطل غير محمل',
    tip: (note: string, zone: string) =>
      `جلسة الأسهم الأمريكية|${note}|الأوقات بتوقيت نيويورك و${zone}`,
  },
  fresh: {
    checking: 'جار التحقق من الحداثة',
    unavailable: 'غير متاح',
    tipPrices: (label: string) => `الأسعار: ${label}`,
    tipFilings: 'الإفصاحات: SEC EDGAR كما تنشر',
    tipHalts: 'الإيقافات: Nasdaq Trader، كل دقيقة',
    tipNone: 'لم تخزن بيانات أسعار بعد',
    lastClose: (date: string) => `آخر إغلاق مخزن: ${date}`,
    tipDelayed: 'المصدر: لقطة أسهم Massive، متأخرة 15 دقيقة (Stocks Starter)',
  },
  palette: {
    title: 'لوحة الأوامر',
    placeholder: 'ابحث عن رموز وصفحات وأوامر',
    none: 'لا نتائج',
    hint: 'الأسهم للتنقل · Enter للتنفيذ · Esc للإغلاق',
    pages: 'الصفحات',
    tickers: 'الرموز',
    actions: 'الأوامر',
    openTicker: (t: string) => `نظرة سريعة: ${t}`,
    studyTicker: (t: string) => `افتح ${t} في الدراسة`,
    market: 'الأسهم والصناديق المتداولة',
    searching: 'جارٍ البحث',
    searchFailed: 'البحث غير متاح الآن.',
    priceUnavailable: 'السعر غير متاح',
    stale: (time: string) => `قديم، آخر قيمة ${time} بتوقيت نيويورك`,
    check: 'تحقق',
    checkNote: 'تحرك أكثر من 25%: تحقق من وجود تجزئة أو سعر خاطئ قبل الاعتماد عليه.',
    kind: { CS: 'سهم', ETF: 'صندوق متداول', ADRC: 'إيصال إيداع' } as Record<string, string>,
  },
  noValue: 'البيانات غير متاحة',
};
