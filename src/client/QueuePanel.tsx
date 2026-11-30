import { useRef } from 'react';
import type { Track } from '../shared/types';
import { useExitGhost } from './motionEffects';
import { Icon, sourceNames } from './ui';

interface QueuePanelProps {
  lang: 'zh' | 'en';
  current: Track | null;
  upcoming: Track[];
  sourceLabel: string;
  wraps: boolean;
  onClose: () => void;
  onJump: (track: Track) => void;
  onRemove: (trackId: string) => void;
  onMove: (trackId: string, targetId: string) => void;
  onClear: () => void;
}

/** The play queue: what is on now, what comes next and where it came from. Upcoming rows can be reordered by dragging. */
export function QueuePanel({ lang, current, upcoming, sourceLabel, wraps, onClose, onJump, onRemove, onMove, onClear }: QueuePanelProps) {
  const backdrop = useRef<HTMLDivElement>(null);
  const dragged = useRef<string | null>(null);
  useExitGhost(backdrop);
  const zh = lang === 'zh';
  const title = zh ? '播放队列' : 'Play queue';
  return <div ref={backdrop} className="modal-backdrop queue-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="modal-card queue-panel" role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button onClick={onClose} aria-label={zh ? '关闭' : 'Close'}><Icon name="close" size={18}/></button></header>
      <p className="queue-source">{zh ? '来自' : 'From'} {sourceLabel}{wraps ? (zh ? ' · 播完从头循环' : ' · repeats from the top') : ''}</p>
      {current && <div className="queue-now"><small>{zh ? '正在播放' : 'Now playing'}</small><strong>{current.title}</strong><span>{current.artist}</span></div>}
      <div className="queue-heading"><strong>{zh ? `接下来 · ${upcoming.length} 首` : `Up next · ${upcoming.length}`}</strong>{upcoming.length > 0 && <button className="btn ghost" onClick={onClear}>{zh ? '清空' : 'Clear'}</button>}</div>
      {upcoming.length ? <ol className="queue-list">{upcoming.map(track => <li key={track.id} draggable onDragStart={() => { dragged.current = track.id; }} onDragOver={event => event.preventDefault()} onDrop={() => { if (dragged.current) onMove(dragged.current, track.id); dragged.current = null; }}>
        <button className="queue-track" onClick={() => onJump(track)} title={zh ? '播放' : 'Play'}><strong>{track.title}</strong><small>{track.artist} · {sourceNames[track.source]}</small></button>
        <button className="queue-remove" onClick={() => onRemove(track.id)} aria-label={zh ? `从队列移除 ${track.title}` : `Remove ${track.title}`}><Icon name="close" size={16}/></button>
      </li>)}</ol> : <p className="queue-empty">{zh ? '队列里没有更多歌曲。在任意歌曲上点“下一首播放”即可加入。' : 'Nothing else is queued. Use “Play next” on any song.'}</p>}
    </section>
  </div>;
}
