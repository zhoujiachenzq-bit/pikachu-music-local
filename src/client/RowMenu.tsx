import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface RowMenuItem { label: string; icon: ReactNode; onSelect: () => void; danger?: boolean }

const sheetQuery = '(max-width: 760px)';

/** The row's "more" menu: a small popover on desktop, a bottom sheet on phones. It renders inside the app shell so
    every theme's variables still apply, and outside the scrolling list so it is never clipped. */
export function RowMenu({ items, title, subtitle, trigger }: { items: RowMenuItem[]; title: string; subtitle?: string; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const sheet = typeof window !== 'undefined' && window.matchMedia?.(sheetQuery).matches;

  useLayoutEffect(() => {
    if (!open || sheet || !button.current) return;
    const rect = button.current.getBoundingClientRect();
    const height = items.length * 42 + 12;
    const up = rect.bottom + height + 8 > window.innerHeight && rect.top > height + 8;
    setPlace({ top: up ? rect.top - 4 : rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right), up });
  }, [open, sheet, items.length]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointer = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) close(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); button.current?.focus(); } };
    const onScroll = (event: Event) => { if (!sheet && !menu.current?.contains(event.target as Node)) close(); };
    document.addEventListener('pointerdown', onPointer, true); document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', close);
    menu.current?.querySelector<HTMLButtonElement>('button[role="menuitem"]')?.focus({ preventScroll: true });
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close); };
  }, [open, sheet]);

  const host = button.current?.closest('.app-shell') || (typeof document !== 'undefined' ? document.body : null);
  const list = <div className="row-menu-items">{items.map(item => <button key={item.label} type="button" role="menuitem" className={item.danger ? 'danger' : ''} onClick={() => { setOpen(false); item.onSelect(); }}>{item.icon}<span>{item.label}</span></button>)}</div>;
  const panel = !open || !host ? null : sheet
    ? <div className="row-menu-backdrop" onClick={event => { if (event.target === event.currentTarget) setOpen(false); }}>
        <div ref={menu} className="modal-card row-menu row-menu-sheet" role="menu" aria-label={title}>
          <header><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</header>
          {list}
          <button type="button" className="row-menu-cancel" onClick={() => setOpen(false)}>取消</button>
        </div>
      </div>
    : place && <div ref={menu} className={`modal-card row-menu row-menu-pop ${place.up ? 'up' : ''}`} role="menu" aria-label={title} style={{ top: place.top, right: place.right }}>{list}</div>;

  return <>
    <button ref={button} type="button" className={`row-more-button ${open ? 'active' : ''}`} aria-label="更多" title="更多" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)}>{trigger}</button>
    {panel && createPortal(panel, host!)}
  </>;
}
