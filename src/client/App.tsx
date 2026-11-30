import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import { EdgeThreads } from './EdgeThreads';
import { Grainient } from './Grainient';
import { ElasticVolume, TiltSurface, usePanelSpotlight } from './interactionEffects';
import { MetallicMark } from './MetallicMark';
import { CoastLyricsSea, HarborLyricsScene, RoomStage } from './RoomScene';
import { SuccessSpark, sparkPoint, useExitGhost, useFadeContent, useReducedMotion, useSuccessSpark } from './motionEffects';
import { api, ApiError, json, SERVICE_CONNECTION_EVENT } from './api';
import { estimateUntimedLyricTime, findActiveLyric, findUntimedLyricStart, lyricCenterOffset, lyricClickSeekTime, parseLrc } from './lyrics';
import { installMediaSessionControls, syncMediaSession, updateMediaMetadata } from './mediaSession';
import { ListeningTracker, type ListeningContext } from './listeningTracker';
import { QueuePanel } from './QueuePanel';
import { PlaybackCache } from './playerCache';
import { onPhonePlaybackAction, phoneApp, searchSources, syncPhonePlayback, tintStatusBar, savePhoneBackup } from './phone';
import { PlaybackQueue, type QueueState } from './playerQueue';
import { SLEEP_TIMER_MINUTES, formatSleepRemaining, useSleepTimer } from './sleepTimer';
import { playbackCandidates } from './playbackRoutes';
import { rangeProgress } from './rangeControl';
import { ImmersiveBackdrop } from './ImmersiveBackdrop';
import { useArtworkAccent } from './artworkPalette';
import { TonePicker, ToneTransitionLayer, type ToneTransitionState } from './TonePicker';
import { DailyStage, Icon, MiniPlayer, MobileNavigation, TrackRow, sourceColors, sourceNames } from './ui';
import { useLyricsSheet } from './lyricsSheet';
import { deriveVisualPalette, mobileSectionForStage, shouldPersistMobileScroll, shouldShowMiniPlayer, stageAfterRecommendationPlay, type MobileSection, type StageMode } from './visualState';
import { DEFAULT_VISUAL_PREFERENCES, TONE_THEMES, readVisualPreferences, resolveToneTheme, writeVisualPreferences, type ToneThemeId, type VisualPreferences } from './visualTheme';
import { SOURCES, type DailyRecommendation, type ImportJob, type MusicSource, type PlaylistDetail, type PlaylistSummary, type ResolvedTrack, type Track, type User } from '../shared/types';
import { PlatformPanel } from './PlatformPanel';
import { AccountSettings } from './AccountSettings';
import { playlistImportRequest } from './importInput';
import { DailyCollections } from './DailyCollections';
import type { PlatformItem } from '../shared/platform';
import { canonicalTrackKey, normalizeTrackText } from '../shared/trackIdentity';

type Lang = 'zh' | 'en';
type Tab = 'daily' | 'results' | 'favorites' | 'playlists';
interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const DEPTH_LYRIC_TONES: readonly string[] = ['paper', 'cobalt'];
const copy = {
  zh: {
    shortcuts: '快捷键：Space 播放/暂停 · ←/→ 跳转 · ↑/↓ 音量 · N/P 切歌 · F 收藏',
    searchTitle: '歌曲搜索', supports: '多平台音源 · 按需选择', placeholder: '输入歌名 / 歌手，回车搜索…', search: '搜索', each: '每个源加载', more: '加载更多',
    idle: '尚未搜索，试试输入“林俊杰”？', now: '正在播放', lyricFx: '点击歌词定位 · 炫酷霓虹', pick: '搜索并播放一首歌吧！', noTrack: '暂未选择歌曲',
    playlist: '播放列表', daily: '每日推荐', results: '搜索结果', favorites: '我的收藏', custom: '自建歌单', newList: '新建歌单', import: '导入歌单', backup: '备份', sync: '同步',
    emptyLyrics: '暂无歌词，试着播放一首支持歌词的歌曲。', swipeForLyrics: '上滑查看歌词', closeLyrics: '收起歌词', empty: '这里还没有歌曲。', login: '登录', register: '注册', username: '用户名', password: '密码',
    createAccount: '创建本地账户', welcome: '欢迎回来', logout: '退出', settings: '账户设置', changePassword: '修改密码', deleteAccount: '删除账户',
    source: '音乐源', publicLink: '公开歌单链接或 ID', startImport: '开始导入', importing: '正在导入', close: '关闭', create: '创建', cancel: '取消', name: '歌单名称',
    add: '加入歌单', searchInList: '搜索歌单内歌曲…', exportData: '导出数据', restoreData: '恢复数据', footer: '本站仅作为学习演示，音乐版权归各平台与原作者所有。',
    noResults: '没有找到歌曲，音乐源可能暂时不可用。', failed: '操作失败', playingFallback: '正在使用替代音源',
    shuffleAll: '随机播放', renameList: '重命名歌单', deleteList: '删除歌单', deleteConfirm: '删除后无法恢复，歌曲本身和“我的收藏”不受影响。', confirmDelete: '删除', saveName: '保存', deletedList: '已删除歌单', renamedList: '歌单已改名', queue: '播放队列', queuedNext: '将在下一首播放：', queuedLater: '已加入播放队列：', searchHistory: '搜索历史', clearHistory: '清除', trySearch: '试试搜索', pickDaily: '今日推荐已就绪，点播放即可开始', resumeFrom: '上次听到 · ', searchFavorites: '搜索收藏的歌曲或歌手…', sortBy: '排序', sortAdded: '最近收藏', sortTitle: '按歌名', sortArtist: '按歌手', noMatch: '没有找到匹配的歌曲', liked: '收藏', recent: '最近播放', editList: '编辑歌单', description: '简介', descriptionHint: '写点什么，比如这张歌单适合什么时候听', savedList: '歌单已更新', recentEmpty: '听满 10 秒的歌会出现在这里', playedTimes: '听过 {n} 次', justNow: '刚刚', minutesAgo: '{n} 分钟前', hoursAgo: '{n} 小时前', daysAgo: '{n} 天前', currentList: '当前列表', compatibility: '兼容连接', loadingTrack: '正在缓冲', listMode: '列表循环', loopMode: '单曲循环', shuffleMode: '随机播放', seekTo: '定位到', estimatedSeekTo: '估算定位到', findingTimedLyrics: '正在从其他音乐源查找精确时间轴…', exactLyricFound: '已补充精确时间轴', estimatedLyricHint: '未找到精确时间轴，将从第一句歌词开始估算位置', estimatedLyricToast: '该歌词无时间轴，已从第一句歌词开始估算定位', seeking: '正在定位', seekUnsupported: '当前音源暂不支持时间定位', returnToLyric: '回到当前歌词', installApp: '安装音乐小屋', generatingDaily: '正在生成今日 30 首…', notInterested: '不感兴趣', retryDaily: '重新生成', dailyHistory: '近 7 天', dailyStage: '今日轮播', backToPlayer: '返回正在播放', playAll: '播放全部'
  },
  en: {
    shortcuts: 'Shortcuts: Space play/pause · ←/→ seek · ↑/↓ volume · N/P track · F favorite',
    searchTitle: 'Song Search', supports: 'Migu / NetEase / QQ / Kuwo', placeholder: 'Song or artist, press Enter…', search: 'Search', each: 'Per source', more: 'Load more',
    idle: 'Search for something you love.', now: 'Now Playing', lyricFx: 'Click lyrics to seek · Neon glow', pick: 'Search and play a song!', noTrack: 'No track selected',
    playlist: 'Playlists', daily: 'Daily', results: 'Results', favorites: 'Favorites', custom: 'My Playlists', newList: 'Create', import: 'Import', backup: 'Backup', sync: 'Sync',
    emptyLyrics: 'No lyrics available for this track.', swipeForLyrics: 'Swipe up for lyrics', closeLyrics: 'Close lyrics', empty: 'Nothing here yet.', login: 'Sign in', register: 'Register', username: 'Username', password: 'Password',
    createAccount: 'Create local account', welcome: 'Welcome back', logout: 'Sign out', settings: 'Account', changePassword: 'Change password', deleteAccount: 'Delete account',
    source: 'Source', publicLink: 'Public playlist URL or ID', startImport: 'Import', importing: 'Importing', close: 'Close', create: 'Create', cancel: 'Cancel', name: 'Playlist name',
    add: 'Add to playlist', searchInList: 'Search in playlist…', exportData: 'Export', restoreData: 'Restore', footer: 'For learning only. Music rights belong to their platforms and creators.',
    noResults: 'No tracks found. A source may be temporarily unavailable.', failed: 'Action failed', playingFallback: 'Using fallback source',
    shuffleAll: 'Shuffle', renameList: 'Rename playlist', deleteList: 'Delete playlist', deleteConfirm: 'This cannot be undone. The songs themselves and your favorites stay.', confirmDelete: 'Delete', saveName: 'Save', deletedList: 'Playlist deleted', renamedList: 'Playlist renamed', queue: 'Play queue', queuedNext: 'Playing next: ', queuedLater: 'Added to queue: ', searchHistory: 'Recent searches', clearHistory: 'Clear', trySearch: 'Try searching', pickDaily: 'Today\u2019s picks are ready. Press play to start.', resumeFrom: 'Last played · ', searchFavorites: 'Search liked songs or artists…', sortBy: 'Sort', sortAdded: 'Recently liked', sortTitle: 'Title', sortArtist: 'Artist', noMatch: 'No matching songs', liked: 'Liked', recent: 'Recent', editList: 'Edit playlist', description: 'Description', descriptionHint: 'What is this playlist for?', savedList: 'Playlist updated', recentEmpty: 'Songs you play for 10 seconds show up here', playedTimes: 'played {n}×', justNow: 'just now', minutesAgo: '{n} min ago', hoursAgo: '{n} h ago', daysAgo: '{n} d ago', currentList: 'Current list', compatibility: 'Compatibility relay', loadingTrack: 'Buffering', listMode: 'List loop', loopMode: 'Repeat one', shuffleMode: 'Shuffle', seekTo: 'Seek to', estimatedSeekTo: 'Estimated seek to', findingTimedLyrics: 'Looking for an exact timeline from other sources…', exactLyricFound: 'Exact lyric timeline found', estimatedLyricHint: 'No exact timeline found; clicks use an estimated position', estimatedLyricToast: 'No lyric timeline; position was estimated from the line number', seeking: 'Seeking', seekUnsupported: 'This source does not currently support seeking', returnToLyric: 'Follow current lyric', installApp: 'Install Music Cottage', generatingDaily: 'Generating today’s 30 tracks…', notInterested: 'Not interested', retryDaily: 'Regenerate', dailyHistory: 'Last 7 days', dailyStage: 'Daily rotation', backToPlayer: 'Back to player', playAll: 'Play all'
  }
} as const;

function formatTime(value: number) {
  if (!Number.isFinite(value)) return '00:00'; const minutes = Math.floor(value / 60); const seconds = Math.floor(value % 60); return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function localDateKey(value = new Date()) {
  const offset = value.getTimezoneOffset() * 60_000; return new Date(value.getTime() - offset).toISOString().slice(0, 10);
}

function startsInMobileLayout() {
  return window.matchMedia('(max-width: 760px)').matches;
}

function normalizeTrack(value: Track): Track {
  return { ...value, id: value.id || `${value.source}:${value.sourceTrackId}`, coverUrl: value.coverUrl || null, sourceUrl: value.sourceUrl || null };
}

function waitForAudioReady(element: HTMLAudioElement, timeoutMs: number): Promise<void> {
  if (element.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('音频地址暂时无法加载，请稍后重试。')); };
    const timer = window.setTimeout(() => { cleanup(); reject(new Error('音频加载超时，正在尝试刷新地址。')); }, timeoutMs);
    const cleanup = () => { window.clearTimeout(timer); element.removeEventListener('loadedmetadata', finish); element.removeEventListener('canplay', finish); element.removeEventListener('error', fail); };
    element.addEventListener('loadedmetadata', finish, { once: true }); element.addEventListener('canplay', finish, { once: true }); element.addEventListener('error', fail, { once: true });
  });
}

function disposeAudio(element: HTMLAudioElement) {
  element.pause(); element.removeAttribute('src'); element.load();
}

