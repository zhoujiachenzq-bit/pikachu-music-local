import type { Track, User } from '../shared/types';

export type PlayMode = User['playMode'];

/** What survives a restart: the list, where the listener was, and the tracks they queued by hand. */
export interface QueueState { tracks: Track[]; currentId: string | null; manual: string[] }

function uniqueTracks(tracks: Track[]) {
  const seen = new Set<string>();
  return tracks.filter(track => Boolean(track.id) && !seen.has(track.id) && seen.add(track.id));
}

function shuffle<T>(values: T[], random: () => number) {
  const next = [...values];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [next[index], next[target]] = [next[target], next[index]];
  }
  return next;
}

export class PlaybackQueue {
  private tracks: Track[] = [];
  private currentId: string | null = null;
  private history: string[] = [];
  private historyIndex = -1;
  private shuffleRemaining: string[] = [];
  private lastMode: PlayMode | null = null;
  /** Tracks the listener queued by hand that have not played yet; they ride along when another list starts. */
  private manual: string[] = [];

  constructor(private readonly random: () => number = Math.random) {}

  reset(tracks: Track[], currentId: string, options: { keepManual?: boolean } = {}) {
    const carried = options.keepManual ? this.manual.map(id => this.find(id)).filter((track): track is Track => Boolean(track) && track!.id !== currentId) : [];
    const carriedIds = new Set(carried.map(track => track.id));
    this.tracks = uniqueTracks(tracks).filter(track => !carriedIds.has(track.id));
    if (!this.tracks.some(track => track.id === currentId)) {
      const current = tracks.find(track => track.id === currentId);
      if (current) this.tracks.unshift(current);
    }
    this.currentId = this.tracks.some(track => track.id === currentId) ? currentId : this.tracks[0]?.id || null;
    this.history = this.currentId ? [this.currentId] : [];
    this.historyIndex = this.history.length - 1;
    this.shuffleRemaining = this.buildShuffleCycle();
    this.lastMode = null;
    this.manual = carried.map(track => track.id);
    if (carried.length && this.currentId) {
      const index = this.tracks.findIndex(track => track.id === this.currentId);
      this.tracks.splice(index + 1, 0, ...carried);
      this.shuffleRemaining = [...this.manual, ...this.shuffleRemaining];
    }
  }

  serialize(limit = 500): QueueState {
    const index = Math.max(0, this.tracks.findIndex(track => track.id === this.currentId));
    const start = Math.max(0, Math.min(index - Math.floor(limit / 5), this.tracks.length - limit));
    const tracks = this.tracks.slice(start, start + limit);
    const kept = new Set(tracks.map(track => track.id));
    return { tracks, currentId: this.currentId, manual: this.manual.filter(id => kept.has(id)) };
  }

  /** Brings back a saved queue without starting playback. */
  restore(state: QueueState) {
    if (!state.currentId || !state.tracks.some(track => track.id === state.currentId)) return false;
    this.reset(state.tracks, state.currentId);
    const ids = new Set(this.tracks.map(track => track.id));
    this.manual = state.manual.filter(id => ids.has(id) && id !== this.currentId);
    if (this.manual.length) this.shuffleRemaining = [...this.manual, ...this.shuffleRemaining.filter(id => !this.manual.includes(id))];
    return true;
  }

  isManual(trackId: string) { return this.manual.includes(trackId); }

  get size() { return this.tracks.length; }
  get current() { return this.find(this.currentId); }
  snapshot() { return [...this.tracks]; }

  peek(direction: 1 | -1, mode: PlayMode) {
    if (!this.tracks.length) return null;
    this.prepareMode(mode);
    if (mode !== 'shuffle') return this.sequential(direction);
    if (direction === -1) return this.find(this.history[this.historyIndex - 1]) || this.current;
    const forward = this.find(this.history[this.historyIndex + 1]);
    if (forward) return forward;
    this.ensureShuffleCycle();
    return this.find(this.shuffleRemaining[0]) || this.current;
  }

  move(direction: 1 | -1, mode: PlayMode) {
    if (!this.tracks.length) return null;
    this.prepareMode(mode);
    if (mode !== 'shuffle') {
      const next = this.sequential(direction);
      if (next) this.record(next.id);
      return next;
    }

    if (direction === -1) {
      if (this.historyIndex > 0) this.historyIndex -= 1;
      this.currentId = this.history[this.historyIndex] || this.currentId;
      return this.current;
    }

    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex += 1;
      this.currentId = this.history[this.historyIndex];
      return this.current;
    }

