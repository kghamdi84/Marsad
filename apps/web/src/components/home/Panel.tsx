import type { CSSProperties, ReactNode } from 'react';
import { ChevronsDownUp, ChevronsUpDown, GripVertical } from 'lucide-react';
import type { PanelId } from './layout';
import { useHomeWatch } from '../shell/prefs';

const iconBtn =
  'inline-flex size-7 flex-none items-center justify-center rounded-md text-ink3 hover:bg-elev hover:text-ink pointer-coarse:size-11';

/**
 * A Watch panel (home redesign): a 36 px header with a drag handle (drag, or arrow keys to move), the title, an
 * optional control and the collapse button; collapsed it becomes a 44 px rail that expands again on click.
 */
export function Panel({
  id,
  title,
  aside,
  open,
  onToggle,
  onMove,
  onDrop,
  style,
  className = '',
  railVertical,
  children,
  after,
}: {
  id: PanelId;
  title: string;
  aside?: ReactNode;
  open: boolean;
  onToggle: () => void;
  onMove: (dir: -1 | 1) => void;
  onDrop: (dragged: PanelId) => void;
  style?: CSSProperties;
  className?: string;
  /** True when panels sit side by side, so a collapsed one is a tall narrow rail. */
  railVertical: boolean;
  children: ReactNode;
  /** Drawn after the body inside the section (the resize separator). */
  after?: ReactNode;
}) {
  const h = useHomeWatch();
  const hid = `h-${id}`;
  return (
    <section
      aria-labelledby={open ? hid : undefined}
      aria-label={open ? undefined : title}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const dragged = e.dataTransfer.getData('text/x-marsad-panel') as PanelId;
        if (dragged) onDrop(dragged);
      }}
      style={style}
      className={`relative flex min-w-0 flex-col rounded-lg border border-line bg-surface text-[13px] leading-[1.4] text-ink ${className}`}
    >
      {open ? (
        <>
          <div className="flex min-h-9 flex-none items-center gap-1 border-b border-line ps-0.5 pe-1">
            <button
              type="button"
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/x-marsad-panel', id)}
              onKeyDown={(e) => {
                if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
                  e.preventDefault();
                  onMove(-1);
                } else if (['ArrowRight', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault();
                  onMove(1);
                }
              }}
              aria-label={h.move(title)}
              title={h.move(title)}
              className={`${iconBtn} cursor-grab`}
            >
              <GripVertical aria-hidden="true" size={14} strokeWidth={1.6} />
            </button>
            {/* The title keeps its full width; the note beside it gives way first. */}
            <h2
              id={hid}
              className="m-0 flex-1 shrink-0 text-[13px] whitespace-nowrap font-semibold text-ink"
            >
              {title}
            </h2>
            {aside && <span className="flex min-w-0 shrink items-center">{aside}</span>}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded="true"
              aria-label={h.collapse}
              title={h.collapse}
              className={iconBtn}
            >
              <ChevronsDownUp aria-hidden="true" size={14} strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
          {after}
        </>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded="false"
          aria-label={h.expand(title)}
          className={`flex min-h-11 flex-1 items-center gap-2 rounded-lg p-2.5 text-xs font-semibold text-ink2 hover:bg-elev ${
            railVertical ? 'flex-col' : ''
          }`}
        >
          <ChevronsUpDown aria-hidden="true" size={14} strokeWidth={1.6} />
          <span className={railVertical ? '[writing-mode:vertical-rl]' : ''}>{title}</span>
        </button>
      )}
    </section>
  );
}

/** Loading, error and empty states shared by the Watch panels (handoff states sheet). */
export function PanelSkeleton() {
  const h = useHomeWatch();
  return (
    <div className="relative flex flex-col gap-3 p-3">
      {['90%', '60%', '100%', '72%', '84%'].map((w, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="block h-3 rounded bg-sub"
          style={{ width: w }}
        />
      ))}
      <span aria-hidden="true" className="block h-[88px] rounded-md bg-sub" />
      <span role="status" className="sr-only">
        {h.loading}
      </span>
    </div>
  );
}

export function PanelError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const h = useHomeWatch();
  return (
    <div
      role="alert"
      className="m-3 flex flex-col gap-2 rounded-md border border-crit bg-crit-soft p-3"
    >
      <span className="font-semibold text-crit">{h.errTitle}</span>
      <span className="text-ink2">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-7 items-center self-start rounded-md border border-line-strong px-2.5 text-xs font-semibold text-ink pointer-coarse:min-h-11"
      >
        {h.retry}
      </button>
    </div>
  );
}

export function PanelEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="m-3 rounded-md border border-dashed border-line-strong p-4 leading-normal text-ink2">
      {children}
    </div>
  );
}