function AuthScreen({ onAuth, serviceOnline, retryService }: { onAuth: (user: User) => void; serviceOnline: boolean; retryService: () => void }) {
  const [backgroundMotion, setBackgroundMotion] = useState(() => {
    try { return window.localStorage.getItem('pikachu:login-motion') !== 'off'; } catch { return true; }
  });
  const [mode, setMode] = useState<'login' | 'register'>('login'); const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [confirmPassword, setConfirmPassword] = useState(''); const [inviteCode, setInviteCode] = useState(''); const [registrationOpen, setRegistrationOpen] = useState(false); const [inviteRequired, setInviteRequired] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!serviceOnline) return;
    api<{ registrationOpen: boolean; inviteRequired: boolean }>('/api/config')
      .then(value => { setRegistrationOpen(value.registrationOpen); setInviteRequired(value.inviteRequired); if (!value.registrationOpen) setMode('login'); })
      .catch(() => undefined);
  }, [serviceOnline]);
  const switchMode = (next: 'login' | 'register') => { setMode(next); setPassword(''); setConfirmPassword(''); setError(''); };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (mode === 'register' && password !== confirmPassword) { setError('两次输入的密码不一致。'); return; }
    setBusy(true);
    try {
      const result = await api<{ user: User }>(`/api/auth/${mode}`, json('POST', { username, password, ...(mode === 'register' && inviteRequired ? { inviteCode } : {}) })); onAuth(result.user);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };
  return <main className={`auth-shell auth-${mode}-mode`}>
    <Grainient tone="login" motionEnabled={backgroundMotion} className="auth-grainient"/>
    <aside className="auth-editorial" aria-hidden="true">
      <div className="auth-edition"><span>{mode === 'register' ? '01 / CREATE' : '01 / RETURN'}</span><i/></div>
      <div className="auth-display" key={mode}>
        <span>{mode === 'register' ? 'BUILD' : 'BACK'}</span>
        <span>{mode === 'register' ? 'YOUR' : 'TO'}</span>
        <span><MetallicMark text={mode === 'register' ? 'SOUND.' : 'MUSIC.'} enabled={backgroundMotion}/></span>
      </div>
      <div className="auth-editorial-foot"><b>PIKACHU MUSIC COTTAGE</b><span>IDENTITY · PLAYLIST · MEMORY</span></div>
    </aside>
    <section className="auth-card panel">
      <div className="auth-card-index" aria-hidden="true">ACCESS / 02</div>
      <header className="auth-brand"><div className="brand-mark"><img src="/pikachu.gif" alt="Pikachu"/></div><div><div className="eyebrow">PIKACHU MUSIC</div><strong>音乐小屋</strong></div></header>
      {registrationOpen && <div className="auth-mode-switch" role="tablist" aria-label="账户入口">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>登录</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>注册</button>
      </div>}
      <div className="auth-heading"><span>{mode === 'login' ? 'WELCOME BACK' : 'MAKE IT YOURS'}</span><h1>{mode === 'login' ? '欢迎回来' : '创建你的音乐小屋'}</h1></div>
      {!serviceOnline && <div className="service-notice auth-service-notice" role="alert"><Icon name="warning"/><div><strong>本地音乐服务未启动</strong><small>页面来自缓存，登录和播放暂不可用。</small></div><button type="button" onClick={retryService}>重试</button></div>}
      <form onSubmit={submit}>
        <label><span>{copy.zh.username}</span><input autoFocus value={username} onChange={e => setUsername(e.target.value)} minLength={2} maxLength={24} pattern="[\p{L}\p{N}_.-]+" autoComplete="username" placeholder={mode === 'register' ? '2–24 位用户名' : '输入用户名'}/>{mode === 'register' && <small>可使用中英文、数字、点、横线和下划线</small>}</label>
        <label><span>{copy.zh.password}</span><input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={72} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'register' ? '8–72 位密码' : '输入密码'}/></label>
        {mode === 'register' && <label><span>确认密码</span><input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={8} maxLength={72} autoComplete="new-password" placeholder="再次输入密码"/></label>}
        {mode === 'register' && inviteRequired && <label><span>邀请码</span><input value={inviteCode} onChange={event => setInviteCode(event.target.value)} autoComplete="off" placeholder="输入邀请码"/></label>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn primary wide auth-submit" disabled={busy || !serviceOnline}>{busy ? '处理中…' : mode === 'login' ? copy.zh.login : '创建账户'}</button>
      </form>
      <button type="button" className="auth-motion-toggle" aria-pressed={backgroundMotion} onClick={() => {
        const next = !backgroundMotion; setBackgroundMotion(next);
        try { window.localStorage.setItem('pikachu:login-motion', next ? 'on' : 'off'); } catch { /* Keep the session preference if storage is unavailable. */ }
      }}>背景动效：{backgroundMotion ? '开' : '关'}</button>
    </section>
  </main>;
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const backdrop = useRef<HTMLDivElement>(null);
  useExitGhost(backdrop);
  return <div ref={backdrop} className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}><section className={`modal-card ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button onClick={onClose} aria-label="关闭"><Icon name="close" size={18}/></button></header>{children}</section></div>;
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined); const lang: Lang = user?.language || 'zh'; const t = copy[lang];
  const [serviceOnline, setServiceOnline] = useState(true);
  const [query, setQuery] = useState(''); const [sources, setSources] = useState<MusicSource[]>([...searchSources()]); const [limit, setLimit] = useState(10); const [results, setResults] = useState<Track[]>([]); const [searching, setSearching] = useState(false);
  const [favorites, setFavorites] = useState<Track[]>([]); const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]); const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistDetail | null>(null); const [tab, setTab] = useState<Tab>('daily'); const [playlistFilter, setPlaylistFilter] = useState('');
  const [daily, setDaily] = useState<DailyRecommendation | null>(null); const [dailyFallback, setDailyFallback] = useState<DailyRecommendation | null>(null); const [dailyHistory, setDailyHistory] = useState<DailyRecommendation[]>([]); const [dailyDate, setDailyDate] = useState(localDateKey()); const [dailyLoading, setDailyLoading] = useState(false); const [dailyRefresh, setDailyRefresh] = useState(0);
  const [current, setCurrent] = useState<Track | null>(null); const [pendingTrack, setPendingTrack] = useState<Track | null>(null); const [resolved, setResolved] = useState<ResolvedTrack | null>(null); const [playing, setPlaying] = useState(false); const [resolving, setResolving] = useState(false); const [currentTime, setCurrentTime] = useState(0); const [duration, setDuration] = useState(0); const [seekDraft, setSeekDraft] = useState<number | null>(null); const [volumeDraft, setVolumeDraft] = useState(.8); const [toast, setToast] = useState(''); const [lyricSeekTarget, setLyricSeekTarget] = useState<number | null>(null); const [lyricFollowing, setLyricFollowing] = useState(true); const [findingTimedLyricsFor, setFindingTimedLyricsFor] = useState<string | null>(null); const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [stageMode, setStageMode] = useState<StageMode>(() => startsInMobileLayout() ? 'daily' : 'player'); const [mobileSection, setMobileSection] = useState<MobileSection>('daily'); const [mobileLayout, setMobileLayout] = useState(startsInMobileLayout);
  const [visualPreferences, setVisualPreferences] = useState<VisualPreferences>({ ...DEFAULT_VISUAL_PREFERENCES }); const [previewTone, setPreviewTone] = useState<ToneThemeId | null>(null); const [toneTransition, setToneTransition] = useState<ToneTransitionState | null>(null);
  const reducedMotion = useReducedMotion();
  const motionActive = visualPreferences.motionEnabled && !reducedMotion;
  const [mobileVolumeOpen, setMobileVolumeOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false); const [queueVersion, setQueueVersion] = useState(0); const [resumeTrack, setResumeTrack] = useState<Track | null>(null); const [favoriteFilter, setFavoriteFilter] = useState(''); const [favoriteSort, setFavoriteSort] = useState<'added' | 'title' | 'artist'>('added'); const [renameDescription, setRenameDescription] = useState(''); const [favoritesView, setFavoritesView] = useState<'liked' | 'recent'>('liked'); const [recentTracks, setRecentTracks] = useState<(Track & { lastPlayedAt: string; playCount: number })[] | null>(null);
  const [renameOpen, setRenameOpen] = useState(false); const [renameValue, setRenameValue] = useState(''); const [deleteOpen, setDeleteOpen] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const searchHistoryKey = user ? `pikachu:search-history:v1:${user.id}` : '';
  useEffect(() => { if (!searchHistoryKey) return; try { const saved: unknown = JSON.parse(localStorage.getItem(searchHistoryKey) || '[]'); setSearchHistory(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string').slice(0, 10) : []); } catch { setSearchHistory([]); } }, [searchHistoryKey]);
  const rememberSearch = useCallback((term: string) => setSearchHistory(previous => { const next = [term, ...previous.filter(item => item !== term)].slice(0, 10); try { if (searchHistoryKey) localStorage.setItem(searchHistoryKey, JSON.stringify(next)); } catch { /* storage may be unavailable */ } return next; }), [searchHistoryKey]);
  const clearSearchHistory = () => { setSearchHistory([]); try { if (searchHistoryKey) localStorage.removeItem(searchHistoryKey); } catch { /* storage may be unavailable */ } };
  useEffect(() => { setMobileVolumeOpen(false); }, [mobileSection, stageMode, mobileLayout]);
  usePanelSpotlight(motionActive && !mobileLayout);
  const { burst, celebrate } = useSuccessSpark(motionActive, user?.id);
  const stageSurfaceRef = useRef<HTMLDivElement>(null);
  useFadeContent(stageSurfaceRef, `${stageMode}:${mobileSection}:${user?.id || ''}`, motionActive, true);
  const [createOpen, setCreateOpen] = useState(false); const [newName, setNewName] = useState(''); const [importOpen, setImportOpen] = useState(false); const [importSource, setImportSource] = useState<MusicSource>('netease'); const [importInput, setImportInput] = useState(''); const [importJob, setImportJob] = useState<ImportJob | null>(null); const [accountOpen, setAccountOpen] = useState(false); const [addTrack, setAddTrack] = useState<Track | null>(null);
  const [platformOpen, setPlatformOpen] = useState(false);
  const [platformItem, setPlatformItem] = useState<PlatformItem>();
  const [importSubmitting, setImportSubmitting] = useState(false);
  const [restorePreview, setRestorePreview] = useState<{ data: unknown; favorites: number; playlists: number; tracks: number } | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const importSubmittingRef = useRef(false);
  const audio = useRef<HTMLAudioElement>(null); const lyricBox = useRef<HTMLDivElement>(null); const draggedTrack = useRef<string | null>(null); const activeRequest = useRef(0); const requestedTrack = useRef<Track | null>(null); const committedTrackId = useRef<string | null>(null); const recoveringTrackId = useRef<string | null>(null); const importStream = useRef<EventSource | null>(null); const importReconnectTimer = useRef<number | null>(null); const dailyPollTimer = useRef<number | null>(null); const handledDailyRefresh = useRef(0); const queueContext = useRef<ListeningContext>({ type: 'unknown' }); const playbackCache = useMemo(() => new PlaybackCache(window.localStorage), []); const playbackQueue = useRef(new PlaybackQueue()); const resolveRequests = useRef(new Map<string, Promise<ResolvedTrack>>()); const warmedAudio = useRef(new Map<string, { element: HTMLAudioElement; url: string; usedAt: number }>()); const timedLyricLookups = useRef(new Set<string>()); const pendingLyricSeek = useRef<number | null>(null); const pendingLyricLine = useRef<number | null>(null); const lyricSeekTimer = useRef<number | null>(null); const lyricSeekSequence = useRef(0);
  const toneMidpointTimer = useRef<number | null>(null); const toneFinishTimer = useRef<number | null>(null); const seekDragging = useRef(false); const volumeDragging = useRef(false); const volumeSaveTimer = useRef<number | null>(null);
  const listeningTracker = useMemo(() => new ListeningTracker(payload => {
    void fetch('/api/listening-sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), keepalive: true }).catch(() => undefined);
  }), []);
  const lyrics = useMemo(() => parseLrc(resolved?.lyric || null), [resolved?.lyric]);
  const activeLyric = useMemo(() => findActiveLyric(lyrics, currentTime), [lyrics, currentTime]);
  const hasTimedLyrics = useMemo(() => lyrics.some(line => line.kind !== 'credit' && Number.isFinite(line.time)), [lyrics]);
  const untimedLyricStart = useMemo(() => findUntimedLyricStart(lyrics), [lyrics]);
  const favoriteIds = useMemo(() => new Set(favorites.map(item => item.id)), [favorites]);
  const displayedDaily = daily?.status === 'completed' ? daily : dailyFallback;
  const dailyTracks = displayedDaily?.tracks || [];
  const displayedSeekTime = seekDraft ?? Math.min(currentTime, duration || 0);

  const showToast = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600); }, []);
  const [sleepOpen, setSleepOpen] = useState(false); const sleepLabel = lang === 'zh' ? '定时停播' : 'Sleep timer';
  const sleepTimer = useSleepTimer(useCallback(() => { audio.current?.pause(); showToast(lang === 'zh' ? '定时已到，已停止播放' : 'Sleep timer ended playback'); }, [lang, showToast]));
  const refreshLibrary = useCallback(async () => {
    const [fav, lists] = await Promise.all([api<{ tracks: Track[] }>('/api/favorites'), api<{ playlists: PlaylistSummary[] }>('/api/playlists')]); setFavorites(fav.tracks); setPlaylists(lists.playlists);
  }, []);
  const centerLyricLine = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
    const container = lyricBox.current; if (!container || index < 0) return;
    const target = container.querySelector<HTMLElement>(`[data-line="${index}"]`); if (!target) return;
    const top = lyricCenterOffset(target.offsetTop, target.offsetHeight, container.clientHeight, container.scrollHeight);
    container.scrollTo({ top, behavior });
  }, []);
  // Before the first timed line there is nothing active yet, so hold the opening line in the middle.
  const centerActiveLyric = useCallback((behavior: ScrollBehavior = 'smooth') => centerLyricLine(pendingLyricLine.current ?? Math.max(activeLyric, 0), behavior), [activeLyric, centerLyricLine]);
  const realignLyrics = useRef(() => {});
  const retryService = useCallback(async () => {
    try {
      await api('/api/health'); setServiceOnline(true);
      const result = await api<{ user: User | null }>('/api/auth/me'); if (result.user) setUser(result.user);
    }
    catch { setServiceOnline(false); }
  }, []);
  useEffect(() => {
    api<{ user: User | null }>('/api/auth/me').then(result => { setServiceOnline(true); setUser(result.user); }).catch(error => {
      if (error instanceof ApiError && error.code === 'SERVICE_UNAVAILABLE') setServiceOnline(false);
      setUser(null);
    });
  }, []);
  useEffect(() => {
    const onConnection = (event: Event) => setServiceOnline(Boolean((event as CustomEvent<{ online?: boolean }>).detail?.online));
    const onFocus = () => { void retryService(); };
    window.addEventListener(SERVICE_CONNECTION_EVENT, onConnection); window.addEventListener('online', onFocus); window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => { if (!serviceOnline) void retryService(); }, 12_000);
    return () => { window.clearInterval(timer); window.removeEventListener(SERVICE_CONNECTION_EVENT, onConnection); window.removeEventListener('online', onFocus); window.removeEventListener('focus', onFocus); };
  }, [retryService, serviceOnline]);
  useEffect(() => {
    if (!user) { setVisualPreferences({ ...DEFAULT_VISUAL_PREFERENCES }); setPreviewTone(null); return; }
    setVisualPreferences(readVisualPreferences(window.localStorage, user.id)); setPreviewTone(null);
  }, [user?.id]);
  useEffect(() => () => {
    if (toneMidpointTimer.current !== null) window.clearTimeout(toneMidpointTimer.current);
    if (toneFinishTimer.current !== null) window.clearTimeout(toneFinishTimer.current);
  }, []);
  useEffect(() => { tintStatusBar(); }, [previewTone, visualPreferences.theme, user?.id]);
  useEffect(() => { document.title = user ? `${user.username}的音乐小屋` : '音乐小屋'; }, [user]);
  useEffect(() => { if (user && !volumeDragging.current) setVolumeDraft(user.volume); }, [user?.volume]);
  useEffect(() => () => { if (volumeSaveTimer.current !== null) window.clearTimeout(volumeSaveTimer.current); }, []);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const syncMobileStage = () => {
      setMobileLayout(mobile.matches);
      if (!mobile.matches) return;
      setMobileSection(section => section === 'search' || section === 'library' ? section : mobileSectionForStage(stageMode));
    };
    syncMobileStage(); mobile.addEventListener('change', syncMobileStage);
    return () => mobile.removeEventListener('change', syncMobileStage);
  }, [stageMode]);
  useEffect(() => {
    const capturePrompt = (event: Event) => { event.preventDefault(); setInstallPrompt(event as BeforeInstallPromptEvent); };
    const installed = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', capturePrompt); window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', capturePrompt); window.removeEventListener('appinstalled', installed); };
  }, []);
  useEffect(() => {
    const timers = new Set<number>();
    const createRipple = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !(event.target instanceof Element)) return;
      // Text controls live inside large ripple-enabled panels. Letting the lookup
      // climb past them creates a panel-sized flash whenever the caret is placed.
      if (event.target.closest('input, textarea, select, [contenteditable="true"], [data-success-spark="true"],[data-no-ripple="true"]')) return;
      const target = event.target.closest<HTMLElement>('button, .track-row, .source-grid label, .icon-upload, .search-box, .load-row, .search-mini-list, .now-card, .lyrics, .tabs, .playlist-toolbar, .playlist-content, .play-modes, .import-progress, .add-list, .account-card, .modal-card, .panel, .daily-editorial, .daily-spotlight-card, .mobile-mini-player, .mobile-nav, .tone-panel, .tone-card');
      if (!target || target.matches(':disabled')) return;
      const rect = target.getBoundingClientRect();
      const x = event.clientX - rect.left; const y = event.clientY - rect.top; const size = Math.max(rect.width, rect.height);
      const outer = document.createElement('span'); const inner = document.createElement('span');
      outer.className = 'ripple-circle'; inner.className = 'ripple-circle-inner';
      for (const ripple of [outer, inner]) { ripple.style.left = `${x}px`; ripple.style.top = `${y}px`; }
      outer.style.width = outer.style.height = `${size * 2}px`;
      inner.style.width = inner.style.height = `${size * 1.4}px`;
      target.append(outer, inner);
      const timer = window.setTimeout(() => { outer.remove(); inner.remove(); timers.delete(timer); }, 800);
      timers.add(timer);
    };
    document.addEventListener('pointerdown', createRipple);
    return () => { document.removeEventListener('pointerdown', createRipple); timers.forEach(window.clearTimeout); document.querySelectorAll('.ripple-circle, .ripple-circle-inner').forEach(node => node.remove()); };
  }, []);
  useEffect(() => { if (user) refreshLibrary().catch(() => undefined); }, [user, refreshLibrary]);
  useEffect(() => {
    if (!user || tab !== 'daily') return;
    let cancelled = false; const regenerate = dailyRefresh > handledDailyRefresh.current; handledDailyRefresh.current = dailyRefresh;
    const poll = async (force = false) => {
      try {
        setDailyLoading(true);
        const result = await api<{ daily: DailyRecommendation | null; fallback: DailyRecommendation | null }>(`/api/recommendations/daily?date=${dailyDate}${force ? '&regenerate=true' : ''}`);
        if (cancelled) return; setDaily(result.daily); setDailyFallback(result.fallback);
        if (result.daily?.status === 'completed') {
          setDailyLoading(false); const history = await api<{ history: DailyRecommendation[] }>('/api/recommendations/history'); if (!cancelled) setDailyHistory(history.history); return;
        }
        dailyPollTimer.current = window.setTimeout(() => { void poll(false); }, 2000);
      } catch (error) { if (!cancelled) { setDailyLoading(false); showToast(error instanceof Error ? error.message : t.failed); } }
    };
    void poll(regenerate);
    return () => { cancelled = true; if (dailyPollTimer.current !== null) window.clearTimeout(dailyPollTimer.current); dailyPollTimer.current = null; };
  }, [dailyDate, dailyRefresh, showToast, t.failed, tab, user?.id]);
  useEffect(() => {
    if (!current || !resolved || hasTimedLyrics || timedLyricLookups.current.has(current.id)) return;
    const trackId = current.id; let cancelled = false; timedLyricLookups.current.add(trackId); setFindingTimedLyricsFor(trackId);
    api<{ lyric: string | null; actualSource: MusicSource; exact: boolean }>(`/api/tracks/${encodeURIComponent(trackId)}/lyrics`)
      .then(result => {
        if (cancelled || !result.exact || !result.lyric || !parseLrc(result.lyric).some(line => Number.isFinite(line.time))) return;
        setResolved(previous => {
          if (!previous || previous.id !== trackId) return previous;
          const next = { ...previous, lyric: result.lyric }; playbackCache.rememberResolved(next); return next;
        });
        showToast(`${sourceNames[result.actualSource]} · ${t.exactLyricFound}`);
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setFindingTimedLyricsFor(previous => previous === trackId ? null : previous); });
    return () => { cancelled = true; };
  }, [current, resolved, lyrics, hasTimedLyrics, playbackCache, showToast, t.exactLyricFound]);
  useEffect(() => { if (!selectedPlaylist) return; api<{ playlist: PlaylistDetail }>(`/api/playlists/${encodeURIComponent(selectedPlaylist.id)}`).then(v => setSelectedPlaylist(v.playlist)).catch(() => setSelectedPlaylist(null)); }, [playlists]);
  useEffect(() => { if (lyricFollowing) centerActiveLyric(); }, [activeLyric, centerActiveLyric, lyricFollowing]);
  realignLyrics.current = () => { if (lyricFollowing) centerActiveLyric('auto'); };
  const lyricsSheet = useLyricsSheet(mobileLayout && mobileSection === 'player');
  // Waits for the sheet to finish rising: starting WebGL mid-slide makes the slide stutter.
  const [lyricsDepthReady, setLyricsDepthReady] = useState(false);
  useEffect(() => {
    if (!lyricsSheet.open) { setLyricsDepthReady(false); return; }
    const timer = window.setTimeout(() => setLyricsDepthReady(true), 360);
    return () => window.clearTimeout(timer);
  }, [lyricsSheet.open]);
  useEffect(() => { realignLyrics.current(); }, [lyrics, lyricsSheet.open]);
  // A resize also covers returning to the stage: hidden lyrics report no size, then their real one.
  useEffect(() => {
    const box = lyricBox.current; if (!box) return;
    const observer = new ResizeObserver(() => realignLyrics.current());
    observer.observe(box);
    return () => observer.disconnect();
  }, [stageMode, user?.id]);
  useEffect(() => {
    if (!user) return;
    if (!mobileLayout) {
      document.querySelectorAll<HTMLElement>('[data-mobile-section]').forEach(container => { container.scrollTop = 0; });
      return;
    }
    const container = document.querySelector<HTMLElement>(`[data-mobile-section="${mobileSection}"][data-mobile-active="true"]`);
    if (!container) return;
    const key = `pikachu:mobile-scroll:${user.id}:${mobileSection}`;
    if (!shouldPersistMobileScroll(mobileSection)) {
      container.scrollTop = 0;
      window.localStorage.removeItem(key);
      return;
    }
    let restoring = true; let saveTimer = 0;
    const save = () => window.localStorage.setItem(key, JSON.stringify({ y: container.scrollTop, updatedAt: Date.now() }));
    const onScroll = () => { if (restoring) return; window.clearTimeout(saveTimer); saveTimer = window.setTimeout(save, 120); };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      let target = 0;
      try { const stored = JSON.parse(window.localStorage.getItem(key) || 'null') as { y?: number } | null; if (Number.isFinite(stored?.y)) target = Number(stored?.y); } catch { /* Ignore malformed local state. */ }
      container.scrollTo({ top: Math.min(Math.max(0, target), Math.max(0, container.scrollHeight - container.clientHeight)), behavior: 'auto' }); restoring = false;
    }));
    container.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pagehide', save);
    return () => { window.clearTimeout(saveTimer); save(); container.removeEventListener('scroll', onScroll); window.removeEventListener('pagehide', save); };
  }, [mobileLayout, mobileSection, stageMode, user?.id]);
  useEffect(() => () => {
    if (lyricSeekTimer.current !== null) window.clearTimeout(lyricSeekTimer.current);
    if (importReconnectTimer.current !== null) window.clearTimeout(importReconnectTimer.current);
    if (dailyPollTimer.current !== null) window.clearTimeout(dailyPollTimer.current);
    importStream.current?.close(); importStream.current = null;
    warmedAudio.current.forEach(entry => disposeAudio(entry.element)); warmedAudio.current.clear();
  }, []);
  useEffect(() => {
    const finish = () => listeningTracker.finish('pagehide');
    window.addEventListener('pagehide', finish); return () => { window.removeEventListener('pagehide', finish); finish(); };
  }, [listeningTracker, user?.id]);

  const doSearch = async (append = false, term = query) => {
    const keyword = term.trim(); if (!keyword || !sources.length) return; if (term !== query) setQuery(term); setSearching(true); if (!append) { setResults([]); }
    try { const size = append ? Math.min(30, limit + 10) : limit; const data = await api<{ tracks: Track[]; errors: Record<string, string> }>(`/api/search?q=${encodeURIComponent(keyword)}&sources=${sources.join(',')}&limit=${size}`); setResults(data.tracks.map(normalizeTrack)); if (append) setLimit(size); else rememberSearch(keyword); setTab('results'); }
    catch { showToast(lang === 'zh' ? '暂时没有找到，稍后再试试。' : 'Nothing found right now. Please try again later.'); } finally { setSearching(false); }
  };

  const switchMobileSection = useCallback((section: MobileSection) => {
    setMobileSection(section);
    if (section === 'daily') {
      setDailyDate(localDateKey()); setTab('daily'); setStageMode('daily');
    } else if (section === 'player') {
      setStageMode('player');
    } else if (section === 'search') {
      setTab('results');
    } else if (section === 'library' && tab !== 'favorites' && tab !== 'playlists') {
      setTab('favorites');
    }
  }, [tab]);

  const queue = useMemo(() => tab === 'daily' ? dailyTracks : tab === 'favorites' ? favorites : tab === 'playlists' && selectedPlaylist ? selectedPlaylist.tracks.filter(item => !item.excluded) : results, [tab, dailyTracks, favorites, selectedPlaylist, results]);
  const resolveTrack = useCallback((item: Track, refresh = false) => {
    const normalized = normalizeTrack(item); const requestKey = refresh ? `${normalized.id}:refresh` : normalized.id;
    if (!refresh) { const cached = playbackCache.getResolved(normalized.id); if (cached) return Promise.resolve(cached); }
    else playbackCache.forgetResolved(normalized.id);
    const active = resolveRequests.current.get(requestKey); if (active) return active;
    const request = api<{ track: ResolvedTrack }>(`/api/tracks/${encodeURIComponent(normalized.id)}/resolve`, json('POST', { track: normalized, refresh }))
      .then(data => { const next = playbackCache.withRememberedLyric({ ...data.track, id: normalized.id }); playbackCache.rememberResolved(next); return next; })
      .finally(() => { if (resolveRequests.current.get(requestKey) === request) resolveRequests.current.delete(requestKey); });
    resolveRequests.current.set(requestKey, request); return request;
  }, [playbackCache]);
  const warmTrack = useCallback(async (item: Track) => {
    const normalized = normalizeTrack(item); const existing = warmedAudio.current.get(normalized.id);
    if (existing) { existing.usedAt = Date.now(); return; }
    if (resolveRequests.current.size >= 2 && !resolveRequests.current.has(normalized.id)) return;
    try {
      const next = await resolveTrack(normalized); if (warmedAudio.current.has(normalized.id)) return;
      const element = new Audio(); element.preload = 'auto'; element.src = next.audioUrl;
      const entry = { element, url: next.audioUrl, usedAt: Date.now() }; warmedAudio.current.set(normalized.id, entry);
      if (warmedAudio.current.size > 4) {
        const oldest = [...warmedAudio.current.entries()].filter(([id]) => id !== normalized.id).sort((a, b) => a[1].usedAt - b[1].usedAt)[0];
        if (oldest) { warmedAudio.current.delete(oldest[0]); disposeAudio(oldest[1].element); }
      }
      element.addEventListener('error', () => { if (warmedAudio.current.get(normalized.id) === entry) { warmedAudio.current.delete(normalized.id); disposeAudio(element); } }, { once: true });
      element.load();
    } catch { /* Preloading is best-effort and must never interrupt normal use. */ }
  }, [resolveTrack]);
  const playTrack = useCallback(async (item: Track) => {
    const requestId = ++activeRequest.current; lyricSeekSequence.current += 1; pendingLyricSeek.current = null; pendingLyricLine.current = null; setLyricSeekTarget(null); setSeekDraft(null); seekDragging.current = false; if (lyricSeekTimer.current !== null) window.clearTimeout(lyricSeekTimer.current); lyricSeekTimer.current = null;
    const inFlightAudio = audio.current; if (inFlightAudio && inFlightAudio.dataset.requestId && inFlightAudio.dataset.trackId !== committedTrackId.current) inFlightAudio.pause();
    const normalized = normalizeTrack(item); requestedTrack.current = normalized; setPendingTrack(normalized); setResolving(true);
    try {
      let next = await resolveTrack(normalized); if (requestId !== activeRequest.current) return false;
      const element = audio.current; if (!element) throw new Error('播放器尚未准备好。');
      const previous = { url: element.currentSrc, time: element.currentTime, shouldPlay: !element.paused, trackId: committedTrackId.current };
      const restorePrevious = async () => {
        if (!previous.url) { element.removeAttribute('src'); element.load(); return; }
        element.src = previous.url; element.dataset.requestId = ''; element.dataset.trackId = previous.trackId || ''; const ready = waitForAudioReady(element, 4000); element.load(); await ready.catch(() => undefined);
        try { element.currentTime = previous.time; } catch { /* The restored source may not be seekable yet. */ }
        if (previous.shouldPlay) await element.play().catch(() => undefined);
      };
      const activate = async (candidate: ResolvedTrack) => {
        element.pause(); setPlaying(false); element.preload = 'auto'; element.dataset.requestId = String(requestId); element.dataset.trackId = ''; element.src = candidate.audioUrl;
        const ready = waitForAudioReady(element, 8000); element.load();
        await ready;
        if (requestId !== activeRequest.current) { if (element.dataset.requestId === String(requestId)) await restorePrevious(); return false; }
        element.volume = user?.volume ?? 0.8; element.loop = user?.playMode === 'loop'; element.dataset.trackId = normalized.id; committedTrackId.current = normalized.id;
        listeningTracker.start(normalized.id, queueContext.current, candidate.actualSource, Number.isFinite(element.duration) ? element.duration * 1000 : normalized.duration);
        setCurrent(normalized); setResolved(candidate); setCurrentTime(0); setDuration(Number.isFinite(element.duration) ? element.duration : 0); setPendingTrack(null); requestedTrack.current = null; setResolving(false); setPlaying(false); setLyricFollowing(true);
        const playAttempt = element.play().then(() => ({ ok: true as const })).catch(error => ({ ok: false as const, error }));
        void playAttempt.then(result => {
          if (requestId !== activeRequest.current || element.dataset.trackId !== normalized.id) return false;
          if (result.ok) { setPlaying(true); return true; }
          if ((result.error as DOMException)?.name !== 'AbortError') showToast('歌曲已加载，点击播放按钮即可继续。');
          return false;
        });
        return true;
      };

      const activateWithCompatibility = async (candidate: ResolvedTrack) => {
        const candidates = playbackCandidates(candidate);
        try { return await activate(candidates[0]); }
        catch (directError) { if (!candidates[1]) throw directError; showToast('音频直连失败，正在切换兼容连接…'); return activate(candidates[1]); }
      };

      try { if (await activateWithCompatibility(next)) return true; }
      catch {
        playbackCache.forgetResolved(normalized.id); const expired = warmedAudio.current.get(normalized.id); if (expired) { warmedAudio.current.delete(normalized.id); disposeAudio(expired.element); }
        next = await resolveTrack(normalized, true); if (requestId !== activeRequest.current) return false;
        try { if (await activateWithCompatibility(next)) return true; }
        catch (error) { if (requestId === activeRequest.current && element.dataset.requestId === String(requestId)) await restorePrevious(); throw error; }
      }
      if (requestId === activeRequest.current && element.dataset.requestId === String(requestId)) await restorePrevious();
      return false;
    }
    catch (error) { if (requestId === activeRequest.current) showToast(error instanceof Error ? error.message : t.failed); return false; }
    finally { if (requestId === activeRequest.current) { setResolving(false); setPendingTrack(null); requestedTrack.current = null; } }
  }, [listeningTracker, resolveTrack, showToast, t.failed, user?.playMode, user?.volume]);
  const playFromQueue = useCallback((item: Track, sourceQueue: Track[], context?: ListeningContext) => {
    queueContext.current = context || (sourceQueue === dailyTracks && dailyTracks.length ? { type: 'daily', id: displayedDaily?.id } : sourceQueue === favorites ? { type: 'favorites' } : sourceQueue === results ? { type: 'search', id: query.trim() || null } : selectedPlaylist ? { type: 'playlist', id: selectedPlaylist.id } : { type: 'unknown' });
    playbackQueue.current.reset(sourceQueue.map(normalizeTrack), item.id, { keepManual: true }); return playTrack(item);
  }, [dailyTracks, displayedDaily?.id, favorites, playTrack, query, results, selectedPlaylist]);
  const playRelative = useCallback(async (direction: 1 | -1) => {
    if (!playbackQueue.current.size && queue.length) playbackQueue.current.reset(queue.map(normalizeTrack), (requestedTrack.current || current || queue[0]).id);
    const attempts = Math.min(playbackQueue.current.size, 3); if (!attempts) return false;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const next = playbackQueue.current.move(direction, user?.playMode || 'list'); if (!next) return false;
      if (await playTrack(next)) return true;
      playbackQueue.current.drop(next.id);
    }
    return false;
  }, [queue, current, user?.playMode, playTrack]);
  // Queue edits live in the PlaybackQueue ref; the version bump only redraws the queue panel.
  const touchQueue = () => setQueueVersion(value => value + 1);
  const queueNext = (item: Track) => {
    const track = normalizeTrack(item);
    if (!current && !requestedTrack.current && !resumeTrack) { void playFromQueue(track, [track]); return; }
    if (!playbackQueue.current.size && queue.length) playbackQueue.current.reset(queue.map(normalizeTrack), (requestedTrack.current || current || queue[0]).id);
    playbackQueue.current.playNext(track); touchQueue(); showToast(`${t.queuedNext}${track.title}`);
  };
  // The queue (with hand-queued tracks and where the listener was) survives a restart; it comes back paused.
  const queueStorageKey = user ? `pikachu:queue:v1:${user.id}` : '';
  useEffect(() => {
    setResumeTrack(null);
    playbackQueue.current = new PlaybackQueue();
    queueContext.current = { type: 'unknown' };
    if (!queueStorageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(queueStorageKey) || 'null') as (QueueState & { context?: ListeningContext }) | null;
      if (!saved || !Array.isArray(saved.tracks) || !Array.isArray(saved.manual)) return;
      if (!playbackQueue.current.restore({ tracks: saved.tracks.filter(item => item && typeof item.id === 'string').map(normalizeTrack), currentId: typeof saved.currentId === 'string' ? saved.currentId : null, manual: saved.manual.filter((id): id is string => typeof id === 'string') })) return;
      if (saved.context && typeof saved.context.type === 'string') queueContext.current = saved.context;
      setResumeTrack(playbackQueue.current.current); setQueueVersion(value => value + 1);
    } catch { /* A malformed or missing saved queue just means starting fresh. */ }
  }, [queueStorageKey]);
  useEffect(() => {
    if (!queueStorageKey || !playbackQueue.current.size) return;
    try { localStorage.setItem(queueStorageKey, JSON.stringify({ ...playbackQueue.current.serialize(), context: queueContext.current })); } catch { /* storage may be full or unavailable */ }
  }, [queueStorageKey, current?.id, queueVersion]);
  const queueLater = (item: Track) => {
    const track = normalizeTrack(item);
    if (!current && !requestedTrack.current && !resumeTrack) { void playFromQueue(track, [track]); return; }
    if (!playbackQueue.current.size && queue.length) playbackQueue.current.reset(queue.map(normalizeTrack), (requestedTrack.current || current || queue[0]).id);
    playbackQueue.current.append(track); touchQueue(); showToast(`${t.queuedLater}${track.title}`);
  };
  const playList = (list: Track[], context: ListeningContext, shuffle = false) => {
    if (!list.length) return;
    if (shuffle && user?.playMode !== 'shuffle') void setPreference({ playMode: 'shuffle' });
    void playFromQueue(shuffle ? list[Math.floor(Math.random() * list.length)] : list[0], list, context);
  };
  const queueSourceLabel = (() => { const context = queueContext.current; if (context.type === 'daily') return t.daily; if (context.type === 'favorites') return t.favorites; if (context.type === 'search') return context.id ? `${t.results}“${context.id}”` : t.results; if (context.type === 'playlist') return playlists.find(item => item.id === context.id)?.name || t.custom; if (context.id === 'recent') return t.recent; return t.currentList; })();
  const searchSuggestions = useMemo(() => [...new Set(dailyTracks.map(item => item.artist.split(/[/、,&]/)[0].trim()).filter(Boolean))].slice(0, 8), [dailyTracks]);
  const recoverPlayback = useCallback(async (element: HTMLAudioElement) => {
    const track = current;
    if (!track || element.dataset.trackId !== committedTrackId.current || recoveringTrackId.current === track.id) return false;
    const failedAt = Number.isFinite(element.currentTime) ? element.currentTime : currentTime;
    recoveringTrackId.current = track.id; setResolving(true);
    try {
      playbackCache.forgetResolved(track.id);
      const refreshed = await resolveTrack(track, true);
      if (committedTrackId.current !== track.id || current?.id !== track.id) return false;
      const loadRefreshed = async (candidate: ResolvedTrack) => {
        element.pause(); element.dataset.trackId = ''; element.src = candidate.audioUrl;
        const ready = waitForAudioReady(element, 8000); element.load(); await ready; return candidate;
      };
      const candidates = playbackCandidates(refreshed); let activeResolved: ResolvedTrack;
      try { activeResolved = await loadRefreshed(candidates[0]); }
      catch (directError) { if (!candidates[1]) throw directError; showToast('播放连接中断，正在通过兼容连接恢复…'); activeResolved = await loadRefreshed(candidates[1]); }
      if (committedTrackId.current !== track.id) return false;
      element.dataset.trackId = track.id;
      if (failedAt > 0 && Number.isFinite(element.duration)) {
        try { element.currentTime = Math.min(failedAt, Math.max(0, element.duration - 0.25)); } catch { /* Some live URLs are not seekable. */ }
      }
      setResolved(activeResolved); listeningTracker.setSource(activeResolved.actualSource); setCurrentTime(element.currentTime || failedAt); setDuration(Number.isFinite(element.duration) ? element.duration : 0);
      await element.play();
      if (element.paused || element.ended || element.dataset.trackId !== track.id || committedTrackId.current !== track.id) return false;
      showToast('播放地址已刷新，已从中断位置继续。'); return true;
    } catch (error) {
      if (committedTrackId.current === track.id) {
        listeningTracker.setError(error instanceof Error ? error.name || 'PLAYBACK_ERROR' : 'PLAYBACK_ERROR'); listeningTracker.finish('error');
        showToast(error instanceof Error ? `当前歌曲恢复失败：${error.message}` : '当前歌曲恢复失败，正在跳过。');
        void playRelative(1);
      }
      return false;
    } finally {
      if (recoveringTrackId.current === track.id) recoveringTrackId.current = null;
      setResolving(false);
    }
  }, [current, currentTime, listeningTracker, playbackCache, playRelative, resolveTrack, showToast]);
  const togglePlay = useCallback(() => { const element = audio.current; if (!element) return; if (!current && resumeTrack && playbackQueue.current.current?.id === resumeTrack.id) return void playTrack(resumeTrack); if (!current && queue[0]) return void playFromQueue(queue[0], queue); if (element.paused) void element.play(); else element.pause(); }, [current, resumeTrack, queue, playFromQueue, playTrack]);
  useEffect(() => {
    const candidate = playbackQueue.current.peek(1, user?.playMode || 'list');
    if (candidate && candidate.id !== current?.id) void warmTrack(candidate);
  }, [current, user?.playMode, warmTrack]);
  useEffect(() => { if (audio.current) audio.current.loop = user?.playMode === 'loop'; }, [user?.playMode]);
  useEffect(() => updateMediaMetadata(current, resolved), [current, resolved]);
  useEffect(() => syncPhonePlayback(current, playing), [current?.id, current?.title, current?.artist, playing]);
  useEffect(() => installMediaSessionControls({
    play: () => { if (audio.current?.paused) void audio.current.play(); },
    pause: () => audio.current?.pause(),
    next: () => { void playRelative(1); }, previous: () => { void playRelative(-1); },
    seek: time => { if (audio.current) audio.current.currentTime = Math.min(Math.max(0, time), Number.isFinite(audio.current.duration) ? audio.current.duration : time); },
    seekBy: offset => { if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime + offset); },
  }), [playRelative]);
  useEffect(() => onPhonePlaybackAction(action => {
    if (action === 'next') void playRelative(1);
    else if (action === 'previous') void playRelative(-1);
    else if (action === 'pause') audio.current?.pause();
    else if (audio.current?.paused) void audio.current.play();
  }), [playRelative]);
  useEffect(() => {
    let frame = 0; let lastUpdate = 0;
    const sync = () => {
      const element = audio.current; if (!element || element.dataset.trackId !== committedTrackId.current) return;
      if (pendingLyricSeek.current === null) setCurrentTime(element.currentTime);
      if (Number.isFinite(element.duration)) setDuration(element.duration);
      setPlaying(!element.paused && !element.ended); syncMediaSession(element, !element.paused && !element.ended);
    };
    const tick = (stamp: number) => { frame = 0; if (stamp - lastUpdate >= 200) { lastUpdate = stamp; sync(); } if (playing && document.visibilityState === 'visible') frame = requestAnimationFrame(tick); };
    const visibility = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } sync(); if (document.visibilityState === 'visible' && playing) frame = requestAnimationFrame(tick); };
    sync(); if (playing && document.visibilityState === 'visible') frame = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', visibility); window.addEventListener('focus', sync);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('focus', sync); };
  }, [playing]);
  const applyPendingLyricSeek = useCallback((element: HTMLAudioElement) => {
    const requested = pendingLyricSeek.current; if (requested === null || element.readyState < 1) return;
    const target = Number.isFinite(element.duration) && element.duration > 0 ? Math.min(requested, Math.max(0, element.duration - .05)) : requested;
    if (target !== requested) { pendingLyricSeek.current = target; setLyricSeekTarget(target); }
    try { element.currentTime = target; }
    catch {
      try { const fastSeek = (element as HTMLAudioElement & { fastSeek?: (value: number) => void }).fastSeek; if (typeof fastSeek === 'function') fastSeek.call(element, target); }
      catch { /* loadedmetadata/canplay will retry while the target remains pending */ }
    }
  }, []);
  const finishLyricSeek = useCallback((element: HTMLAudioElement) => {
    const target = pendingLyricSeek.current; if (target === null || Math.abs(element.currentTime - target) > 1.5) return false;
    pendingLyricSeek.current = null; pendingLyricLine.current = null; setLyricSeekTarget(null); if (lyricSeekTimer.current !== null) window.clearTimeout(lyricSeekTimer.current); lyricSeekTimer.current = null; setCurrentTime(element.currentTime); return true;
  }, []);
  const seekToLyric = (time: number, index: number, estimated = false) => {
    const element = audio.current; if (!Number.isFinite(time) || !element || !element.currentSrc) return;
    const seekTime = lyricClickSeekTime(time);
    const sequence = ++lyricSeekSequence.current; pendingLyricSeek.current = seekTime; pendingLyricLine.current = index; centerLyricLine(index, 'auto'); setLyricSeekTarget(seekTime); setCurrentTime(time); setLyricFollowing(true); applyPendingLyricSeek(element);
    if (estimated) showToast(t.estimatedLyricToast);
    if (lyricSeekTimer.current !== null) window.clearTimeout(lyricSeekTimer.current);
    lyricSeekTimer.current = window.setTimeout(() => { const active = audio.current; if (sequence !== lyricSeekSequence.current || !active || pendingLyricSeek.current === null) return; applyPendingLyricSeek(active); window.setTimeout(() => { const latest = audio.current; if (sequence !== lyricSeekSequence.current || !latest || pendingLyricSeek.current === null || finishLyricSeek(latest)) return; pendingLyricSeek.current = null; pendingLyricLine.current = null; setLyricSeekTarget(null); setCurrentTime(latest.currentTime); showToast(t.seekUnsupported); }, 900); }, 11_000);
  };

  const toggleFavorite = async (item: Track, event?: MouseEvent<HTMLButtonElement>) => {
    const point = sparkPoint(event); const removing = favoriteIds.has(item.id);
    try {
      if (removing) await api(`/api/favorites/${encodeURIComponent(item.id)}`, json('DELETE'));
      else await api('/api/favorites', json('POST', item));
      await refreshLibrary(); showToast(removing ? '已取消收藏' : '已添加到收藏');
      if (!removing) celebrate(point);
      return true;
    } catch (error) { showToast(error instanceof Error ? error.message : t.failed); return false; }
  };
  const setPreference = async (patch: Partial<Pick<User, 'language' | 'volume' | 'playMode'>>) => {
    if (!user) return;
    const previous = user; const keys = Object.keys(patch) as Array<keyof typeof patch>;
    setUser(value => value ? { ...value, ...patch } : value);
    try {
      const result = await api<{ user: User }>('/api/auth/preferences', json('PATCH', patch));
      setUser(value => value ? { ...value, ...Object.fromEntries(keys.map(key => [key, result.user[key]])) } : result.user);
    } catch (error) {
      setUser(value => {
        if (!value) return value;
        const patchStillActive = keys.every(key => value[key] === patch[key]);
        return patchStillActive ? { ...value, ...Object.fromEntries(keys.map(key => [key, previous[key]])) } : value;
      });
      showToast(error instanceof Error ? error.message : t.failed);
    }
  };
  const commitSeek = (value: number) => {
    seekDragging.current = false; setSeekDraft(null);
    const element = audio.current; if (!element || !Number.isFinite(value)) return;
    const target = Math.min(Math.max(0, value), Number.isFinite(element.duration) ? element.duration : value);
    try { element.currentTime = target; setCurrentTime(target); } catch { /* A non-seekable stream keeps its real position. */ }
  };
  const saveVolume = (volume: number, delay = 0) => {
    if (volumeSaveTimer.current !== null) window.clearTimeout(volumeSaveTimer.current);
    const persist = () => { volumeSaveTimer.current = null; void setPreference({ volume }); };
    if (delay > 0) volumeSaveTimer.current = window.setTimeout(persist, delay); else persist();
  };
  const dislikeRecommendation = async (item: Track) => {
    const canonicalKey = item.canonicalKey || canonicalTrackKey(item.title, item.artist);
    try {
      await api('/api/recommendations/feedback', json('POST', { canonicalKey, action: 'not_interested', artistKey: normalizeTrackText(item.artist) }));
      const remove = (value: DailyRecommendation | null) => value ? { ...value, tracks: value.tracks.filter(track => (track.canonicalKey || canonicalTrackKey(track.title, track.artist)) !== canonicalKey) } : value;
      setDaily(remove); setDailyFallback(remove); showToast(t.notInterested);
    } catch (error) { showToast(error instanceof Error ? error.message : t.failed); }
  };
  const installApp = async () => { if (!installPrompt) return; await installPrompt.prompt(); const choice = await installPrompt.userChoice; if (choice.outcome === 'accepted') setInstallPrompt(null); };
  const saveVisualPreferences = useCallback((next: VisualPreferences) => {
    setVisualPreferences(next); if (user) writeVisualPreferences(window.localStorage, user.id, next);
  }, [user?.id]);
  const commitToneTheme = useCallback((theme: ToneThemeId, origin: { x: number; y: number }) => {
    setPreviewTone(null); if (theme === visualPreferences.theme) return;
    if (toneMidpointTimer.current !== null) window.clearTimeout(toneMidpointTimer.current);
    if (toneFinishTimer.current !== null) window.clearTimeout(toneFinishTimer.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; const mobile = window.matchMedia('(max-width: 760px)').matches;
    const duration = reduced ? 120 : mobile ? 250 : 460; const midpoint = reduced ? 0 : mobile ? 92 : 168;
    const next = { ...visualPreferences, theme } as VisualPreferences;
    setToneTransition({ id: Date.now(), x: origin.x, y: origin.y, color: TONE_THEMES[theme].canvas, duration, reduced });
    toneMidpointTimer.current = window.setTimeout(() => saveVisualPreferences(next), midpoint);
    toneFinishTimer.current = window.setTimeout(() => setToneTransition(null), duration + 40);
  }, [saveVisualPreferences, visualPreferences]);
  const setMotionEnabled = useCallback((motionEnabled: boolean) => saveVisualPreferences({ ...visualPreferences, motionEnabled }), [saveVisualPreferences, visualPreferences]);
  const setBackgroundArtEnabled = useCallback((backgroundArtEnabled: boolean) => saveVisualPreferences({ ...visualPreferences, backgroundArtEnabled }), [saveVisualPreferences, visualPreferences]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) return;
      if (event.code === 'Space') { event.preventDefault(); togglePlay(); } else if (event.key === 'ArrowRight' && audio.current) audio.current.currentTime += 5; else if (event.key === 'ArrowLeft' && audio.current) audio.current.currentTime -= 5;
      else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && audio.current) {
        event.preventDefault(); const base = audio.current.volume; const next = Math.max(0, Math.min(1, base + (event.key === 'ArrowUp' ? .05 : -.05)));
        audio.current.volume = next; setVolumeDraft(next); saveVolume(next, 180);
      }
      else if (event.key.toLowerCase() === 'n') playRelative(1); else if (event.key.toLowerCase() === 'p') playRelative(-1); else if (event.key.toLowerCase() === 'f' && current) void toggleFavorite(current);
    };
    window.addEventListener('keydown', keydown); return () => window.removeEventListener('keydown', keydown);
  }, [togglePlay, playRelative, current, favoriteIds]);

  const createPlaylist = async () => { if (!newName.trim()) return; try { const result = await api<{ playlist: PlaylistSummary }>('/api/playlists', json('POST', { name: newName })); setCreateOpen(false); setNewName(''); await refreshLibrary(); setTab('playlists'); const detail = await api<{ playlist: PlaylistDetail }>(`/api/playlists/${result.playlist.id}`); setSelectedPlaylist(detail.playlist); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } };
  const renamePlaylist = async () => {
    const name = renameValue.trim(); const description = renameDescription.trim(); if (!selectedPlaylist || !name) return;
    try { await api(`/api/playlists/${encodeURIComponent(selectedPlaylist.id)}`, json('PATCH', { name, description })); setRenameOpen(false); setSelectedPlaylist(value => value && { ...value, name, description }); await refreshLibrary(); showToast(name !== selectedPlaylist.name && description === (selectedPlaylist.description || '') ? t.renamedList : t.savedList); }
    catch (error) { showToast(error instanceof Error ? error.message : t.failed); }
  };
  const deletePlaylist = async () => {
    if (!selectedPlaylist) return; const { id, name } = selectedPlaylist;
    try {
      if (importJob?.playlistId === id) { importStream.current?.close(); importStream.current = null; }
      await api(`/api/playlists/${encodeURIComponent(id)}`, json('DELETE')); setDeleteOpen(false); setSelectedPlaylist(null); setPlaylistFilter(''); await refreshLibrary(); showToast(`${t.deletedList}：${name}`);
    } catch (error) { showToast(error instanceof Error ? error.message : t.failed); }
  };
  const openPlaylist = async (item: PlaylistSummary) => { setTab('playlists'); try { const result = await api<{ playlist: PlaylistDetail }>(`/api/playlists/${item.id}`); setSelectedPlaylist(result.playlist); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } };
  const addToPlaylist = async (playlistId: string, event: MouseEvent<HTMLButtonElement>) => {
    if (!addTrack) return; const point = sparkPoint(event);
    try {
      await api(`/api/playlists/${playlistId}/tracks`, json('POST', addTrack));
      setAddTrack(null); await refreshLibrary(); showToast('已加入歌单'); celebrate(point);
    } catch (error) { showToast(error instanceof Error ? error.message : t.failed); }
  };
  const removeFromPlaylist = async (trackId: string) => { if (!selectedPlaylist) return; await api(`/api/playlists/${selectedPlaylist.id}/tracks/${encodeURIComponent(trackId)}`, json('DELETE')); const result = await api<{ playlist: PlaylistDetail }>(`/api/playlists/${selectedPlaylist.id}`); setSelectedPlaylist(result.playlist); await refreshLibrary(); };
  const reorder = async (targetId: string) => { if (!selectedPlaylist || !draggedTrack.current || targetId === draggedTrack.current) return; const ids = selectedPlaylist.tracks.filter(i => !i.excluded).map(i => i.id); const from = ids.indexOf(draggedTrack.current); const to = ids.indexOf(targetId); ids.splice(to, 0, ids.splice(from, 1)[0]); const result = await api<{ playlist: PlaylistDetail }>(`/api/playlists/${selectedPlaylist.id}/reorder`, json('POST', { trackIds: ids })); setSelectedPlaylist(result.playlist); };

  function watchImport(job: ImportJob, attempt = 0) {
    setImportJob(job); importStream.current?.close();
    if (importReconnectTimer.current !== null) window.clearTimeout(importReconnectTimer.current);
    const finish = async (next: ImportJob) => {
      setImportJob(next);
      if (!['completed', 'partial', 'failed'].includes(next.status)) return false;
      importStream.current?.close(); importStream.current = null;
      if (next.status !== 'failed') {
        await refreshLibrary();
        if (next.playlistId) { const detail = await api<{ playlist: PlaylistDetail }>(`/api/playlists/${next.playlistId}`); setSelectedPlaylist(detail.playlist); setTab('playlists'); }
      }
      return true;
    };
    const stream = new EventSource(`/api/imports/${job.id}/events`); importStream.current = stream;
    stream.onmessage = event => { const next = JSON.parse(event.data) as ImportJob; void finish(next); };
    stream.onerror = () => {
      stream.close(); if (importStream.current === stream) importStream.current = null;
      const delay = Math.min(8000, 750 * (2 ** Math.min(attempt, 4)));
      importReconnectTimer.current = window.setTimeout(async () => {
        try { const result = await api<{ job: ImportJob }>(`/api/imports/${job.id}`); if (!(await finish(result.job))) watchImport(result.job, attempt + 1); }
        catch { watchImport(job, attempt + 1); }
      }, delay);
    };
  }
  const startImport = async () => {
    if (importSubmittingRef.current || ['running', 'queued'].includes(importJob?.status || '')) return;
    importSubmittingRef.current = true; setImportSubmitting(true);
    try { const result = await api<{ job: ImportJob }>('/api/imports', json('POST', playlistImportRequest(importInput, importSource))); watchImport(result.job); }
    catch (error) { showToast(error instanceof Error ? error.message : t.failed); }
    finally { importSubmittingRef.current = false; setImportSubmitting(false); }
  };
  const syncPlaylist = async () => { if (!selectedPlaylist) return; try { const result = await api<{ job: ImportJob }>(`/api/playlists/${selectedPlaylist.id}/sync`, json('POST')); setImportOpen(true); watchImport(result.job); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } };

  const exportBackup = async () => { try { const response = await fetch('/api/backup/export'); if (!response.ok) throw new Error('导出失败'); const data = await response.text(); if (phoneApp) { const result = await savePhoneBackup(data); if (result.saved) showToast('备份已保存'); return; } const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = `music-house-backup-${localDateKey()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } };
  const restoreBackup = async (file: File) => { try { const data = JSON.parse(await file.text()); const preview = await api<{ preview: { favorites: number; playlists: number; tracks: number } }>('/api/backup/restore', json('POST', { mode: 'preview', data })); setRestorePreview({ data, ...preview.preview }); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } };

  const paletteDisplayTrack = current && resolved ? { ...current, title: resolved.title || current.title, artist: resolved.artist || current.artist, album: resolved.album || current.album, coverUrl: resolved.coverUrl || current.coverUrl } : current;
  const paletteSceneTrack = stageMode === 'daily' ? dailyTracks[0] : paletteDisplayTrack;
  const artworkAccent = useArtworkAccent(paletteSceneTrack?.coverUrl);

  const visibleFavorites = useMemo(() => {
    const needle = favoriteFilter.trim().toLowerCase();
    const found = needle ? favorites.filter(item => `${item.title} ${item.artist} ${item.album}`.toLowerCase().includes(needle)) : favorites;
    if (favoriteSort === 'added') return found;
    const collator = new Intl.Collator(lang === 'zh' ? 'zh-Hans-u-co-pinyin' : 'en', { sensitivity: 'base', numeric: true });
    return [...found].sort((a, b) => favoriteSort === 'title' ? collator.compare(a.title, b.title) || collator.compare(a.artist, b.artist) : collator.compare(a.artist, b.artist) || collator.compare(a.title, b.title));
  }, [favorites, favoriteFilter, favoriteSort, lang]);
  const loadRecent = useCallback(async () => {
    try { const data = await api<{ tracks: (Track & { lastPlayedAt: string; playCount: number })[] }>('/api/recent-tracks?limit=100'); setRecentTracks(data.tracks.map(item => ({ ...normalizeTrack(item), lastPlayedAt: item.lastPlayedAt, playCount: item.playCount }))); }
    catch { setRecentTracks(previous => previous || []); }
  }, []);
  useEffect(() => { if (tab === 'favorites' && favoritesView === 'recent') void loadRecent(); }, [tab, favoritesView, loadRecent]);
  const playedAgo = (stamp: string) => {
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(stamp)) / 60_000));
    if (!Number.isFinite(minutes) || minutes < 1) return t.justNow;
    if (minutes < 60) return t.minutesAgo.replace('{n}', String(minutes));
    if (minutes < 1440) return t.hoursAgo.replace('{n}', String(Math.round(minutes / 60)));
    return t.daysAgo.replace('{n}', String(Math.round(minutes / 1440)));
  };
  const recentContext: ListeningContext = { type: 'unknown', id: 'recent' };
  if (user === undefined) return <div className="loading-screen"><div className="loader">⚡</div></div>;
  if (!user) return <AuthScreen onAuth={setUser} serviceOnline={serviceOnline} retryService={() => void retryService()}/>;

  const visiblePlaylistTracks = selectedPlaylist?.tracks.filter(item => !item.excluded && `${item.title} ${item.artist}`.toLowerCase().includes(playlistFilter.toLowerCase())) || [];
  const displayTrack = current && resolved ? { ...current, title: resolved.title || current.title, artist: resolved.artist || current.artist, album: resolved.album || current.album, coverUrl: resolved.coverUrl || current.coverUrl } : current;
  const modeLabel = user.playMode === 'list' ? t.listMode : user.playMode === 'loop' ? t.loopMode : t.shuffleMode;
  const sceneTrack = stageMode === 'daily' ? dailyTracks[0] : displayTrack;
  const activeTone = resolveToneTheme(visualPreferences.theme, previewTone);
  const visualPalette = deriveVisualPalette(sceneTrack, activeTone, artworkAccent);
  const stageProgress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const showMobileMini = shouldShowMiniPlayer(mobileSection, Boolean(current));
  return <div className={`app-shell mobile-section-${mobileSection} ${lyricsSheet.open ? 'lyrics-sheet-open' : ''} ${showMobileMini ? 'has-mobile-mini' : ''} ${previewTone ? 'tone-previewing' : ''} ${visualPreferences.motionEnabled ? 'motion-on' : 'motion-off'}`} data-tone={activeTone} data-background-art={visualPreferences.backgroundArtEnabled ? 'on' : 'off'} style={{ '--track-accent': visualPalette.secondary, '--track-glow': visualPalette.glow, '--artwork-accent': artworkAccent || visualPalette.secondary, '--scene-theme-accent': TONE_THEMES[activeTone].sceneAccent, '--scene-theme-glow': TONE_THEMES[activeTone].sceneGlow } as React.CSSProperties}>
    <EdgeThreads theme={activeTone} enabled={motionActive && !mobileLayout && activeTone === 'cobalt'}/>
    <div className="particle-field" aria-hidden="true">{Array.from({ length: 44 }, (_, i) => {
      const edgeX = ((i * 7) % 23) / 10;
      return <i key={i} style={{
        '--x': `${i % 2 ? 100 - edgeX : edgeX}%`,
        '--y': `${(i * 43) % 97}%`,
        '--d': `${6 + (i % 8) * .7}s`,
        '--delay': `${-(i % 11) * .8}s`,
        '--s': `${1.5 + (i % 4) * .75}px`,
        '--drift-x': `${i % 2 ? -8 - (i % 5) * 2 : 8 + (i % 5) * 2}px`,
        '--drift-y': `${-14 - (i % 6) * 4}px`,
      } as React.CSSProperties}/>;
    })}</div>
    {!serviceOnline && <div className="service-notice app-service-notice" role="alert"><Icon name="warning"/><div><strong>音乐服务连接已中断</strong><small>当前页面可能来自缓存，播放与数据操作会在服务恢复后继续。</small></div><button type="button" onClick={() => void retryService()}>重新连接</button></div>}
    <header className="topbar panel">
      <div className="brand"><div className="logo-ring"><img src="/pikachu.gif" alt="Pikachu"/></div><div><span className="brand-kicker">PIKACHU MUSIC</span><h1>{lang === 'zh' ? `${user.username}的音乐小屋` : `${user.username}'s Music Cottage`}</h1></div></div>
