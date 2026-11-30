/**
 * Watch home of the redesign (Claude Design handoff "Marsad home", 2026-11-28): the three panels, the market feed
 * and the panel controls. Import `t` from `strings.ts`, not this module (ADR 0051). Arabic covers titles, controls
 * and messages; company names and headlines stay as published.
 */
export const homeWatch = {
  overview: 'Company overview',
  impact: 'Highest impact',
  news: 'Latest news',
  feed: 'Market feed',
  /** ADR 0061: Highest impact and the market feed are one panel; news is the other, with no overlap. */
  events: 'Events',
  pinned: 'Highest impact since the close',
  showMore: (n: number) => `Show ${n} more`,
  noPrimaryNews: 'No wire or primary-source news on your names since the last close.',
  hiddenNews: (n: number) =>
    `${n} opinion or lower-tier ${n === 1 ? 'piece' : 'pieces'} hidden. Show`,
  hideNews: 'Hide opinion and lower-tier pieces',
  newTag: 'New',
  /** Filings in Latest news (ADR 0061): "TSLA files 8-K, item 5.02: Executive or director change". */
  secEdgar: 'SEC EDGAR',
  filingTitle: (tk: string, form: string, items: string, plain: string) =>
    `${tk} files ${form}${items ? `, item ${items}` : ''}${plain ? `: ${plain}` : ''}`,
  /** The realtime state of Latest news (ADR 0061 confirmation round). */
  newsLive: 'Updating: new stories appear as they are stored',
  since: 'Since last close',
  clustered: 'Clustered',
  collapse: 'Collapse panel',
  expand: (title: string) => `Expand panel: ${title}`,
  move: (title: string) => `Move ${title}. Drag, or use the arrow keys`,
  resize: 'Resize company panel',
  selTicker: 'Selected ticker',
  openStudy: 'Open in Study',
  quickLook: 'Quick look',
  nextEarnings: 'Next earnings',
  noEarnings: 'Not announced',
  opinion: 'Opinion',
  similar: (n: number) => `+${n} similar`,
  feedNote: 'Prices delayed 15 min. Halts as published.',
  pause: 'Pause',
  resume: 'Resume',
  queued: (n: number) => `${n} new ${n === 1 ? 'event' : 'events'} while paused. Resume to show`,
  filters: {
    all: 'All',
    filing: 'Filings',
    halt: 'Halts',
    alert: 'Alerts',
    news: 'News',
    mover: 'Movers',
  },
  kinds: { filing: 'Filing', halt: 'Halt', alert: 'Alert', news: 'News', mover: 'Mover' },
  levels: { High: 'High', Medium: 'Medium' },
  impactNote:
    'Ranked by impact-1: filings, earnings, halts and moves confirmed by volume. j and k move, Enter opens.',
  emptyCo: 'No ticker yet. Add tickers to your watchlist in Study to see an overview here.',
  /** The overview chart's lines and nearest levels (ADR 0060). */
  sma50: 'SMA 50',
  sma200: 'SMA 200',
  /** An average with too little stored history draws no line and says so (ADR 0060). */
  shortHistory: (name: string, n: number, need: number) =>
    `${name}: insufficient history (${n} of ${need})`,
  /** A level and its distance in words (ADR 0061): "170.30, 13.2% above". */
  levelAt: (price: string, pct: string, above: boolean) =>
    `${price}, ${pct}% ${above ? 'above' : 'below'}`,
  nearest: (support: string | null, resistance: string | null) =>
    support === null && resistance === null
      ? 'No support or resistance level in the stored bars.'
      : [
          support === null ? 'No support level below' : `Nearest support ${support}`,
          resistance === null ? 'no resistance level above' : `resistance ${resistance}`,
        ].join(' · ') + '. Where price turned before, not a forecast.',
  emptyImp: 'Nothing high impact since the last close.',
  /** Silence is never calm (ADR 0060): the empty list says whether the feeds behind it are current. */
  impFeeds: (stale: readonly string[], unknown: boolean) =>
    unknown
      ? 'Feed status not loaded, so an empty list may be a quiet feed.'
      : stale.length === 0
        ? 'Every feed behind this list is current.'
        : `Stale, so this list may be missing items: ${stale.join(', ')}.`,
  emptyNews: 'No news for your watchlist yet.',
  emptyFeed: 'No halts, alerts or movers in the last two days.',
  loading: 'Loading',
  errTitle: 'Could not load',
  retry: 'Retry',
  unavailable: 'Data unavailable',
  noPrice: 'No stored price for this ticker. No number is shown rather than a wrong one.',
  intraday: 'Intraday bars are not stored yet. Choose 5D or longer.',
  ranges: 'Chart range',
  stats: {
    marketCap: 'Market cap',
    pe: 'P/E',
    range52: '52-week range',
    volume: 'Volume vs avg',
  },
  rangeText: (lo: string, hi: string) => `${lo} to ${hi}`,
  paceText: (x: string) => `${x}× average`,
  why: {
    halt: (reason: string) => `Trading halt${reason ? `: ${reason}` : ''}`,
    filing8k: (labels: string) => `8-K filed: ${labels}`,
    periodic: (form: string) => `${form} filed`,
    move: (change: string, vol: string) => `${change} on ${vol}× usual volume`,
    earnings: (when: string) => `Results due ${when}`,
  },
  src: {
    sec: 'Tier 1 · SEC EDGAR',
    halts: 'Tier 1 · Nasdaq Trader',
    bars: 'Tier 1 · Massive daily bars, end of day',
    calendar: 'Calendar · earnings estimates',
  },
  tier: (n: number) => `Tier ${n}`,
  belowFold: {
    watchlist: 'Watchlist',
    sectors: 'Sectors',
    regime: 'Breadth and regime',
    calendar: 'Economic and earnings calendar',
    portfolio: 'Portfolio snapshot',
  },
  holdings: (n: number) => `${n} open ${n === 1 ? 'position' : 'positions'}`,
  preview: {
    lastClose: 'Last close',
    asOf: (d: string) => `End of day, ${d}`,
    unavailable: 'Data unavailable',
    open: 'Click for quick look',
  },
  openPortfolio: 'Open Portfolio',
} as const;