    this.ensureShuffleCycle();
    const nextId = this.shuffleRemaining.shift() || this.currentId;
    if (!nextId) return null;
    if (nextId !== this.currentId || this.tracks.length > 1) this.record(nextId);
    return this.current;
  }

  /** What plays after the current track, in the order the next presses will reach it. */
  upcoming(mode: PlayMode) {
    if (!this.tracks.length) return [];
    if (mode === 'shuffle') {
      const ids = [...this.history.slice(this.historyIndex + 1), ...this.shuffleRemaining];
      return [...new Set(ids)].filter(id => id !== this.currentId).map(id => this.find(id)).filter((track): track is Track => Boolean(track));
    }
    const index = this.tracks.findIndex(track => track.id === this.currentId);
    return this.tracks.slice(index + 1);
  }

  /** Puts a track straight after the current one, in sequence and in shuffle alike. */
  playNext(track: Track) {
    if (!this.currentId) { this.reset([track], track.id); return; }
    if (track.id === this.currentId) return;
    this.withdraw(track.id);
    const index = this.tracks.findIndex(item => item.id === this.currentId);
    this.tracks.splice(index + 1, 0, track);
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.shuffleRemaining.unshift(track.id);
    this.manual.unshift(track.id);
  }

  /** Adds a track to the end of what is coming. */
  append(track: Track) {
    if (!this.currentId) { this.reset([track], track.id); return; }
    if (track.id === this.currentId) return;
    this.withdraw(track.id);
    this.tracks.push(track);
    this.shuffleRemaining.push(track.id);
    this.manual.push(track.id);
  }

  /** Makes a queued track the current one, as if the listener skipped to it. */
  jumpTo(trackId: string) {
    const track = this.find(trackId);
    if (!track) return null;
    this.shuffleRemaining = this.shuffleRemaining.filter(id => id !== trackId);
    this.record(trackId);
    return track;
  }

  /** Moves one upcoming track in front of another, keeping shuffle order in step. */
  moveBefore(trackId: string, targetId: string) {
    if (trackId === targetId || trackId === this.currentId) return;
    const track = this.find(trackId);
    if (!track || !this.find(targetId)) return;
    this.tracks = this.tracks.filter(item => item.id !== trackId);
    this.tracks.splice(this.tracks.findIndex(item => item.id === targetId), 0, track);
    if (this.shuffleRemaining.includes(targetId)) {
      this.shuffleRemaining = this.shuffleRemaining.filter(id => id !== trackId);
      this.shuffleRemaining.splice(this.shuffleRemaining.indexOf(targetId), 0, trackId);
    }
  }

  /** Keeps only the current track. */
  clearUpcoming() {
    const current = this.current;
    this.tracks = current ? [current] : [];
    this.history = current ? [current.id] : [];
    this.historyIndex = this.history.length - 1;
    this.shuffleRemaining = [];
    this.manual = [];
  }

  drop(trackId: string) {
    this.manual = this.manual.filter(id => id !== trackId);
    this.tracks = this.tracks.filter(track => track.id !== trackId);
    this.shuffleRemaining = this.shuffleRemaining.filter(id => id !== trackId);
    this.history = this.history.filter(id => id !== trackId);
    this.historyIndex = Math.min(this.historyIndex, this.history.length - 1);
    if (this.currentId === trackId) this.currentId = this.history[this.historyIndex] || this.tracks[0]?.id || null;
  }

  private withdraw(trackId: string) {
    this.manual = this.manual.filter(id => id !== trackId);
    this.tracks = this.tracks.filter(track => track.id !== trackId);
    this.shuffleRemaining = this.shuffleRemaining.filter(id => id !== trackId);
    const before = this.history.slice(0, this.historyIndex + 1);
    this.history = [...before, ...this.history.slice(this.historyIndex + 1).filter(id => id !== trackId)];
  }

  private find(trackId: string | null | undefined) {
    return trackId ? this.tracks.find(track => track.id === trackId) || null : null;
  }

  private sequential(direction: 1 | -1) {
    if (!this.tracks.length) return null;
    const index = Math.max(0, this.tracks.findIndex(track => track.id === this.currentId));
    return this.tracks[(index + direction + this.tracks.length) % this.tracks.length] || null;
  }

  private buildShuffleCycle() {
    if (this.tracks.length <= 1) return this.tracks.map(track => track.id);
    return shuffle(this.tracks.map(track => track.id).filter(id => id !== this.currentId), this.random);
  }

  private ensureShuffleCycle() {
    if (!this.shuffleRemaining.length) this.shuffleRemaining = this.buildShuffleCycle();
  }

  private prepareMode(mode: PlayMode) {
    if (mode === 'shuffle' && this.lastMode !== 'shuffle') {
      const pending = this.manual.filter(id => id !== this.currentId && this.find(id));
      this.shuffleRemaining = [...pending, ...this.buildShuffleCycle().filter(id => !pending.includes(id))];
    }
    this.lastMode = mode;
  }

  private record(trackId: string) {
    this.currentId = trackId;
    this.manual = this.manual.filter(id => id !== trackId);
    if (this.history[this.historyIndex] === trackId) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(trackId);
    this.historyIndex = this.history.length - 1;
  }
}