<div className="header-actions"><div className="language" role="group" aria-label={lang === 'zh' ? '界面语言' : 'Interface language'}><button className={lang === 'zh' ? 'active' : ''} aria-pressed={lang === 'zh'} onClick={() => void setPreference({ language: 'zh' })}>中</button><button className={lang === 'en' ? 'active' : ''} aria-pressed={lang === 'en'} onClick={() => void setPreference({ language: 'en' })}>EN</button></div><TonePicker activeTheme={activeTone} committedTheme={visualPreferences.theme} lang={lang} motionEnabled={visualPreferences.motionEnabled} backgroundArtEnabled={visualPreferences.backgroundArtEnabled} onPreview={setPreviewTone} onCommit={commitToneTheme} onMotionChange={setMotionEnabled} onBackgroundArtChange={setBackgroundArtEnabled}/><div className="shortcuts">{t.shortcuts}</div>{!phoneApp && <button className="profile-button" onClick={() => setAccountOpen(true)}><span>{user.username.slice(0, 1).toUpperCase()}</span><b>{user.username}</b></button>}</div>
    </header>

    <main className="workspace">
      <section className="search-panel panel" data-mobile-section="search" data-mobile-active={mobileSection === 'search'}>
        <div className="panel-heading"><h2><Icon name="search" size={21}/>{t.searchTitle}</h2><small>{t.supports}</small></div>
        <button className="platform-launch" aria-label={lang === 'zh' ? '发现歌单、专辑或分享链接' : 'Discover playlists, albums or shared links'} onClick={() => setPlatformOpen(true)}><span className="platform-launch-icon"><Icon name="library" size={22}/></span><span className="platform-launch-copy"><strong>{lang === 'zh' ? '发现音乐' : 'Discover music'}</strong><small>{lang === 'zh' ? '歌单 · 专辑 · 分享链接' : 'Playlists · Albums · Shared links'}</small></span><Icon name="next" size={16}/></button>
        <form className="search-box" onSubmit={event => { event.preventDefault(); void doSearch(); }}><Icon name="search" size={16}/><input aria-label={t.placeholder} value={query} onChange={event => setQuery(event.target.value)} placeholder={t.placeholder}/><button className="btn gold" disabled={searching}>{searching ? '…' : t.search}</button></form>
        <div className="source-grid">{searchSources().map(source => <label key={source} className={sources.includes(source) ? 'checked' : ''} style={{ '--source-color': sourceColors[source] } as React.CSSProperties}><input type="checkbox" checked={sources.includes(source)} onChange={() => setSources(currentSources => currentSources.includes(source) ? currentSources.filter(v => v !== source) : [...currentSources, source])}/><i/>{sourceNames[source]}</label>)}</div>
        <div className="load-row"><span>{t.each}</span><select value={limit} onChange={event => setLimit(Number(event.target.value))}><option>5</option><option>10</option><option>20</option><option>30</option></select><span>首结果</span><button className="btn ghost" onClick={() => void doSearch(true)}>{t.more}</button></div>
        <div className="search-mini-list">{!results.length ? (!query.trim() && (searchHistory.length || searchSuggestions.length) ? <div className="search-starter">{searchHistory.length > 0 && <section><header><strong><Icon name="history" size={15}/>{t.searchHistory}</strong><button className="link-button" onClick={clearSearchHistory}>{t.clearHistory}</button></header><div className="search-chips">{searchHistory.map(term => <button key={term} onClick={() => void doSearch(false, term)}>{term}</button>)}</div></section>}{searchSuggestions.length > 0 && <section><header><strong><Icon name="sparkles" size={15}/>{t.trySearch}</strong></header><div className="search-chips">{searchSuggestions.map(term => <button key={term} onClick={() => void doSearch(false, term)}>{term}</button>)}</div></section>}</div> : <div className="empty-state"><Icon name="sparkles" size={30}/><p>{query && !searching ? t.noResults : t.idle}</p></div>) : results.map(item => <TrackRow key={item.id} item={item} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite={favoriteIds.has(item.id)} onPlay={() => void playFromQueue(item, results)} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onAdd={() => setAddTrack(item)}/>)}</div>
      </section>

      <section className={`player-panel panel stage-mode-${stageMode}`} data-mobile-section={stageMode === 'daily' ? 'daily' : 'player'} data-mobile-active={(mobileSection === 'daily' && stageMode === 'daily') || (mobileSection === 'player' && stageMode === 'player')}>
        {stageMode !== 'daily' && ((activeTone === 'night' || activeTone === 'burgundy' || activeTone === 'harbor' || activeTone === 'comet' || activeTone === 'miku' || activeTone === 'skyroom') ? <RoomStage theme={activeTone} coverUrl={sceneTrack?.coverUrl} motionEnabled={motionActive && (!mobileLayout || mobileSection === 'player')} live={motionActive && visualPreferences.backgroundArtEnabled && !lyricsSheet.open && (mobileLayout ? mobileSection === 'player' : activeTone === 'burgundy' || activeTone === 'harbor' || activeTone === 'night')}/> : (!mobileLayout && <ImmersiveBackdrop theme={activeTone} motionEnabled={visualPreferences.motionEnabled} coverUrl={sceneTrack?.coverUrl} palette={visualPalette} playing={playing} progress={stageProgress} stage={stageMode}/>))}
        <div ref={stageSurfaceRef} className="stage-surface" {...lyricsSheet.touch}>
          {stageMode === 'daily' ? <>
            <div className="panel-heading player-heading"><h2><Icon name="sparkles" size={21}/>{t.dailyStage}</h2><small>{displayedDaily?.date || dailyDate}</small></div>
            <DailyStage theme={activeTone} motionEnabled={motionActive} visible={!mobileLayout || mobileSection === 'daily'} activeTrackId={current?.id} date={displayedDaily?.date || dailyDate} favoriteIds={favoriteIds} lang={lang} loading={dailyLoading} message={daily?.message} pendingTrackId={pendingTrack?.id} playing={playing} tracks={dailyTracks} username={user.username}
              collections={<DailyCollections onOpen={item => { setPlatformItem(item); setPlatformOpen(true); }}/>}
              onPlayAll={() => { const first = dailyTracks[0]; if (first) { setStageMode(stageAfterRecommendationPlay(stageMode)); void playFromQueue(first, dailyTracks, { type: 'daily', id: displayedDaily?.id }); } }}
              onReturnPlayer={() => { setStageMode('player'); setMobileSection('player'); }}
              onRegenerate={() => { setDailyDate(localDateKey()); setDailyRefresh(value => value + 1); }}
              onPlay={item => { setStageMode(stageAfterRecommendationPlay(stageMode)); void playFromQueue(item, dailyTracks, { type: 'daily', id: displayedDaily?.id }); }}
              onWarm={item => void warmTrack(item)} onFavorite={(item, event) => void toggleFavorite(item, event)} onAdd={item => setAddTrack(item)} onDislike={item => void dislikeRecommendation(item)} onPlayNext={item => queueNext(item)} onQueue={item => queueLater(item)}/>
          </> : <>
            <div className="panel-heading player-heading"><h2><Icon name="headphones" size={21}/>{t.now}</h2><small>{resolving && pendingTrack ? `${t.loadingTrack}：${pendingTrack.title}` : resolved?.fallback ? t.playingFallback : lyrics.length && !hasTimedLyrics ? findingTimedLyricsFor === current?.id ? t.findingTimedLyrics : t.estimatedLyricHint : t.lyricFx}</small></div>
            <div className="now-card" data-track-id={current?.id || ''} data-pending-track-id={pendingTrack?.id || ''}>
              <div className={`record-wrap ${playing ? 'spinning' : ''}`}><TiltSurface className="record-tilt" enabled={motionActive} intensity={14} glare touch><span className="record">{displayTrack?.coverUrl ? <img key={displayTrack.coverUrl} src={displayTrack.coverUrl} alt="" draggable={false}/> : <span className="record-center"/>}</span></TiltSurface></div>
              <div className="track-hero"><span className="now-kicker">NOW PLAYING</span><h3>{displayTrack?.title || resumeTrack?.title || t.noTrack}</h3><p>{!displayTrack && resumeTrack ? `${t.resumeFrom}${resumeTrack.artist}` : displayTrack ? `${displayTrack.artist}${resolved?.fallback ? ` · ${sourceNames[resolved.actualSource]}${resolved.backupProvider && !phoneApp ? ' · go-music-api' : ''}` : ''}${resolved?.relayed ? ` · ${t.compatibility}` : ''}` : tab === 'daily' && dailyTracks.length ? t.pickDaily : t.pick}</p>
                <div className="progress-row"><time>{formatTime(displayedSeekTime)}</time><input className="player-range" aria-label="播放进度" type="range" min="0" max={duration || 0} step="0.1" value={displayedSeekTime} disabled={!duration} style={{ '--range-progress': `${rangeProgress(displayedSeekTime, 0, duration)}%` } as CSSProperties} onPointerDown={event => { seekDragging.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); }} onChange={event => { const value = Number(event.target.value); setSeekDraft(value); if (!seekDragging.current) commitSeek(value); }} onPointerUp={event => commitSeek(Number(event.currentTarget.value))} onPointerCancel={() => { seekDragging.current = false; setSeekDraft(null); }} onBlur={event => { if (seekDraft !== null) commitSeek(Number(event.currentTarget.value)); }}/><time>{formatTime(duration)}</time></div>
                <div className="transport"><button aria-label="上一首" onClick={() => void playRelative(-1)}><Icon name="previous" size={14}/></button><button className="play-main" aria-label={playing ? '暂停' : '播放'} onClick={togglePlay}>{resolving ? <span className="button-loader"/> : <Icon name={playing ? 'pause' : 'play'} size={19}/>}</button><button aria-label="下一首" onClick={() => void playRelative(1)}><Icon name="next" size={14}/></button><button className="mobile-volume-toggle" aria-label={lang === 'zh' ? '调节音量' : 'Adjust volume'} aria-expanded={mobileVolumeOpen} aria-controls="player-volume" onClick={() => setMobileVolumeOpen(value => !value)}><Icon name="volume" size={18}/></button><span id="player-volume" className="volume" data-mobile-open={mobileVolumeOpen}><Icon name="volume" size={15}/><ElasticVolume motionEnabled={motionActive} className="player-range" aria-label="音量" type="range" min="0" max="1" step="0.01" value={volumeDraft} style={{ '--range-progress': `${rangeProgress(volumeDraft, 0, 1)}%` } as CSSProperties} onPointerDown={event => { volumeDragging.current = true; event.currentTarget.setPointerCapture?.(event.pointerId); }} onChange={event => { const volume = Number(event.target.value); setVolumeDraft(volume); if (audio.current) audio.current.volume = volume; if (!volumeDragging.current) saveVolume(volume, 180); }} onPointerUp={event => { volumeDragging.current = false; saveVolume(Number(event.currentTarget.value)); }} onPointerCancel={() => { volumeDragging.current = false; if (user) { setVolumeDraft(user.volume); if (audio.current) audio.current.volume = user.volume; } }} onBlur={event => { if (volumeDragging.current) { volumeDragging.current = false; saveVolume(Number(event.currentTarget.value)); } }}/></span></div>
              </div>
              <div className="hero-actions"><button aria-label="收藏" className={current && favoriteIds.has(current.id) ? 'active' : ''} data-success-spark={!(current && favoriteIds.has(current.id))} onClick={event => current && void toggleFavorite(current, event)}><Icon name="heart" size={16} filled={Boolean(current && favoriteIds.has(current.id))}/></button>{!phoneApp && !mobileLayout && <button aria-label="下载" onClick={() => current && window.open(`/api/tracks/${encodeURIComponent(current.id)}/download`, '_blank')}><Icon name="download" size={16}/></button>}<button className="queue-button" aria-label={t.queue} title={t.queue} onClick={() => setQueueOpen(true)}><Icon name="queue" size={16}/></button><button aria-label={sleepLabel} title={sleepLabel} className={sleepTimer.remaining === null ? '' : 'active'} onClick={() => setSleepOpen(true)}><Icon name="timer" size={16}/></button><span>{resolving && pendingTrack ? `${t.loadingTrack} ${pendingTrack.title}` : playing ? '播放中' : '空闲'}{sleepTimer.remaining !== null && ` · ${formatSleepRemaining(sleepTimer.remaining)}`}</span></div>
            </div>