type Widen<T> = T extends (...a: infer A) => string
  ? (...a: A) => string
  : T extends string
    ? string
    : { [K in keyof T]: Widen<T[K]> };

export const homeWatchAr: Widen<typeof homeWatch> = {
  overview: 'نظرة على الشركة',
  impact: 'الأعلى تأثيرا',
  news: 'آخر الأخبار',
  feed: 'موجز السوق',
  events: 'الأحداث',
  pinned: 'الأعلى تأثيرا منذ الإغلاق',
  showMore: (n: number) => `اعرض ${n} أخرى`,
  noPrimaryNews: 'لا أخبار من الوكالات أو المصادر الأولية عن رموزك منذ آخر إغلاق.',
  hiddenNews: (n: number) => `${n} من مقالات الرأي والمستويين 3 و4 مخفية. اعرض`,
  hideNews: 'أخف مقالات الرأي والمستويين 3 و4',
  newTag: 'جديد',
  secEdgar: 'SEC EDGAR',
  filingTitle: (tk: string, form: string, items: string, plain: string) =>
    `${tk} يقدم ${form}${items ? `، البند ${items}` : ''}${plain ? `: ${plain}` : ''}`,
  newsLive: 'تحديث تلقائي: تظهر الأخبار الجديدة فور تخزينها',
  since: 'منذ آخر إغلاق',
  clustered: 'مجمعة',
  collapse: 'طي اللوحة',
  expand: (title: string) => `توسيع اللوحة: ${title}`,
  move: (title: string) => `نقل ${title}. اسحب أو استخدم الأسهم`,
  resize: 'تغيير عرض لوحة الشركة',
  selTicker: 'الرمز المختار',
  openStudy: 'افتح في الدراسة',
  quickLook: 'نظرة سريعة',
  nextEarnings: 'الأرباح القادمة',
  noEarnings: 'لم يعلن بعد',
  opinion: 'رأي',
  similar: (n: number) => `+${n} مشابهة`,
  feedNote: 'الأسعار متأخرة 15 دقيقة. الإيقافات كما تنشر.',
  pause: 'إيقاف مؤقت',
  resume: 'استئناف',
  queued: (n: number) => `${n} أحداث جديدة أثناء الإيقاف. استأنف لعرضها`,
  filters: {
    all: 'الكل',
    filing: 'الإفصاحات',
    halt: 'الإيقافات',
    alert: 'التنبيهات',
    news: 'الأخبار',
    mover: 'المتحركة',
  },
  kinds: { filing: 'إفصاح', halt: 'إيقاف', alert: 'تنبيه', news: 'خبر', mover: 'حركة' },
  levels: { High: 'مرتفع', Medium: 'متوسط' },
  impactNote:
    'مرتبة حسب impact-1: الإفصاحات والأرباح والإيقافات والحركات المؤكدة بالحجم. j وk للتنقل وEnter للفتح.',
  emptyCo: 'لا رموز بعد. أضف رموزا إلى قائمة المراقبة من صفحة الدراسة.',
  sma50: 'المتوسط 50',
  sma200: 'المتوسط 200',
  shortHistory: (name: string, n: number, need: number) =>
    `${name}: تاريخ غير كافٍ (${n} من ${need})`,
  levelAt: (price: string, pct: string, above: boolean) =>
    `${price}، ${above ? 'أعلى' : 'أدنى'} بنسبة ${pct}%`,
  nearest: (support: string | null, resistance: string | null) =>
    support === null && resistance === null
      ? 'لا يوجد مستوى دعم أو مقاومة في الأسعار المخزنة.'
      : [
          support === null ? 'لا دعم أدنى' : `أقرب دعم ${support}`,
          resistance === null ? 'لا مقاومة أعلى' : `المقاومة ${resistance}`,
        ].join(' · ') + '. حيث انعكس السعر سابقًا، وليس توقعًا.',
  emptyImp: 'لا شيء عالي التأثير منذ آخر إغلاق.',
  impFeeds: (stale: readonly string[], unknown: boolean) =>
    unknown
      ? 'لم تُحمّل حالة المصادر، لذا قد تكون القائمة الفارغة مصدرًا متوقفًا.'
      : stale.length === 0
        ? 'كل المصادر وراء هذه القائمة محدّثة.'
        : `مصادر متأخرة، لذا قد تنقص القائمة عناصر: ${stale.join('، ')}.`,
  emptyNews: 'لا أخبار لقائمتك بعد.',
  emptyFeed: 'لا إيقافات أو تنبيهات أو حركات خلال آخر يومين.',
  loading: 'جار التحميل',
  errTitle: 'تعذر التحميل',
  retry: 'إعادة المحاولة',
  unavailable: 'البيانات غير متاحة',
  noPrice: 'لا يوجد سعر مخزن لهذا الرمز. لا يعرض رقم بدلا من رقم خاطئ.',
  intraday: 'لا تخزن أعمدة اليوم الواحد بعد. اختر 5D أو أطول.',
  ranges: 'مدى الرسم',
  stats: {
    marketCap: 'القيمة السوقية',
    pe: 'مكرر الربحية',
    range52: 'نطاق 52 أسبوعا',
    volume: 'الحجم مقابل المتوسط',
  },
  rangeText: (lo: string, hi: string) => `${lo} إلى ${hi}`,
  paceText: (x: string) => `${x}× المتوسط`,
  why: {
    halt: (reason: string) => `إيقاف تداول${reason ? `: ${reason}` : ''}`,
    filing8k: (labels: string) => `إفصاح 8-K: ${labels}`,
    periodic: (form: string) => `إفصاح ${form}`,
    move: (change: string, vol: string) => `${change} بحجم ${vol}× المعتاد`,
    earnings: (when: string) => `النتائج ${when}`,
  },
  src: {
    sec: 'المستوى 1 · SEC EDGAR',
    halts: 'المستوى 1 · Nasdaq Trader',
    bars: 'المستوى 1 · أعمدة Massive اليومية',
    calendar: 'التقويم · تقديرات الأرباح',
  },
  tier: (n: number) => `المستوى ${n}`,
  belowFold: {
    watchlist: 'قائمة المراقبة',
    sectors: 'القطاعات',
    regime: 'اتساع السوق والنظام',
    calendar: 'التقويم الاقتصادي والأرباح',
    portfolio: 'لمحة المحفظة',
  },
  holdings: (n: number) => `${n} مراكز مفتوحة`,
  preview: {
    lastClose: 'آخر إغلاق',
    asOf: (d: string) => `نهاية اليوم، ${d}`,
    unavailable: 'البيانات غير متاحة',
    open: 'انقر لنظرة سريعة',
  },
  openPortfolio: 'افتح المحفظة',
};
