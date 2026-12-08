import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  Smartphone,
  ShieldCheck,
  X,
  BookMarked,
  Plus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  Volume1,
  VolumeX,
  Subtitles,
  ChevronDown
} from 'lucide-react';
import { lockBodyScroll, unlockBodyScroll } from './ui/scrollLock';
import './VideoPlayerModal.css';

const landscapeViewport = '(orientation: landscape) and (max-height: 550px)';
const touchViewport = '(hover: none) and (pointer: coarse)';
const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement;

function preferHd(player) {
  try {
    const qualities = player.getAvailableQualityLevels?.() || [];
    player.setPlaybackQuality?.(qualities.includes('hd720') && !qualities.includes('hd1080') ? 'hd720' : 'hd1080');
  } catch (_) {
    // YouTube adapts quality when the legacy methods are unavailable.
  }
}

// Global singleton promise for loading YouTube Iframe API script
let ytScriptLoadingPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (!ytScriptLoadingPromise) {
    ytScriptLoadingPromise = new Promise((resolve) => {
      const existing = document.getElementById('bjs-youtube-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'bjs-youtube-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        const first = document.getElementsByTagName('script')[0];
        if (first && first.parentNode) {
          first.parentNode.insertBefore(tag, first);
        } else {
          document.head.appendChild(tag);
        }
      }

      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevCallback === 'function') prevCallback();
        resolve(window.YT);
      };

      // Fallback polling in case callback fired earlier
      const interval = setInterval(() => {
        if (window.YT && window.YT.Player) {
          clearInterval(interval);
          resolve(window.YT);
        }
      }, 80);
    });
  }
  return ytScriptLoadingPromise;
}