<div ref={lyricsSheet.sheet} className={`lyrics ${lyricsSheet.open ? 'sheet-open' : ''}`}><button type="button" className="lyrics-peek" onClick={lyricsSheet.show}><i/><span>{lyrics[activeLyric]?.text || (lyrics.length ? t.swipeForLyrics : t.emptyLyrics)}</span></button><header className="lyrics-page-bar"><button type="button" aria-label={t.closeLyrics} onClick={lyricsSheet.hide}><Icon name="collapse" size={22}/></button><span><strong>{displayTrack?.title || t.noTrack}</strong><small>{displayTrack?.artist}</small></span></header><div className="lyrics-effects" aria-hidden="true"/>{mobileLayout && activeTone === 'night' && <CoastLyricsSea art={visualPreferences.backgroundArtEnabled} motion={motionActive}/>}{mobileLayout && activeTone === 'harbor' && visualPreferences.backgroundArtEnabled && <HarborLyricsScene live={motionActive && lyricsSheet.open}/>}{lyricsDepthReady &&DEPTH_LYRIC_TONES.includes(activeTone) && <ImmersiveBackdrop theme={activeTone} motionEnabled={visualPreferences.motionEnabled} coverUrl={sceneTrack?.coverUrl} palette={visualPalette} playing={playing} progress={stageProgress} stage="player"/>}{lyricSeekTarget !== null && <div className="lyric-seek-status" role="status">{t.seeking} {formatTime(lyricSeekTarget)}…</div>}{!lyricFollowing && activeLyric >= 0 && <button className="lyric-follow-button" onClick={() => { setLyricFollowing(true); centerActiveLyric(); }}>{t.returnToLyric}</button>}<div className={`lyrics-scroll ${lyrics.length ? '' : 'is-empty'}`} ref={lyricBox} onPointerDown={event => { if (event.pointerType === 'mouse' && event.target === event.currentTarget && lyrics.length) setLyricFollowing(false); }} onTouchMove={() => lyrics.length && setLyricFollowing(false)} onWheel={() => lyrics.length && setLyricFollowing(false)}>{lyrics.length ? lyrics.map((line, index) => { if (line.kind === 'credit') return <div key={`${line.time}-${index}`} data-line={index} data-seekable="false" className="lyric-line credit"><time aria-hidden="true"/><span>{line.text}</span></div>; const exact = Number.isFinite(line.time); const targetTime = exact ? line.time : estimateUntimedLyricTime(index, lyrics.length, duration, untimedLyricStart); const seekable = Number.isFinite(targetTime); return <button type="button" key={`${line.time}-${index}`} data-line={index} data-seekable={seekable} data-estimated={!exact && seekable} className={`lyric-line ${index === activeLyric ? 'active' : ''}`} aria-label={seekable ? `${exact ? '' : '约 '}${formatTime(targetTime)} ${line.text}` : line.text} title={seekable ? `${exact ? t.seekTo : t.estimatedSeekTo} ${formatTime(targetTime)}` : undefined} onClick={() => seekToLyric(targetTime, index, !exact)}><time aria-hidden="true">{seekable ? `${exact ? '' : '≈'}${formatTime(targetTime)}` : ''}</time><span>{line.text}</span></button>; }) : <div className="empty-lyrics"><Icon name="music" size={32}/>{t.emptyLyrics}</div>}</div></div>
          </>}
        </div>
        <audio ref={audio} preload="auto" onPlay={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) { listeningTracker.play(event.currentTarget.currentTime); setPlaying(true); syncMediaSession(event.currentTarget, true); } }} onPause={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) { listeningTracker.pause(event.currentTarget.currentTime, (event.currentTarget.duration || 0) * 1000); setPlaying(false); syncMediaSession(event.currentTarget, false); } }} onLoadedMetadata={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) applyPendingLyricSeek(event.currentTarget); }} onCanPlay={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) applyPendingLyricSeek(event.currentTarget); }} onSeeked={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) finishLyricSeek(event.currentTarget); }} onTimeUpdate={event => { const element = event.currentTarget; if (element.dataset.trackId !== committedTrackId.current) return; if (pendingLyricSeek.current !== null && !finishLyricSeek(element)) return; listeningTracker.tick(element.currentTime, (element.duration || 0) * 1000, !element.paused && !element.ended); setCurrentTime(element.currentTime); syncMediaSession(element, !element.paused && !element.ended); sleepTimer.check(); }} onDurationChange={event => { if (event.currentTarget.dataset.trackId !== committedTrackId.current) return; listeningTracker.tick(event.currentTarget.currentTime, (event.currentTarget.duration || 0) * 1000, false); setDuration(event.currentTarget.duration || 0); applyPendingLyricSeek(event.currentTarget); syncMediaSession(event.currentTarget, !event.currentTarget.paused && !event.currentTarget.ended); }} onError={event => { if (event.currentTarget.dataset.trackId === committedTrackId.current) void recoverPlayback(event.currentTarget); }} onEnded={event => { if (event.currentTarget.dataset.trackId !== committedTrackId.current) return; listeningTracker.tick(event.currentTarget.currentTime, (event.currentTarget.duration || 0) * 1000, true); listeningTracker.finish('ended'); void playRelative(1); }}/>
      </section>

      <section className="playlist-panel panel" data-mobile-section="library" data-mobile-active={mobileSection === 'library'}>
        <div className="panel-heading"><h2><Icon name="library" size={21}/>{t.playlist}</h2></div>
        <div className="tabs">{(['daily', 'results', 'favorites', 'playlists'] as Tab[]).map(value => <button key={value} data-tab={value} aria-pressed={tab === value} className={tab === value ? 'active' : ''} onClick={() => { if (value === 'daily') { if (tab !== 'daily') setDailyDate(localDateKey()); setStageMode('daily'); } else setStageMode('player'); setTab(value); }}><Icon name={value === 'daily' ? 'sparkles' : value === 'results' ? 'search' : value === 'favorites' ? 'heart' : 'library'} size={19}/><span>{value === 'daily' ? t.daily : value === 'results' ? t.results : value === 'favorites' ? t.favorites : t.custom}</span></button>)}</div>
        <div className="playlist-toolbar">
          <strong>{tab === 'daily' ? `${t.daily} · ${displayedDaily?.date || dailyDate}` : tab === 'results' ? t.results : tab === 'favorites' ? t.favorites : selectedPlaylist?.name || t.custom}</strong>
          {tab === 'daily' && <div className="daily-tools"><select aria-label={t.dailyHistory} value={dailyDate} onChange={event => setDailyDate(event.target.value)}><option value={localDateKey()}>{localDateKey()}</option>{dailyHistory.filter(item => item.date !== localDateKey()).map(item => <option key={item.date} value={item.date}>{item.date}</option>)}</select><button title={t.retryDaily} disabled={dailyLoading} onClick={() => { setDailyDate(localDateKey()); setDailyRefresh(value => value + 1); }}><Icon name="sync" size={13}/></button></div>}
          {tab === 'playlists' && <div><button title={t.newList} onClick={() => setCreateOpen(true)}><Icon name="add" size={13}/></button><button title={t.import} onClick={() => { setImportOpen(true); setImportJob(null); }}><Icon name="import" size={13}/></button>{<><button title={t.backup} onClick={() => void exportBackup()}><Icon name="backup" size={13}/></button><label className="icon-upload" title={t.restoreData}><Icon name="restore" size={13}/><input type="file" accept="application/json" onChange={event => event.target.files?.[0] && void restoreBackup(event.target.files[0])}/></label></>}{selectedPlaylist?.source && <button title={t.sync} onClick={() => void syncPlaylist()}><Icon name="sync" size={13}/></button>}{selectedPlaylist && <><button className="toolbar-rename" title={t.editList} aria-label={t.editList} onClick={() => { setRenameValue(selectedPlaylist.name); setRenameDescription(selectedPlaylist.description || ''); setRenameOpen(true); }}><Icon name="edit" size={13}/></button><button className="toolbar-delete" title={t.deleteList} aria-label={t.deleteList} onClick={() => setDeleteOpen(true)}><Icon name="trash" size={13}/></button></>}</div>}
        </div>
        <div className="playlist-content">
          {tab === 'daily' && <>{dailyLoading && daily?.status !== 'completed' && <div className="daily-status"><Icon name="sparkles" size={20}/><strong>{t.generatingDaily}</strong><small>{dailyFallback ? `正在生成，先显示 ${dailyFallback.date} 的推荐` : daily?.message || '首次生成需要连接音乐源，请稍候'}</small></div>}{dailyTracks.length ? dailyTracks.map(item => <TrackRow key={item.id} item={item} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite={favoriteIds.has(item.id)} reason={item.reason} onPlay={() => void playFromQueue(item, dailyTracks, { type: 'daily', id: displayedDaily?.id })} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onAdd={() => setAddTrack(item)} onDislike={() => void dislikeRecommendation(item)}/>) : !dailyLoading && <div className="empty-state"><Icon name="sparkles" size={28}/><p>{daily?.message || t.generatingDaily}</p><button className="btn ghost" onClick={() => setDailyRefresh(value => value + 1)}>{t.retryDaily}</button></div>}</>}
          {tab === 'results' && (results.length ? results.map(item => <TrackRow key={item.id} item={item} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite={favoriteIds.has(item.id)} onPlay={() => void playFromQueue(item, results)} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onAdd={() => setAddTrack(item)}/>) : <div className="empty-state"><Icon name="search" size={28}/><p>{t.empty}</p></div>)}
          {tab === 'favorites' && <div className="view-switch" role="tablist">{(['liked', 'recent'] as const).map(view => <button key={view} type="button" role="tab" aria-selected={favoritesView === view} className={favoritesView === view ? 'active' : ''} onClick={() => setFavoritesView(view)}><Icon name={view === 'liked' ? 'heart' : 'history'} size={15}/>{view === 'liked' ? t.liked : t.recent}</button>)}</div>}{tab === 'favorites' && favoritesView === 'recent' && (recentTracks === null ? <div className="empty-state"><span className="button-loader"/></div> : recentTracks.length ? <><div className="list-actions"><button className="btn primary" onClick={() => playList(recentTracks, recentContext)}><Icon name="play" size={15}/>{t.playAll}</button><span className="list-count">{recentTracks.length} {lang === 'zh' ? '首' : 'songs'}</span></div>{recentTracks.map(item => <TrackRow key={item.id} item={{ ...item, album: '' }} reason={`${playedAgo(item.lastPlayedAt)}${item.playCount > 1 ? ` · ${t.playedTimes.replace('{n}', String(item.playCount))}` : ''}`} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite={favoriteIds.has(item.id)} onPlay={() => void playFromQueue(item, recentTracks, recentContext)} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onAdd={() => setAddTrack(item)}/>)}</> : <div className="empty-state"><Icon name="history" size={28}/><p>{t.recentEmpty}</p></div>)}{tab === 'favorites' && favoritesView === 'liked' && (favorites.length ? <><div className="list-actions"><button className="btn primary" onClick={() => playList(visibleFavorites, { type: 'favorites' })}><Icon name="play" size={15}/>{t.playAll}</button><button className="btn ghost" onClick={() => playList(visibleFavorites, { type: 'favorites' }, true)}><Icon name="shuffle" size={15}/>{t.shuffleAll}</button><span className="list-count">{favoriteFilter.trim() ? `${visibleFavorites.length} / ${favorites.length}` : favorites.length} {lang === 'zh' ? '首' : 'songs'}</span></div><div className="list-tools"><input className="playlist-search" type="search" value={favoriteFilter} onChange={event => setFavoriteFilter(event.target.value)} placeholder={t.searchFavorites} aria-label={t.searchFavorites}/><select className="list-sort" value={favoriteSort} onChange={event => setFavoriteSort(event.target.value as typeof favoriteSort)} aria-label={t.sortBy}><option value="added">{t.sortAdded}</option><option value="title">{t.sortTitle}</option><option value="artist">{t.sortArtist}</option></select></div>{!visibleFavorites.length && <p className="list-no-match">{t.noMatch}</p>}{visibleFavorites.map(item => <TrackRow key={item.id} item={item} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite onPlay={() => void playFromQueue(item, visibleFavorites, { type: 'favorites' })} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onAdd={() => setAddTrack(item)}/>)}</> : <div className="empty-state"><Icon name="heart" size={28}/><p>{t.empty}</p></div>)}
          {tab === 'playlists' && <>{playlists.length ? <div className="playlist-cards">{playlists.map(item => <button key={item.id} className={selectedPlaylist?.id === item.id ? 'active' : ''} onClick={() => void openPlaylist(item)}>{item.coverUrl ? <img src={item.coverUrl} alt=""/> : <span><Icon name="music" size={18}/></span>}<b>{item.name}</b><small>{item.trackCount} 首 {item.source ? `· ${sourceNames[item.source]}` : ''}</small></button>)}</div> : <div className="empty-state"><Icon name="add" size={28}/><p>{t.empty}</p></div>}
            {selectedPlaylist && <>{selectedPlaylist.description && <p className="playlist-description" title={selectedPlaylist.description}>{selectedPlaylist.description}</p>}<div className="list-actions"><button className="btn primary" onClick={() => playList(selectedPlaylist.tracks.filter(track => !track.excluded), { type: 'playlist', id: selectedPlaylist.id })}><Icon name="play" size={15}/>{t.playAll}</button><button className="btn ghost" onClick={() => playList(selectedPlaylist.tracks.filter(track => !track.excluded), { type: 'playlist', id: selectedPlaylist.id }, true)}><Icon name="shuffle" size={15}/>{t.shuffleAll}</button></div><input className="playlist-search" value={playlistFilter} onChange={event => setPlaylistFilter(event.target.value)} placeholder={t.searchInList}/><div className="selected-tracks">{visiblePlaylistTracks.map(item => <TrackRow key={item.id} item={item} active={current?.id === item.id} pending={pendingTrack?.id === item.id} favorite={favoriteIds.has(item.id)} draggable onDragStart={() => { draggedTrack.current = item.id; }} onDrop={() => void reorder(item.id)} onPlay={() => void playFromQueue(item, selectedPlaylist.tracks.filter(track => !track.excluded))} onWarm={() => void warmTrack(item)} onFavorite={event => void toggleFavorite(item, event)} onPlayNext={() => queueNext(item)} onQueue={() => queueLater(item)} onRemove={() => void removeFromPlaylist(item.id)}/>)}</div></>}
          </>}
        </div>
        <div className="play-modes"><button className={user.playMode === 'list' ? 'active' : ''} title={t.listMode} onClick={() => void setPreference({ playMode: 'list' })}><Icon name="repeat" size={13}/></button><button className={user.playMode === 'loop' ? 'active' : ''} title={t.loopMode} onClick={() => void setPreference({ playMode: 'loop' })}><Icon name="repeatOne" size={13}/></button><button className={user.playMode === 'shuffle' ? 'active' : ''} title={t.shuffleMode} onClick={() => void setPreference({ playMode: 'shuffle' })}><Icon name="shuffle" size={13}/></button><span>{modeLabel}</span></div>
      </section>
    </main>
    {showMobileMini && current && <MiniPlayer
      track={displayTrack || current}
      playing={playing}
      resolving={resolving}
      onToggle={togglePlay}
      onOpen={() => switchMobileSection('player')}
    />}
    <MobileNavigation active={mobileSection} lang={lang} playing={playing} onChange={switchMobileSection}/>
    <footer>{t.footer}</footer>

    {platformOpen && <PlatformPanel initialItem={platformItem} favoriteIds={favoriteIds} onFavorite={track => toggleFavorite(track)} onClose={() => { setPlatformOpen(false); setPlatformItem(undefined); }} onSaved={playlist => { setSelectedPlaylist(playlist); setPlaylistFilter(''); setTab('playlists'); if (mobileLayout) setMobileSection('library'); void refreshLibrary().catch(() => showToast('歌单已保存，列表刷新失败，请稍后重试。')); }} onPlay={(track, queue) => void playFromQueue(track, queue)}/>}
    {restorePreview && <Modal title="恢复备份" onClose={() => { if (!restoreBusy) setRestorePreview(null); }}><p>合并 {restorePreview.favorites} 个收藏、{restorePreview.playlists} 个歌单、{restorePreview.tracks} 首歌曲。现有数据保留。</p><div className="modal-actions"><button className="btn ghost" disabled={restoreBusy} onClick={() => setRestorePreview(null)}>取消</button><button className="btn primary" disabled={restoreBusy} onClick={async () => { if (restoreBusy) return; setRestoreBusy(true); try { await api('/api/backup/restore', json('POST', { mode: 'merge', data: restorePreview.data })); await refreshLibrary(); setRestorePreview(null); showToast('数据恢复完成'); } catch (error) { showToast(error instanceof Error ? error.message : t.failed); } finally { setRestoreBusy(false); } }}>{restoreBusy ? '恢复中…' : '确认恢复'}</button></div></Modal>}
    {createOpen && <Modal title={t.newList} onClose={() => setCreateOpen(false)}><label className="modal-label">{t.name}<input autoFocus value={newName} onChange={event => setNewName(event.target.value)} onKeyDown={event => event.key === 'Enter' && void createPlaylist()}/></label><div className="modal-actions"><button className="btn ghost" onClick={() => setCreateOpen(false)}>{t.cancel}</button><button className="btn primary" onClick={() => void createPlaylist()}>{t.create}</button></div></Modal>}
    {importOpen && <Modal title={t.import} onClose={() => setImportOpen(false)} wide><div className="source-pickers">{SOURCES.map(source => <button key={source} className={importSource === source ? 'active' : ''} style={{ '--source-color': sourceColors[source] } as React.CSSProperties} onClick={() => setImportSource(source)}><i/>{sourceNames[source]}</button>)}</div><label className="modal-label">{t.publicLink}<input value={importInput} onChange={event => setImportInput(event.target.value)} placeholder="https://… 或数字 ID"/></label>{importJob && <div className={`import-progress ${importJob.status}`}><div><span style={{ width: `${importJob.progress}%` }}/></div><strong>{importJob.message}</strong><small>{importJob.processed}/{importJob.total || '?'} · {importJob.status}</small>{importJob.failures.length > 0 && <details><summary>失败详情</summary>{importJob.failures.map((item, i) => <p key={i}>{item.track ? `${item.track}: ` : ''}{item.reason}</p>)}</details>}</div>}<div className="modal-actions"><button className="btn ghost" onClick={() => setImportOpen(false)}>{t.close}</button><button className="btn primary" disabled={!importInput.trim() || importSubmitting || ['running', 'queued'].includes(importJob?.status || '')} onClick={() => void startImport()}>{importSubmitting || ['running', 'queued'].includes(importJob?.status || '') ? t.importing : t.startImport}</button></div></Modal>}
    {addTrack && <Modal title={t.add} onClose={() => setAddTrack(null)}><div className="add-list">{playlists.length ? playlists.map(item => <button key={item.id} data-success-spark="true" onClick={event => void addToPlaylist(item.id, event)}>{item.coverUrl ? <img src={item.coverUrl} alt=""/> : <span><Icon name="music" size={22}/></span>}<b>{item.name}</b><small>{item.trackCount} 首</small></button>) : <p>{t.empty}</p>}</div><div className="modal-actions"><button className="btn ghost" onClick={() => setAddTrack(null)}>{t.cancel}</button><button className="btn primary" onClick={() => { setAddTrack(null); setCreateOpen(true); }}>{t.newList}</button></div></Modal>}
    {sleepOpen && <Modal title={sleepLabel} onClose={() => setSleepOpen(false)}><div className="sleep-timer">{sleepTimer.remaining !== null && <p>{lang === 'zh' ? '还有' : 'Stopping in'} <strong>{formatSleepRemaining(sleepTimer.remaining)}</strong>{lang === 'zh' ? ' 后停止播放' : ''}</p>}<div className="sleep-options">{SLEEP_TIMER_MINUTES.map(minutes => <button key={minutes} className="btn" onClick={() => { sleepTimer.start(minutes); setSleepOpen(false); showToast(lang === 'zh' ? `${minutes} 分钟后停止播放` : `Stopping in ${minutes} min`); }}>{lang === 'zh' ? `${minutes} 分钟` : `${minutes} min`}</button>)}</div>{sleepTimer.remaining !== null && <button className="btn ghost wide" onClick={() => { sleepTimer.cancel(); setSleepOpen(false); }}>{lang === 'zh' ? '取消定时' : 'Cancel timer'}</button>}</div></Modal>}{accountOpen && <Modal title={t.settings} onClose={() => setAccountOpen(false)}><AccountSettings user={user} lang={lang} onInstall={installPrompt ? () => void installApp() : undefined} onSignedOut={() => { setAccountOpen(false); setUser(null); }}/></Modal>}
    {renameOpen && selectedPlaylist && <Modal title={t.editList} onClose={() => setRenameOpen(false)}><label className="modal-label">{t.name}<input autoFocus maxLength={60} value={renameValue} onChange={event => setRenameValue(event.target.value)} onKeyDown={event => event.key === 'Enter' && void renamePlaylist()}/></label><label className="modal-label">{t.description}<textarea className="modal-textarea" maxLength={500} rows={4} value={renameDescription} placeholder={t.descriptionHint} onChange={event => setRenameDescription(event.target.value)}/><small className="modal-counter">{renameDescription.length} / 500</small></label><div className="modal-actions"><button className="btn ghost" onClick={() => setRenameOpen(false)}>{t.cancel}</button><button className="btn primary" disabled={!renameValue.trim()} onClick={() => void renamePlaylist()}>{t.saveName}</button></div></Modal>}
    {deleteOpen && selectedPlaylist && <Modal title={t.deleteList} onClose={() => setDeleteOpen(false)}><p className="modal-message"><strong>{selectedPlaylist.name}</strong><br/>{t.deleteConfirm}</p><div className="modal-actions"><button className="btn ghost" onClick={() => setDeleteOpen(false)}>{t.cancel}</button><button className="btn primary danger" onClick={() => void deletePlaylist()}>{t.confirmDelete}</button></div></Modal>}
    {queueOpen && <QueuePanel lang={lang} current={displayTrack || current || resumeTrack} upcoming={playbackQueue.current.upcoming(user.playMode)} sourceLabel={queueSourceLabel} wraps={user.playMode === 'list'} onClose={() => setQueueOpen(false)} onJump={track => { const next = playbackQueue.current.jumpTo(track.id); touchQueue(); if (next) void playTrack(next); }} onRemove={trackId => { playbackQueue.current.drop(trackId); touchQueue(); }} onMove={(trackId, targetId) => { playbackQueue.current.moveBefore(trackId, targetId); touchQueue(); }} onClear={() => { playbackQueue.current.clearUpcoming(); touchQueue(); }}/>}
    {toast && <div className="toast" role="status">⚡ {toast}</div>}
    <ToneTransitionLayer transition={toneTransition}/>
    {burst && <SuccessSpark burst={burst} colors={[TONE_THEMES[activeTone].sceneAccent, TONE_THEMES[activeTone].sceneGlow]}/>}
  </div>;
}
