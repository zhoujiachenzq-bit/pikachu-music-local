import { describe, expect, it } from 'vitest';
import type { Track } from '../shared/types';
import { PlaybackQueue } from './playerQueue';

const track = (id: string): Track => ({
  id, source: 'qq', sourceTrackId: id, title: id, artist: '', album: '', duration: 0, coverUrl: null, sourceUrl: null,
});

describe('PlaybackQueue', () => {
  it('keeps a hand-queued track first when entering shuffle after restore or switching lists', () => {
    const queue = new PlaybackQueue(() => 0);
    queue.reset(['a', 'b', 'c'].map(track), 'a');
    queue.playNext(track('next'));
    const saved = queue.serialize();
    const restored = new PlaybackQueue(() => 0);
    restored.restore(saved);
    expect(restored.move(1, 'shuffle')?.id).toBe('next');
    queue.reset(['d', 'e', 'f'].map(track), 'd', { keepManual: true });
    expect(queue.move(1, 'shuffle')?.id).toBe('next');
  });
  it('wraps list navigation in both directions', () => {
    const queue = new PlaybackQueue(); queue.reset(['a', 'b', 'c'].map(track), 'c');
    expect(queue.move(1, 'list')?.id).toBe('a');
    expect(queue.move(-1, 'list')?.id).toBe('c');
  });

  it('uses sequential manual navigation while repeat-one is handled natively', () => {
    const queue = new PlaybackQueue(); queue.reset(['a', 'b'].map(track), 'a');
    expect(queue.move(1, 'loop')?.id).toBe('b');
    expect(queue.move(-1, 'loop')?.id).toBe('a');
  });

  it('plays a complete shuffle cycle without repeats and follows history backwards', () => {
    const queue = new PlaybackQueue(() => 0); queue.reset(['a', 'b', 'c', 'd'].map(track), 'a');
    const cycle = [queue.move(1, 'shuffle')?.id, queue.move(1, 'shuffle')?.id, queue.move(1, 'shuffle')?.id];
    expect(new Set(cycle)).toEqual(new Set(['b', 'c', 'd']));
    const last = cycle[2]; const previous = cycle[1];
    expect(queue.move(-1, 'shuffle')?.id).toBe(previous);
    expect(queue.move(1, 'shuffle')?.id).toBe(last);
  });

  it('rebuilds the shuffle bag when switching from sequential playback', () => {
    const queue = new PlaybackQueue(() => 0); queue.reset(['a', 'b', 'c'].map(track), 'a');
    expect(queue.move(1, 'list')?.id).toBe('b');
    const shuffled = [queue.move(1, 'shuffle')?.id, queue.move(1, 'shuffle')?.id];
    expect(shuffled).not.toContain('b');
    expect(new Set(shuffled)).toEqual(new Set(['a', 'c']));
  });

  it('handles a one-track queue without growing invalid state', () => {
    const queue = new PlaybackQueue(); queue.reset([track('only')], 'only');
    expect(queue.move(1, 'shuffle')?.id).toBe('only');
    expect(queue.move(-1, 'list')?.id).toBe('only');
  });

  it('keeps the original snapshot and can drop an unplayable item', () => {
    const source = ['a', 'b', 'c'].map(track); const queue = new PlaybackQueue(); queue.reset(source, 'a');
    source.splice(1, 2, track('outside'));
    expect(queue.snapshot().map(item => item.id)).toEqual(['a', 'b', 'c']);
    queue.drop('b');
    expect(queue.move(1, 'list')?.id).toBe('c');
  });
  it('plays a queued track next in list order and in shuffle', () => {
    const list = new PlaybackQueue(); list.reset(['a', 'b', 'c'].map(track), 'a');
    list.playNext(track('c'));
    expect(list.upcoming('list').map(item => item.id)).toEqual(['c', 'b']);
    expect(list.move(1, 'list')?.id).toBe('c');
    const shuffled = new PlaybackQueue(() => 0); shuffled.reset(['a', 'b', 'c', 'd'].map(track), 'a');
    shuffled.move(1, 'shuffle'); shuffled.move(-1, 'shuffle');
    shuffled.playNext(track('x'));
    expect(shuffled.move(1, 'shuffle')?.id).toBe('x');
  });

  it('appends, reorders, jumps and clears what is coming', () => {
    const queue = new PlaybackQueue(); queue.reset(['a', 'b', 'c'].map(track), 'a');
    queue.append(track('d')); queue.append(track('b'));
    expect(queue.upcoming('list').map(item => item.id)).toEqual(['c', 'd', 'b']);
    queue.moveBefore('b', 'c');
    expect(queue.upcoming('list').map(item => item.id)).toEqual(['b', 'c', 'd']);
    expect(queue.jumpTo('d')?.id).toBe('d');
    expect(queue.current?.id).toBe('d');
    queue.clearUpcoming();
    expect(queue.snapshot().map(item => item.id)).toEqual(['d']);
    expect(queue.upcoming('shuffle')).toEqual([]);
  });

  it('starts a queue when nothing is playing yet', () => {
    const queue = new PlaybackQueue(); queue.playNext(track('a'));
    expect(queue.current?.id).toBe('a');
  });

  it('carries hand-queued tracks into the next list until they play', () => {
    const queue = new PlaybackQueue(); queue.reset(['a', 'b', 'c'].map(track), 'a');
    queue.playNext(track('x')); queue.append(track('y'));
    queue.reset(['m', 'n'].map(track), 'n', { keepManual: true });
    expect(queue.upcoming('list').map(item => item.id)).toEqual(['x', 'y']);
    expect(queue.move(1, 'list')?.id).toBe('x');
    queue.reset(['p', 'q'].map(track), 'p', { keepManual: true });
    expect(queue.upcoming('list').map(item => item.id)).toEqual(['y', 'q']);
    queue.reset(['r', 's'].map(track), 'r');
    expect(queue.upcoming('list').map(item => item.id)).toEqual(['s']);
  });

  it('saves and restores the queue without losing hand-queued tracks', () => {
    const queue = new PlaybackQueue(); queue.reset(['a', 'b', 'c'].map(track), 'b');
    queue.playNext(track('x'));
    const saved = JSON.parse(JSON.stringify(queue.serialize()));
    const restored = new PlaybackQueue();
    expect(restored.restore(saved)).toBe(true);
    expect(restored.current?.id).toBe('b');
    expect(restored.upcoming('list').map(item => item.id)).toEqual(['x', 'c']);
    expect(restored.isManual('x')).toBe(true);
    expect(new PlaybackQueue().restore({ tracks: [], currentId: 'z', manual: [] })).toBe(false);
    const long = new PlaybackQueue(); long.reset(Array.from({ length: 900 }, (_, i) => track(`t${i}`)), 't800');
    const trimmed = long.serialize();
    expect(trimmed.tracks).toHaveLength(500);
    expect(trimmed.tracks.some(item => item.id === 't800')).toBe(true);
  });
});