export default function VideoPlayerModal({
  videoId,
  title,
  student,
  clipOptions = null,
  courseTitle = '',
  courseId = '',
  onClose,
  onEnrollClick
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isViewportFullscreen, setIsViewportFullscreen] = useState(false);
  const [isLandscape, setIsLandscape] = useState(() => window.matchMedia(landscapeViewport).matches);
  const containerRef = useRef(null);
  const isExpanded = isFullscreen || isViewportFullscreen || isLandscape;

  useEffect(() => {
    const landscape = window.matchMedia(landscapeViewport);
    const updateLandscape = () => setIsLandscape(landscape.matches);
    landscape.addEventListener('change', updateLandscape);
    return () => landscape.removeEventListener('change', updateLandscape);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const updateFullscreen = () => {
      const active = fullscreenElement() === container;
      setIsFullscreen(active);
      if (active) {
        setIsViewportFullscreen(false);
        window.screen.orientation?.lock?.('landscape').catch(() => {});
      }
    };
    const handleFullscreenError = (event) => {
      if (event.target === container) setIsViewportFullscreen(true);
    };
    document.addEventListener('fullscreenchange', updateFullscreen);
    document.addEventListener('webkitfullscreenchange', updateFullscreen);
    container.addEventListener('webkitfullscreenerror', handleFullscreenError);
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreen);
      document.removeEventListener('webkitfullscreenchange', updateFullscreen);
      container.removeEventListener('webkitfullscreenerror', handleFullscreenError);
    };
  }, []);

  const enterFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container || fullscreenElement() === container || isViewportFullscreen) return;
    try {
      const request = container.requestFullscreen || container.webkitRequestFullscreen;
      if (request) {
        await request.call(container);
        return;
      }
    } catch (_) {}
    if (containerRef.current === container) setIsViewportFullscreen(true);
  }, [isViewportFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    if (fullscreenElement() === containerRef.current) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      try {
        await exit?.call(document);
      } catch (_) {}
    } else if (isViewportFullscreen) {
      setIsViewportFullscreen(false);
    } else {
      await enterFullscreen();
    }
  }, [enterFullscreen, isViewportFullscreen]);

  // Dynamic Moving Watermark Overlay Positions
  const watermarkPositions = [
    { top: '15%', left: '12%' },
    { top: '68%', left: '22%' },
    { top: '30%', right: '12%' },
    { top: '72%', right: '8%' },
    { top: '45%', left: '35%' },
    { top: '20%', right: '6%' }
  ];
  const [watermarkIndex, setWatermarkIndex] = useState(0);

  useEffect(() => {
    const wmTimer = setInterval(() => {
      setWatermarkIndex((prev) => (prev + 1) % watermarkPositions.length);
    }, 15000);
    return () => clearInterval(wmTimer);
  }, [watermarkPositions.length]);

  // De-obfuscate protected video ID if encoded with bjs_enc_ prefix
  const resolveVideoId = (raw) => {
    if (!raw) return '';
    const str = String(raw).trim();
    if (str.startsWith('bjs_enc_')) {
      try {
        if (typeof window !== 'undefined' && window.atob) {
          return window.atob(str.replace('bjs_enc_', ''));
        }
      } catch (e) {
        return str;
      }
    }
    return str;
  };

  const activeVideoId = resolveVideoId(videoId);
  const activeTitle = title || 'Lecture Video';

  // Secret Student ID resolution (STU-...)
  const studentSecretId = student?.id?.startsWith('STU-')
    ? student.id
    : (student?.id ? `STU-${student.id.replace(/^STU-/, '')}` : (student?.regId ? `STU-${student.regId}` : 'STU-SECURE'));

  // Clip & Course Preview Options
  const canPlayFull = clipOptions ? Boolean(clipOptions.canPlayFull || clipOptions.isEnrolled) : true;
  const initialStartTime = Number(clipOptions?.startTime || 0);
  const endTime = Number(clipOptions?.endTime || (initialStartTime + 60));
  const startFmt = clipOptions?.startFormatted || `${Math.floor(initialStartTime / 60)}:${String(initialStartTime % 60).padStart(2, '0')}`;
  const endFmt = clipOptions?.endFormatted || `${Math.floor(endTime / 60)}:${String(endTime % 60).padStart(2, '0')}`;

  const [clipEnded, setClipEnded] = useState(false);

  // YouTube Player Instance & Custom Control Bar State
  const playerHostRef = useRef(null);
  const playerRef = useRef(null);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialStartTime);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isCaptionsOn, setIsCaptionsOn] = useState(false);

  // Bookmark storage
  const studentStorageKey = `bjs_bookmarks_${student?.id || 'guest'}_${activeVideoId}`;
  const [bookmarks, setBookmarks] = useState(() => {
    try {
      const saved = localStorage.getItem(studentStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [newNoteText, setNewNoteText] = useState('');
  const [customTimeInput, setCustomTimeInput] = useState('00:00');

  // Format MM:SS helper
  const formatTime = (secs) => {
    if (isNaN(secs) || secs < 0) return '00:00';
    const totalSecs = Math.floor(secs);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    const h = Math.floor(m / 60);
    if (h > 0) {
      const remM = m % 60;
      return `${h}:${String(remM).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentFormattedTime = formatTime(currentTime);

  // Initialize locked YouTube Player via YT.Player API
  useEffect(() => {
    let isMounted = true;
    let pollTimer = null;
    const host = playerHostRef.current;

    if (!activeVideoId || !host) return;
    setIsPlayerReady(false);
    setIsPlaying(false);

    loadYouTubeIframeApi().then((YT) => {
      if (!isMounted || !YT) return;

      const autoplay = !window.matchMedia(touchViewport).matches;
      const mount = document.createElement('div');
      host.appendChild(mount);
      playerRef.current = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        videoId: activeVideoId,
        playerVars: {
          autoplay: Number(autoplay),
          controls: 0,
          rel: 0,
          modestbranding: 1,
          disablekb: 1,
          iv_load_policy: 3,
          playsinline: 1,
          vq: 'hd1080',
          hd: 1,
          start: initialStartTime,
          fs: 0,               // Disable native fullscreen button inside iframe
          enablejsapi: 1,
          origin: typeof window !== 'undefined' ? window.location.origin : ''
        },
        events: {
          onReady: (event) => {
            if (!isMounted) return;
            preferHd(event.target);
            event.target.getIframe().tabIndex = -1;
            setIsPlayerReady(true);
            const dur = event.target.getDuration() || 0;
            if (dur > 0) setDuration(dur);
            if (autoplay) event.target.playVideo();
          },
          onStateChange: (event) => {
            if (!isMounted) return;
            if (event.data === YT.PlayerState.PLAYING) {
              preferHd(event.target);
              setIsPlaying(true);
            } else if (event.data === YT.PlayerState.PAUSED) {
              setIsPlaying(false);
            } else if (event.data === YT.PlayerState.ENDED) {
              setIsPlaying(false);
              if (!canPlayFull) {
                setClipEnded(true);
              }
            }
          }
        }
      });

      // Synchronize playhead position
      pollTimer = setInterval(() => {
        if (playerRef.current && typeof playerRef.current.getCurrentTime === 'function') {
          try {
            const curr = playerRef.current.getCurrentTime() || 0;
            const dur = playerRef.current.getDuration() || 0;
            setCurrentTime(curr);
            if (dur > 0) setDuration(dur);

            // Handle preview clip auto-cutoff
            if (!canPlayFull && curr >= endTime) {
              playerRef.current.pauseVideo();
              setIsPlaying(false);
              setClipEnded(true);
            }
          } catch (_) {}
        }
      }, 250);
    });

    return () => {
      isMounted = false;
      if (pollTimer) clearInterval(pollTimer);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch (_) {}
        playerRef.current = null;
      }
      host.replaceChildren();
    };
  }, [activeVideoId, initialStartTime, canPlayFull, endTime]);

  // Safe Play / Pause Toggle
  const togglePlay = useCallback((e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!isPlayerReady || clipEnded || !playerRef.current) return;
    try {
      if (isPlaying) {
        playerRef.current.pauseVideo();
        setIsPlaying(false);
      } else {
        playerRef.current.playVideo();
        if (window.matchMedia(touchViewport).matches) void enterFullscreen();
      }
    } catch (_) {}
  }, [clipEnded, enterFullscreen, isPlaying, isPlayerReady]);

  // Skip -10s or +10s
  const handleSkip = useCallback((seconds, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!playerRef.current) return;
    try {
      const curr = playerRef.current.getCurrentTime() || currentTime;
      const target = Math.max(0, Math.min(duration || 999999, curr + seconds));
      playerRef.current.seekTo(target, true);
      setCurrentTime(target);
    } catch (_) {}
  }, [currentTime, duration]);

  // Interactive Seek Slider
  const handleSeek = (e) => {
    const target = Number(e.target.value);
    setCurrentTime(target);
    if (playerRef.current && typeof playerRef.current.seekTo === 'function') {
      try {
        playerRef.current.seekTo(target, true);
      } catch (_) {}
    }
  };

  // Volume & Mute Controls
  const handleVolumeChange = (e) => {
    const newVol = Number(e.target.value);
    setVolume(newVol);
    if (playerRef.current) {
      try {
        if (newVol === 0) {
          playerRef.current.mute();
          setIsMuted(true);
        } else {
          if (isMuted) {
            playerRef.current.unMute();
            setIsMuted(false);
          }
          playerRef.current.setVolume(newVol);
        }
      } catch (_) {}
    }
  };

  const toggleMute = () => {
    if (!playerRef.current) return;
    try {
      if (isMuted) {
        playerRef.current.unMute();
        playerRef.current.setVolume(volume > 0 ? volume : 80);
        setIsMuted(false);
      } else {
        playerRef.current.mute();
        setIsMuted(true);
      }
    } catch (_) {}
  };

  // Playback Speed Selector
  const handleSpeedChange = (rate) => {
    setPlaybackRate(rate);
    if (playerRef.current && typeof playerRef.current.setPlaybackRate === 'function') {
      try {
        playerRef.current.setPlaybackRate(rate);
      } catch (_) {}
    }
  };

  // Subtitles / Captions Toggle
  const toggleCaptions = () => {
    if (!playerRef.current) return;
    try {
      if (isCaptionsOn) {
        if (typeof playerRef.current.unloadModule === 'function') {
          playerRef.current.unloadModule('captions');
        }
        setIsCaptionsOn(false);
      } else {
        if (typeof playerRef.current.loadModule === 'function') {
          playerRef.current.loadModule('captions');
        }
        setIsCaptionsOn(true);
      }
    } catch (_) {
      setIsCaptionsOn(!isCaptionsOn);
    }
  };

  // Save bookmarks
  const saveBookmarksList = (list) => {
    setBookmarks(list);
    try {
      localStorage.setItem(studentStorageKey, JSON.stringify(list));
    } catch (_) {}
  };

  const handleAddBookmark = (e) => {
    e?.preventDefault();
    if (!newNoteText.trim()) return;

    const timeToUse = customTimeInput && customTimeInput !== '00:00' ? customTimeInput : currentFormattedTime;
    const parts = timeToUse.split(':').map(Number);
    const targetSec = parts.length === 2 ? (parts[0] * 60 + parts[1]) : Math.floor(currentTime);

    const newBm = {
      id: `bm-${Date.now()}`,
      timeFormatted: timeToUse,
      seconds: targetSec,
      note: newNoteText.trim(),
      createdAt: new Date().toLocaleDateString('bn-BD')
    };

    const updated = [newBm, ...bookmarks];
    saveBookmarksList(updated);
    setNewNoteText('');
  };

  const handleDeleteBookmark = (bmId) => {
    const updated = bookmarks.filter((b) => b.id !== bmId);
    saveBookmarksList(updated);
  };

  const handleJumpToBookmark = (sec) => {
    if (playerRef.current && typeof playerRef.current.seekTo === 'function') {
      try {
        playerRef.current.seekTo(sec, true);
        playerRef.current.playVideo();
        setIsPlaying(true);
      } catch (_) {}
    }
    setCurrentTime(sec);
  };

  const handleReplayClip = () => {
    setClipEnded(false);
    if (playerRef.current && typeof playerRef.current.seekTo === 'function') {
      try {
        playerRef.current.seekTo(initialStartTime, true);
        playerRef.current.playVideo();
        setIsPlaying(true);
      } catch (_) {}
    }
    setCurrentTime(initialStartTime);
  };

  // Anti-Piracy Keyboard Inspect Lock & Global Keybindings
  useEffect(() => {
    lockBodyScroll();
    const handleKeyDown = (e) => {
      // Allow typing in note text input
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        if (e.key === 'Escape') onClose?.();
        return;
      }
      if (e.code === 'Space' && e.target?.closest?.('button')) return;

      // Block devtools, inspect shortcuts, view-source and print
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && ['I', 'J', 'C', 'K'].includes(e.key.toUpperCase())) ||
        (e.ctrlKey && ['U', 'S', 'P'].includes(e.key.toUpperCase())) ||
        (e.metaKey && e.altKey && ['I', 'J', 'C', 'U'].includes(e.key.toUpperCase()))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Video Controls Keyboard Shortcuts
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSkip(-10);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSkip(10);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'Escape') {
        if (isViewportFullscreen) setIsViewportFullscreen(false);
        else if (!fullscreenElement()) onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      unlockBodyScroll();
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [onClose, togglePlay, handleSkip, isMuted, volume, toggleFullscreen, isViewportFullscreen]);

  // Intercept right-click and selection across player modal
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const preventContext = (e) => {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };
    el.addEventListener('contextmenu', preventContext, { capture: true });
    el.addEventListener('selectstart', preventContext, { capture: true });
    return () => {
      el.removeEventListener('contextmenu', preventContext, { capture: true });
      el.removeEventListener('selectstart', preventContext, { capture: true });
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85">
      <div
        ref={containerRef}
        data-expanded={isExpanded}
        className="lecture-player relative w-full max-w-5xl max-h-[95dvh] bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Top Header Bar */}
        <div className="lecture-player__details bg-slate-950/95 border-b border-slate-800/80 px-3 sm:px-5 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 truncate">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-600 text-slate-950 font-black text-sm flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20">
              ⚖️
            </div>
            <div className="truncate">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[10px] sm:text-[11px] font-bold text-amber-400 uppercase tracking-wider truncate max-w-[140px] sm:max-w-xs">
                  {courseTitle || 'BJS & Bar Masterclass'}
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                <span className="text-[9px] font-mono text-emerald-400 font-bold hidden md:inline">CLASSROOM</span>
              </div>
              <h2 className="text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md lg:max-w-xl">
                {activeTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-all font-bold text-sm hidden sm:flex cursor-pointer"
              title="ফুলস্ক্রিন (F)"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-800 hover:bg-rose-900/80 text-slate-300 hover:text-white flex items-center justify-center transition-all font-bold text-sm cursor-pointer"
              title="বন্ধ করুন (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="lecture-player__stage">
          <div
            className="lecture-player__frame relative overflow-hidden bg-black select-none"
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              return false;
            }}
          >
            {/* 1. LOCKED YouTube iframe Container - 100% pointer-events-none */}
            <div className="lecture-player__embed absolute inset-0 pointer-events-none select-none bg-black">
              {activeVideoId ? (
                <div ref={playerHostRef} className="w-full h-full" />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-rose-400 p-6 text-center">
                  <span className="text-4xl mb-2">📹</span>
                  <p className="font-bold text-lg">ভিডিও এখনো আপলোড করা হয়নি</p>
                </div>
              )}
            </div>

            {/* 2. Safe Transparent Click-to-Play/Pause Overlay */}
            <div
              className="absolute inset-0 z-20 cursor-pointer pointer-events-auto flex items-center justify-center"
              onClick={togglePlay}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                return false;
              }}
              title="প্লে / পজ করতে ক্লিক করুন"
            >
              {!isPlaying && isPlayerReady && !clipEnded && (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/60 border border-amber-500/50 text-amber-400 flex items-center justify-center shadow-2xl">
                  <Play className="w-7 h-7 sm:w-8 sm:h-8 ml-1 fill-current" />
                </div>
              )}
            </div>

            {/* 3. Top Security Shield Banner - pointer-events-none */}
            <div className="absolute top-0 left-0 right-0 h-10 z-30 pointer-events-none bg-gradient-to-b from-black/80 via-black/30 to-transparent select-none">
              <div className="flex items-center justify-between px-3 pt-2 text-[10px] text-amber-400/90 font-bold select-none">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>🔒 BJS Academy Protected Stream</span>
                </span>
                <span className="text-[9px] text-slate-400 font-mono">
                  {studentSecretId}
                </span>
              </div>
            </div>

            {/* 4. Subtle Slim Watermark (Name & Secret Student ID STU-...) */}
            <div
              className="pointer-events-none absolute z-30 max-w-[60%] truncate select-none text-white/40 drop-shadow font-mono text-[10px] sm:text-[11px]"
              style={watermarkPositions[watermarkIndex]}
            >
              {student?.name || 'STUDENT'} • {studentSecretId}
            </div>

            {/* Non-Enrolled Smart Clip Ended: Course Enrollment Overlay */}
            {!canPlayFull && clipEnded && (
              <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center overflow-y-auto p-2 sm:p-4 text-center z-50 animate-fadeIn">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-3xl sm:text-4xl mb-2 shadow-xl shrink-0">
                  🔒
                </div>
                <span className="px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 mb-2">
                  ফ্রি রেফারেন্স ক্লিপ সমাপ্ত
                </span>
                <h3 className="text-base sm:text-xl font-extrabold text-white max-w-md">
                  সম্পূর্ণ ক্লাস পেতে <span className="text-amber-400">"{courseTitle || 'এই কোর্স'}"</span>-এ ভর্তি হোন
                </h3>
                <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
                  <button
                    onClick={() => {
                      if (onEnrollClick) onEnrollClick(courseId);
                      else onClose?.();
                    }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black text-xs sm:text-sm shadow-xl transition-all hover:scale-105 cursor-pointer"
                  >
                    🎓 কোর্সে ভর্তি হোন (Enroll Now)
                  </button>
                  <button
                    onClick={handleReplayClip}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 border border-slate-700 font-bold text-xs sm:text-sm cursor-pointer hover:bg-slate-700"
                  >
                    🔄 আবার ক্লিপটি দেখুন
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>

        <div className="lecture-player__controls shrink-0 bg-black px-2 py-1 text-white select-none">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            onChange={handleSeek}
            className="block w-full h-5 cursor-pointer accent-amber-500"
            aria-label="টাইমলাইন এগিয়ে বা পিছিয়ে নিন"
          />
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs min-[420px]:gap-x-2">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!isPlayerReady || clipEnded}
              className="lecture-player__button bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 disabled:opacity-50"
              aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            </button>
            <button
              type="button"
              onClick={(e) => handleSkip(-10, e)}
              className="lecture-player__button"
              aria-label="-10 সেকেন্ড পেছনে যান"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="font-mono text-[10px]">-10s</span>
            </button>
            <button
              type="button"
              onClick={(e) => handleSkip(10, e)}
              className="lecture-player__button"
              aria-label="+10 সেকেন্ড সামনে যান"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="font-mono text-[10px]">+10s</span>
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="lecture-player__button"
              aria-label={isMuted ? 'আনমিউট করুন (M)' : 'মিউট করুন (M)'}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" />
                : volume < 50 ? <Volume1 className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="hidden sm:block w-20 h-5 cursor-pointer accent-amber-500"
              aria-label="ভলিউম"
            />
            <div className="order-last min-[420px]:order-none font-mono whitespace-nowrap text-[11px] text-slate-300 min-[420px]:mr-auto">
              <span className="text-amber-400 font-bold">{currentFormattedTime}</span>
              <span className="mx-1 text-slate-500">/</span>
              <span>{formatTime(duration)}</span>
            </div>
            <button
              type="button"
              onClick={toggleCaptions}
              className="lecture-player__button aria-pressed:bg-amber-500/30 aria-pressed:text-amber-300"
              aria-label="সাবটাইটেল / CC অন/অফ করুন"
              aria-pressed={isCaptionsOn}
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span className="text-[10px]">CC</span>
            </button>
            <div className="relative">
              <select
                className="lecture-player__button appearance-none bg-slate-800 pl-2 pr-6 text-amber-300 font-mono"
                aria-label="প্লেব্যাক স্পিড পরিবর্তন করুন"
                value={playbackRate}
                onChange={(e) => handleSpeedChange(Number(e.target.value))}
              >
                {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                  <option key={rate} value={rate}>{rate}x</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-amber-300" />
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="lecture-player__button"
              aria-label={isFullscreen || isViewportFullscreen ? 'ফুলস্ক্রিন থেকে বের হন (F)' : 'ফুলস্ক্রিন করুন (F)'}
            >
              {isFullscreen || isViewportFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            {isExpanded && (
              <button type="button" onClick={onClose} className="lecture-player__button" aria-label="বন্ধ করুন (Esc)">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Timestamped Notes Section - ONLY Notes Section below locked video */}
        <div className="lecture-player__details min-h-0 flex-1 overflow-y-auto bg-slate-950 p-3 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-slate-800 gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-xs">
                <BookMarked className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                  <span>টাইমস্ট্যাম্পড ক্লাস নোটপ্যাড ও বুকমার্ক</span>
                  {bookmarks.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px] border border-amber-500/30">
                      {bookmarks.length}
                    </span>
                  )}
                </h3>
                <p className="text-[10px] text-slate-400">লেকচার চলাকালীন যেকোনো মুহূর্তের গুরুত্বপূর্ণ পয়েন্ট ও আইনি ধারা নোট করে রাখুন</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-mono text-slate-400">বর্তমান সময়:</span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-400 font-mono text-xs font-bold">
                ⏱️ {currentFormattedTime}
              </span>
            </div>
          </div>

          {/* Add Bookmark / Note Form */}
          <form onSubmit={handleAddBookmark} className="p-2.5 sm:p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCustomTimeInput(currentFormattedTime)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-mono font-bold border border-slate-700 cursor-pointer transition-all active:scale-95"
                  title="বর্তমান ভিডিও সময় ইনপুটে সেট করুন"
                >
                  ⏱️ বর্তমান ({currentFormattedTime})
                </button>
                <input
                  type="text"
                  value={customTimeInput}
                  onChange={(e) => setCustomTimeInput(e.target.value)}
                  placeholder="MM:SS"
                  className="w-16 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-amber-400 text-xs font-mono text-center focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex-1 flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="এই মুহূর্তের গুরুত্বপূর্ণ নোট বা আইনি ধারা লিখুন..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0 cursor-pointer shadow-md transition-all active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>নোট সেভ</span>
                </button>
              </div>
            </div>
          </form>

          {/* Saved Bookmarks List */}
          <div className="space-y-2">
            {bookmarks.length === 0 ? (
              <div className="text-center py-6 text-slate-500 text-xs space-y-1 bg-slate-900/40 rounded-xl border border-slate-800/80 p-4">
                <p className="text-slate-400 font-bold">💡 এই ক্লাসে এখনো কোনো টাইমস্ট্যাম্পড নোট নেই।</p>
                <p className="text-[11px] text-slate-500">ক্লাস চলাকালীন গুরুত্বপূর্ণ পয়েন্ট বুকমার্ক করে রাখুন। ক্লিক করলেই সরাসরি ঐ সময়ে জাম্প করবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 transition-all flex items-start justify-between gap-2.5 group shadow-sm"
                  >
                    <button
                      onClick={() => handleJumpToBookmark(bm.seconds)}
                      className="flex-1 text-left space-y-1 cursor-pointer"
                      title="এই সময় থেকে ভিডিও প্লে করুন"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold border border-amber-500/30 flex items-center gap-1 group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          {bm.timeFormatted}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">{bm.createdAt}</span>
                      </div>
                      <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">{bm.note}</p>
                    </button>
                    <button
                      onClick={() => handleDeleteBookmark(bm.id)}
                      className="text-slate-500 hover:text-rose-400 p-1 rounded-lg hover:bg-slate-800 transition-all cursor-pointer opacity-70 group-hover:opacity-100"
                      title="নোট মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Player Controls Footer */}
        <div className="lecture-player__details bg-slate-950 border-t border-slate-800/80 px-3 sm:px-6 py-2.5 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 shrink-0">
          <div className="flex items-center gap-2 truncate">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-medium text-slate-300 truncate">
              {canPlayFull
                ? '🔒 সুরক্ষিত ভিডিও স্ট্রিমিং ও ব্যক্তিগত টাইমস্ট্যাম্পড নোটস সক্রিয়।'
                : (clipEnded ? '⚠️ ফ্রি ক্লিপ শেষ হয়েছে।' : `⏳ ক্লিপ বাকি: ${formatTime(endTime - currentTime)} (${startFmt} - ${endFmt})`)}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={toggleFullscreen}
              className="flex items-center gap-1 text-amber-400 hover:text-amber-300 font-bold shrink-0 text-[10px] cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>মোবাইলে ঘুরিয়ে দেখুন (Landscape)</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
