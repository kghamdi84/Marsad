import {
  Suspense,
  createContext,
  lazy,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { X } from 'lucide-react';
import { Sheet } from './Sheet';
import { useWide } from './Card';
import { t } from '../strings';

// The quick look's contents are their own chunk: they load on the first ticker click, not with the app (bundle
// budget, ADR 0053).
const QuickLookBody = lazy(() =>
  import('./quicklook/QuickLookBody').then((m) => ({ default: m.QuickLookBody })),
);

const x = t.quickLook;

const QuickLookContext = createContext<(ticker: string) => void>(() => undefined);

/** Opens the quick look for a ticker from anywhere under the shell. */
export function useQuickLook() {
  return useContext(QuickLookContext);
}

/**
 * One ticker, tappable everywhere (council batch 1): it opens the quick look, a sheet on a phone and a side panel
 * from 760 px, so the list underneath stays where it was.
 */
export function TickerLink({ ticker, className = '' }: { ticker: string; className?: string }) {
  const open = useQuickLook();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={x.open(ticker)}
      onClick={(e) => {
        e.stopPropagation();
        open(ticker);
      }}
      className={`-mx-1 inline-flex min-h-11 items-center rounded-sm px-1 font-bold text-ink underline decoration-up/50 decoration-1 underline-offset-4 hover:decoration-up tablet:min-h-0 ${className}`}
    >
      {ticker}
    </button>
  );
}

/** Holds which ticker is open and draws the quick look: a sheet on a phone, a side panel from 760 px. */
export function QuickLookProvider({ children }: { children: ReactNode }) {
  const [ticker, setTicker] = useState<string | null>(null);
  const wide = useWide();
  const close = () => setTicker(null);
  useEffect(() => {
    if (!wide || ticker === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTicker(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wide, ticker]);
  return (
    <QuickLookContext.Provider value={setTicker}>
      {children}
      {!wide && (
        <Sheet open={ticker !== null} onClose={close} title={ticker ? x.title(ticker) : ''}>
          {ticker && (
            <Suspense fallback={<p className="text-sm text-ink3">{t.loading}</p>}>
              <QuickLookBody ticker={ticker} />
            </Suspense>
          )}
        </Sheet>
      )}
      {wide && ticker && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-labelledby="quick-look-h"
          className="fixed end-0 top-0 bottom-0 z-[60] flex w-[380px] max-w-full flex-col gap-3 overflow-y-auto border-s border-line bg-raised p-5 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="quick-look-h" className="text-xl font-bold text-ink">
              {x.title(ticker)}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label={x.close}
              className="grid size-11 place-items-center rounded-full bg-bg/50 text-ink"
            >
              <X aria-hidden="true" size={18} />
            </button>
          </div>
          <Suspense fallback={<p className="text-sm text-ink3">{t.loading}</p>}>
            <QuickLookBody ticker={ticker} />
          </Suspense>
        </aside>
      )}
    </QuickLookContext.Provider>
  );
}
