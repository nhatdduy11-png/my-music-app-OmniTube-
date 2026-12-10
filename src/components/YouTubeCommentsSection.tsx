import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Send,
  Trash2,
  CornerDownRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  SlidersHorizontal,
  Radio,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
} from '@firebase/firestore';
import { Lang } from '../i18n';
import { AnimatedActionIcon } from './AnimatedActionIcon';
import { db } from '../firebase';
import {
  YTRealComment,
  YTLiveChatMessage,
  extractYouTubeVideoId,
  mergeCommentsWithReplies,
  mergeLiveChatMessages,
  formatLiveChatClockTime,
  selectVisibleReplayMessages,
  shouldResetReplayCursor,
} from '../utils/youtubeHiFiLogic';
import { normalizeSafeId } from '../utils/youtubeAccountLogic';
import {
  getYouTubeComments,
  getYouTubeErrorCode,
  getYouTubeLiveChat,
} from '../utils/youtubeClient';

interface YouTubeCommentsSectionProps {
  lang: Lang;
  videoId: string;
  commentCountHint?: string;
  isLive?: boolean;
  hasLiveChatReplay?: boolean;
  forcedTab?: 'liveChat' | 'comments';
  hideTabSwitcher?: boolean;
  onTabChange?: (tab: 'liveChat' | 'comments') => void;
  getPlaybackTimeSec?: () => number;
  defaultExpanded?: boolean;
  compactMode?: boolean;
  user: {
    uid: string;
    displayName?: string | null;
    photoURL?: string | null;
    email?: string | null;
    emailVerified?: boolean;
  } | null;
  onRequestSignIn: () => void;
  showToast: (msg: string, ms?: number) => void;
  onCommentsSnapshot?: (comments: YTRealComment[], countText?: string) => void;
}

const LOCAL_COMMENTS_PREFIX = 'omni_yt_local_comments_v1_';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function loadLocalComments(videoId: string): YTRealComment[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_COMMENTS_PREFIX}${videoId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (comment): comment is YTRealComment =>
        isRecord(comment) &&
        typeof comment.id === 'string' &&
        typeof comment.author === 'string' &&
        typeof comment.authorAvatar === 'string' &&
        typeof comment.text === 'string' &&
        typeof comment.publishedTime === 'string' &&
        typeof comment.likeCountText === 'string' &&
        typeof comment.likeCount === 'number' &&
        Number.isFinite(comment.likeCount) &&
        typeof comment.replyCount === 'number' &&
        Number.isFinite(comment.replyCount)
    );
  } catch {
    return [];
  }
}

function saveLocalComments(videoId: string, list: YTRealComment[]) {
  try {
    localStorage.setItem(`${LOCAL_COMMENTS_PREFIX}${videoId}`, JSON.stringify(list.slice(0, 80)));
  } catch {}
}

function formatRelativeTime(tsMs: number, isVi: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 45) return isVi ? 'Vừa xong' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isVi ? `${diffMin} phút trước` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isVi ? `${diffHr} giờ trước` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return isVi ? `${diffDay} ngày trước` : `${diffDay}d ago`;
}

export const YouTubeCommentsSection: React.FC<YouTubeCommentsSectionProps> = ({
  lang,
  videoId,
  commentCountHint,
  isLive = false,
  hasLiveChatReplay = false,
  forcedTab,
  hideTabSwitcher = false,
  onTabChange,
  getPlaybackTimeSec,
  defaultExpanded = true,
  compactMode = false,
  user,
  onRequestSignIn,
  showToast,
  onCommentsSnapshot,
}) => {
  const isVi = lang === 'vi';
  const cleanVideoId = extractYouTubeVideoId(videoId) || videoId;
  const supportsLiveChat = isLive || hasLiveChatReplay;
  const isReplayMode = !isLive && hasLiveChatReplay;

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [activeTab, setActiveTab] = useState<'liveChat' | 'comments'>(
    forcedTab || (isLive ? 'liveChat' : 'comments')
  );
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');
  const [ytComments, setYtComments] = useState<YTRealComment[]>([]);
  const [ytCountText, setYtCountText] = useState<string>('');
  const [loadingYt, setLoadingYt] = useState(false);

  const [cloudComments, setCloudComments] = useState<YTRealComment[]>([]);
  const [localComments, setLocalComments] = useState<YTRealComment[]>([]);
  const [optimisticComments, setOptimisticComments] = useState<YTRealComment[]>([]);

  const [draftText, setDraftText] = useState('');
  const [liveChatDraft, setLiveChatDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
  const liveChatScrollRef = useRef<HTMLDivElement | null>(null);
  const commentsListRef = useRef<HTMLDivElement | null>(null);
  const latestYtLiveTsRef = useRef<number>(0);
  const getPlaybackTimeSecRef = useRef(getPlaybackTimeSec);
  getPlaybackTimeSecRef.current = getPlaybackTimeSec;
  const replayBufferRef = useRef<YTLiveChatMessage[]>([]);
  const isProgrammaticScrollRef = useRef(false);
  const activeStreamKeyRef = useRef('');

  // Real-time YouTube Live Stream Chat / Live Chat Replay state
  const [ytLiveMessages, setYtLiveMessages] = useState<YTLiveChatMessage[]>([]);
  const [liveChatMode, setLiveChatMode] = useState<'live' | 'top'>('live');
  const [loadingLiveChat, setLoadingLiveChat] = useState(false);
  const [liveChatConnected, setLiveChatConnected] = useState(false);
  const [isActuallyReplay, setIsActuallyReplay] = useState(isReplayMode);
  const [liveChatAutoScroll, setLiveChatAutoScroll] = useState(true);
  const [unreadLiveCount, setUnreadLiveCount] = useState(0);
  const prevLiveCountRef = useRef(0);
  const prevLastLiveIdRef = useRef('');

  const selectTab = useCallback(
    (next: 'liveChat' | 'comments') => {
      setActiveTab(next);
      onTabChange?.(next);
    },
    [onTabChange]
  );

  // Sync controlled tab from parent (e.g. mobile 2-dot teaser swipe/tap)
  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  // Sync mode when switching between normal video, live stream, and livestream VOD
  useEffect(() => {
    if (!forcedTab) {
      setActiveTab(isLive ? 'liveChat' : 'comments');
    }
    setIsActuallyReplay(!isLive && hasLiveChatReplay);
    setExpanded(defaultExpanded);
  }, [cleanVideoId, isLive, hasLiveChatReplay, defaultExpanded, forcedTab]);

  // Reset per-video state & hydrate local comments
  useEffect(() => {
    setYtComments([]);
    setYtCountText('');
    setYtLiveMessages([]);
    replayBufferRef.current = [];
    activeStreamKeyRef.current = '';
    setLiveChatConnected(false);
    setLiveChatAutoScroll(true);
    setUnreadLiveCount(0);
    prevLiveCountRef.current = 0;
    prevLastLiveIdRef.current = '';
    latestYtLiveTsRef.current = 0;
    setOptimisticComments([]);
    setLocalComments(loadLocalComments(cleanVideoId));
    setReplyingToId(null);
    setReplyDraft('');
    setDraftText('');
    setLiveChatDraft('');
  }, [cleanVideoId]);

  // Real-time YouTube Live Stream Chat & Live Chat Replay polling via InnerTube.
  // NOTE: getPlaybackTimeSec is read via ref so parent re-renders NEVER tear down or wipe the live chat stream!
  useEffect(() => {
    if (!cleanVideoId || !supportsLiveChat || activeTab !== 'liveChat') return;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let replayTickTimer: ReturnType<typeof setInterval> | null = null;
    let currentContinuation = '';
    let replayActive = isReplayMode;
    let lastReplayFetchOffsetMs = -1;
    let inFlight = false;

    const streamKey = `${cleanVideoId}:${liveChatMode}:${isReplayMode ? 'replay' : 'live'}`;
    const isFreshStream = activeStreamKeyRef.current !== streamKey;
    activeStreamKeyRef.current = streamKey;

    if (isFreshStream) {
      replayBufferRef.current = [];
      setYtLiveMessages([]);
      setLoadingLiveChat(true);
      setLiveChatConnected(false);
      prevLiveCountRef.current = 0;
      prevLastLiveIdRef.current = '';
    }

    const syncReplayDisplay = () => {
      if (cancelled || !replayActive) return;
      const curSec = getPlaybackTimeSecRef.current ? getPlaybackTimeSecRef.current() : 0;
      const curMs = Number.isFinite(curSec) && curSec > 0 ? Math.floor(curSec * 1000) : 0;
      const visible = selectVisibleReplayMessages(replayBufferRef.current, curMs, 180);
      setYtLiveMessages((prev) => {
        if (
          prev.length === visible.length &&
          prev[prev.length - 1]?.id === visible[visible.length - 1]?.id &&
          prev[0]?.id === visible[0]?.id
        ) {
          return prev;
        }
        return visible;
      });
    };

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (pollTimer) clearTimeout(pollTimer);
      const safeDelay = Math.max(2800, Math.min(6000, delayMs || 3500));
      pollTimer = setTimeout(() => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.hidden) {
          scheduleNext(4000);
          return;
        }
        void pollOnce();
      }, safeDelay);
    };

    const pollOnce = async () => {
      if (cancelled || inFlight) return;

      const curSec = getPlaybackTimeSecRef.current ? getPlaybackTimeSecRef.current() : 0;
      const curMs = Number.isFinite(curSec) && curSec > 0 ? Math.floor(curSec * 1000) : 0;

      // In Replay mode, pause network polling when buffer already covers >12s ahead of current playback time,
      // and reset continuation smoothly ONLY when the user explicitly seeks >20s away.
      if (replayActive && replayBufferRef.current.length > 0) {
        if (lastReplayFetchOffsetMs >= 0 && shouldResetReplayCursor(lastReplayFetchOffsetMs, curMs, 20000)) {
          currentContinuation = '';
        } else {
          const maxBufferedOffset = replayBufferRef.current.reduce(
            (max, m) =>
              typeof m.videoOffsetMs === 'number' && m.videoOffsetMs > max ? m.videoOffsetMs : max,
            0
          );
          if (maxBufferedOffset > 0 && curMs > 0 && maxBufferedOffset > curMs + 12000) {
            syncReplayDisplay();
            scheduleNext(2800);
            return;
          }
          // When paused at 0s with an initial replay chunk already loaded, wait quietly instead of racing ahead
          if (curMs <= 0 && replayBufferRef.current.length >= 16) {
            syncReplayDisplay();
            scheduleNext(3500);
            return;
          }
        }
      }

      inFlight = true;
      try {
        const data = await getYouTubeLiveChat(cleanVideoId, {
          continuation: currentContinuation,
          replay: replayActive,
          offsetMs: curMs,
        });
        if (cancelled) return;

        setLoadingLiveChat(false);
        if (data.isReplay) {
          replayActive = true;
          setIsActuallyReplay(true);
        }
        const incoming: YTLiveChatMessage[] = Array.isArray(data.messages) ? data.messages : [];
        if (incoming.length > 0) {
          for (const msg of incoming) {
            if (msg.timestampMs > latestYtLiveTsRef.current) {
              latestYtLiveTsRef.current = msg.timestampMs;
            }
          }
          if (replayActive) {
            lastReplayFetchOffsetMs = curMs;
            // On explicit seek reset (no continuation), swap buffer cleanly without flashing empty
            replayBufferRef.current = currentContinuation
              ? mergeLiveChatMessages(replayBufferRef.current, incoming, 320)
              : mergeLiveChatMessages([], incoming, 320);
            syncReplayDisplay();
          } else {
            setYtLiveMessages((prev) => mergeLiveChatMessages(prev, incoming, 220));
          }
        } else if (replayActive && replayBufferRef.current.length > 0) {
          syncReplayDisplay();
        }

        if (typeof data.nextContinuation === 'string' && data.nextContinuation) {
          currentContinuation = data.nextContinuation;
          setLiveChatConnected(true);
          scheduleNext(Number(data.timeoutMs) || (replayActive ? 4200 : 3400));
        } else if (data.available) {
          setLiveChatConnected(true);
          if (!replayActive) {
            scheduleNext(4500);
          }
        } else {
          setLiveChatConnected(false);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadingLiveChat(false);
          showToast(
            `${isVi ? 'Kết nối trò chuyện trực tiếp thất bại' : 'Live chat connection failed'} (${getYouTubeErrorCode(error)})`
          );
          scheduleNext(5000);
        }
      } finally {
        inFlight = false;
      }
    };

    void pollOnce();

    // Smooth 500ms display clock for Live Chat Replay so buffered messages appear in sync with video time
    replayTickTimer = setInterval(() => {
      if (cancelled || !replayActive || replayBufferRef.current.length === 0) return;
      const curSec = getPlaybackTimeSecRef.current ? getPlaybackTimeSecRef.current() : 0;
      const curMs = Number.isFinite(curSec) && curSec > 0 ? Math.floor(curSec * 1000) : 0;
      if (lastReplayFetchOffsetMs >= 0 && shouldResetReplayCursor(lastReplayFetchOffsetMs, curMs, 20000)) {
        lastReplayFetchOffsetMs = curMs;
        currentContinuation = '';
        void pollOnce();
        return;
      }
      syncReplayDisplay();
    }, 500);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (replayTickTimer) clearInterval(replayTickTimer);
    };
  }, [cleanVideoId, supportsLiveChat, isReplayMode, activeTab, liveChatMode, isVi, showToast]);

  // Fetch real YouTube comments
  useEffect(() => {
    if (!cleanVideoId) return;
    let cancelled = false;
    setLoadingYt(true);
    getYouTubeComments(cleanVideoId, sortBy)
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.comments)) {
          setYtComments(data.comments);
        }
        if (data.commentCountText) {
          setYtCountText(String(data.commentCountText));
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showToast(
            `${isVi ? 'Không thể tải bình luận YouTube' : 'Could not load YouTube comments'} (${getYouTubeErrorCode(error)})`
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingYt(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cleanVideoId, sortBy, isVi, showToast]);

  // Real-time Firestore subscription for both video comments & live stream chat (same hardened videoComments rules)
  useEffect(() => {
    if (!cleanVideoId) return;
    const qRef = query(
      collection(db, 'videoComments'),
      where('videoId', '==', cleanVideoId),
      where('visibility', '==', 'public')
    );

    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const items: YTRealComment[] = [];
        const cloudIds = new Set<string>();
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const cid = String(d.commentId || docSnap.id);
          cloudIds.add(cid);
          const createdTs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
          items.push({
            id: cid,
            author: String(d.authorName || 'Người dùng'),
            authorAvatar: String(d.authorAvatar || ''),
            text: String(d.text || ''),
            publishedTime: formatRelativeTime(createdTs, isVi),
            likeCountText: d.likesCount > 0 ? String(d.likesCount) : '',
            likeCount: Number(d.likesCount) || 0,
            replyCount: 0,
            isUserOwned: Boolean(user?.uid && d.uid === user.uid),
            uid: String(d.uid || ''),
            parentId: String(d.parentId || ''),
            createdAtMs: createdTs,
          });
        });
        items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudComments(items);
        // Prune optimistic entries once Firestore confirms them
        setOptimisticComments((prev) => prev.filter((c) => !cloudIds.has(c.id)));
      },
      () => {
        setCloudComments([]);
      }
    );

    return () => unsub();
  }, [cleanVideoId, user?.uid, isVi]);

  const handleSubmitComment = useCallback(
    async (textInput: string, parentId = '', isLiveMessage = false) => {
      const cleanText = textInput.trim().slice(0, 1000);
      if (!cleanText || !cleanVideoId) return;

      const commentId = normalizeSafeId(
        `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        128
      );
      const authorName = (
        user?.displayName ||
        user?.email?.split('@')[0] ||
        (isVi ? 'Bạn' : 'You')
      )
        .trim()
        .slice(0, 100);
      const authorAvatar = String(user?.photoURL || '').slice(0, 500);
      const nowMs = Date.now();
      // Anchor live chat placement to the live edge so client/server clock skew can NEVER hide the user's message
      const liveSortMs = isLiveMessage
        ? Math.max(nowMs, latestYtLiveTsRef.current + 250)
        : nowMs;
      if (isLiveMessage) {
        latestYtLiveTsRef.current = liveSortMs;
      }

      const optimisticItem: YTRealComment = {
        id: commentId,
        author: authorName,
        authorAvatar,
        text: cleanText,
        publishedTime: isVi ? 'Vừa xong' : 'Just now',
        likeCountText: '',
        likeCount: 0,
        replyCount: 0,
        isUserOwned: true,
        uid: user?.uid || '',
        parentId,
        createdAtMs: nowMs,
        liveSortMs,
      };

      // 1. Instant optimistic render (< 16ms) + durable local cache so the user's comment NEVER disappears on remount or Firestore lag
      setOptimisticComments((prev) => [optimisticItem, ...prev.filter((c) => c.id !== commentId)]);
      setLocalComments((prev) => {
        const next = [optimisticItem, ...prev.filter((c) => c.id !== commentId)];
        saveLocalComments(cleanVideoId, next);
        return next;
      });
      if (parentId) {
        setReplyDraft('');
        setReplyingToId(null);
      } else if (isLiveMessage) {
        setLiveChatDraft('');
        setLiveChatAutoScroll(true);
        setUnreadLiveCount(0);
        requestAnimationFrame(() => {
          if (liveChatScrollRef.current) {
            liveChatScrollRef.current.scrollTop = liveChatScrollRef.current.scrollHeight;
          }
          window.setTimeout(() => {
            if (liveChatScrollRef.current) {
              liveChatScrollRef.current.scrollTop = liveChatScrollRef.current.scrollHeight;
            }
          }, 80);
        });
      } else {
        setDraftText('');
        requestAnimationFrame(() => {
          if (commentsListRef.current) {
            commentsListRef.current.scrollTop = 0;
          }
        });
      }
      setExpanded(true);
      setSubmitting(true);

      // 2. Sync to Firestore in background when verified user (local copy already guarantees immediate + persistent visibility)
      try {
        if (user?.uid && user.emailVerified) {
          await setDoc(doc(db, 'videoComments', commentId), {
            commentId,
            videoId: cleanVideoId.slice(0, 32),
            uid: normalizeSafeId(user.uid, 128),
            authorName,
            authorAvatar,
            text: cleanText,
            parentId: parentId.slice(0, 128),
            visibility: 'public',
            likesCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setOptimisticComments((prev) => prev.filter((c) => c.id !== commentId));

        showToast(
          isLiveMessage
            ? isVi
              ? 'Đã gửi tin nhắn trực tiếp!'
              : 'Live message sent!'
            : isVi
            ? 'Đã đăng bình luận!'
            : 'Comment posted!'
        );
      } catch {
        // Local copy already persisted cleanly; never lose the user's comment
        setOptimisticComments((prev) => prev.filter((c) => c.id !== commentId));
        showToast(
          isLiveMessage
            ? isVi
              ? 'Đã gửi tin nhắn trực tiếp!'
              : 'Live message sent!'
            : isVi
            ? 'Đã đăng bình luận!'
            : 'Comment posted!'
        );
      } finally {
        setSubmitting(false);
      }
    },
    [cleanVideoId, user, isVi, showToast]
  );

  const handleDeleteComment = useCallback(
    async (comment: YTRealComment) => {
      setOptimisticComments((prev) => prev.filter((c) => c.id !== comment.id));
      const isLocal = localComments.some((c) => c.id === comment.id);
      if (isLocal) {
        setLocalComments((prev) => {
          const next = prev.filter((c) => c.id !== comment.id && c.parentId !== comment.id);
          saveLocalComments(cleanVideoId, next);
          return next;
        });
        showToast(isVi ? 'Đã xóa bình luận' : 'Comment deleted');
        return;
      }
      try {
        await deleteDoc(doc(db, 'videoComments', comment.id));
        showToast(isVi ? 'Đã xóa bình luận' : 'Comment deleted');
      } catch {
        showToast(isVi ? 'Không thể xóa bình luận' : 'Unable to delete comment');
      }
    },
    [cleanVideoId, localComments, isVi, showToast]
  );

  const { topLevelComments, repliesByParent, communityOnly } = useMemo(
    () =>
      mergeCommentsWithReplies(optimisticComments, cloudComments, localComments, ytComments),
    [optimisticComments, cloudComments, localComments, ytComments]
  );

  // Live Chat chronological feed: real-time YouTube Live Chat messages merged with user-posted messages
  const liveChatMessages = useMemo<YTLiveChatMessage[]>(() => {
    const userPostedAsLive: YTLiveChatMessage[] = communityOnly.map((c) => ({
      id: c.id,
      author: c.author,
      authorAvatar: c.authorAvatar,
      text: c.text,
      timestampMs: c.createdAtMs || Date.now(),
      sortTimestampMs: c.liveSortMs || c.createdAtMs || Date.now(),
      isCreator: c.isCreator,
      isUserOwned: c.isUserOwned,
    }));
    return mergeLiveChatMessages(ytLiveMessages, userPostedAsLive, 180);
  }, [ytLiveMessages, communityOnly]);

  const lastLiveMsgId = liveChatMessages[liveChatMessages.length - 1]?.id || '';

  // Smart auto-scroll Live Chat to bottom unless user intentionally scrolled up
  useEffect(() => {
    if (activeTab !== 'liveChat') return;
    const prevCount = prevLiveCountRef.current;
    const prevLastId = prevLastLiveIdRef.current;
    const nextCount = liveChatMessages.length;
    const hasNewTail = Boolean(lastLiveMsgId && lastLiveMsgId !== prevLastId);
    prevLiveCountRef.current = nextCount;
    prevLastLiveIdRef.current = lastLiveMsgId;

    if (!hasNewTail && nextCount === prevCount) return;

    if (liveChatAutoScroll && liveChatScrollRef.current) {
      const el = liveChatScrollRef.current;
      isProgrammaticScrollRef.current = true;
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
        requestAnimationFrame(() => {
          isProgrammaticScrollRef.current = false;
        });
      });
      setUnreadLiveCount(0);
    } else if (nextCount > prevCount || hasNewTail) {
      const delta = nextCount > prevCount ? nextCount - prevCount : 1;
      setUnreadLiveCount((u) => u + delta);
    }
  }, [activeTab, liveChatMessages.length, lastLiveMsgId, liveChatAutoScroll]);

  const handleLiveChatScroll = () => {
    if (isProgrammaticScrollRef.current) return;
    const el = liveChatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 56;
    setLiveChatAutoScroll(nearBottom);
    if (nearBottom) setUnreadLiveCount(0);
  };

  const scrollLiveChatToBottom = () => {
    const el = liveChatScrollRef.current;
    if (el) {
      isProgrammaticScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
    setLiveChatAutoScroll(true);
    setUnreadLiveCount(0);
  };

  const displayCount =
    ytCountText ||
    commentCountHint ||
    (topLevelComments.length > 0 ? String(topLevelComments.length) : '');

  useEffect(() => {
    if (!onCommentsSnapshot) return;
    onCommentsSnapshot(topLevelComments, displayCount || undefined);
  }, [onCommentsSnapshot, topLevelComments, displayCount]);

  const userInitial = (user?.displayName || user?.email || (isVi ? 'B' : 'Y'))
    .slice(0, 1)
    .toUpperCase();

  return (
    <div
      data-testid="yt-comments-section"
      className={
        compactMode
          ? 'flex flex-col h-full bg-transparent overflow-hidden'
          : 'rounded-2xl yt-liquid-glass overflow-hidden'
      }
    >
      {/* Header Bar: Supports Live Chat / Live Chat Replay / Comments Switcher + Direct Collapse Toggle */}
      {(!compactMode || (supportsLiveChat && !hideTabSwitcher)) && (
      <div
        className={`px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 ${
          compactMode ? 'bg-white/[0.025]' : 'bg-white/[0.025]'
        }`}
      >
        {supportsLiveChat && !hideTabSwitcher ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              data-testid="yt-tab-live-chat"
              onClick={() => {
                selectTab('liveChat');
                setExpanded(true);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'liveChat'
                  ? isActuallyReplay
                    ? 'bg-white text-[#0f0f0f]'
                    : 'bg-red-600/15 text-white border border-red-500/40'
                  : 'text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.11]'
              }`}
            >
              {!isActuallyReplay && <Radio className="w-3.5 h-3.5 text-red-500 shrink-0" />}
              <span className="truncate">
                {isActuallyReplay
                  ? isVi
                    ? 'Xem lại trò chuyện trực tiếp'
                    : 'Live chat replay'
                  : isVi
                  ? 'Trò chuyện trực tiếp'
                  : 'Live chat'}
              </span>
              {liveChatMessages.length > 0 && (
                <span
                  className={`text-[11px] tabular-nums ${
                    activeTab === 'liveChat' && isActuallyReplay ? 'text-zinc-700' : 'text-zinc-400'
                  }`}
                >
                  {liveChatMessages.length}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="yt-tab-comments"
              onClick={() => {
                selectTab('comments');
                setExpanded(true);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'comments'
                  ? 'bg-white text-[#0f0f0f]'
                  : 'text-zinc-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.11]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>{isVi ? 'Bình luận' : 'Comments'}</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-white min-w-0">
            <MessageSquare className="w-4 h-4 text-zinc-400 shrink-0" />
            <span>{isVi ? 'Bình luận' : 'Comments'}</span>
            {displayCount && (
              <span className="text-xs font-normal text-zinc-400 tabular-nums">
                {displayCount}
              </span>
            )}
          </div>
        )}

        {!compactMode && (
          <button
            type="button"
            data-testid="yt-comments-toggle"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="px-2 py-1 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800/80 flex items-center gap-1 shrink-0 transition cursor-pointer"
          >
            <span>{expanded ? (isVi ? 'Thu gọn' : 'Hide') : isVi ? 'Mở rộng' : 'Expand'}</span>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        )}
      </div>
      )}

      {/* ==================== MODE A: LIVE STREAM CHAT OR LIVE CHAT REPLAY ==================== */}
      {supportsLiveChat && activeTab === 'liveChat' ? (
        <div
          data-testid="yt-live-chat-panel"
          data-replay={isActuallyReplay ? 'true' : 'false'}
          className={`flex flex-col bg-transparent relative ${
            compactMode ? 'flex-1 min-h-0' : ''
          }`}
        >
          {/* Live Chat Filter Subheader (Trò chuyện trực tiếp vs Tin nhắn hàng đầu) */}
          {expanded && (
            <div className="px-3.5 py-2 border-b border-white/[0.07] bg-white/[0.03] flex items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLiveChatMode('live')}
                  className={`px-2 py-1 rounded-md font-medium transition cursor-pointer ${
                    liveChatMode === 'live'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {isActuallyReplay
                    ? isVi
                      ? 'Xem lại tất cả'
                      : 'Live chat replay'
                    : isVi
                    ? 'Tất cả tin nhắn'
                    : 'Live chat'}
                </button>
                <button
                  type="button"
                  onClick={() => setLiveChatMode('top')}
                  className={`px-2 py-1 rounded-md font-medium transition cursor-pointer ${
                    liveChatMode === 'top'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {isActuallyReplay
                    ? isVi
                      ? 'Tin nhắn hàng đầu'
                      : 'Top chat replay'
                    : isVi
                    ? 'Tin nhắn hàng đầu'
                    : 'Top chat'}
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-zinc-400">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isActuallyReplay
                      ? liveChatConnected
                        ? 'bg-emerald-400'
                        : 'bg-zinc-600'
                      : liveChatConnected
                      ? 'bg-red-500 animate-pulse'
                      : 'bg-zinc-600'
                  }`}
                />
                <span>
                  {loadingLiveChat
                    ? isVi
                      ? 'Đang tải...'
                      : 'Loading...'
                    : isActuallyReplay
                    ? isVi
                      ? 'Phát lại tin nhắn'
                      : 'Replay'
                    : liveChatConnected
                    ? isVi
                      ? 'Thời gian thực'
                      : 'Real-time'
                    : isVi
                    ? 'Phòng trò chuyện'
                    : 'Chat room'}
                </span>
              </div>
            </div>
          )}

          {expanded && (
            <div className={`relative ${compactMode ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
              <div
                ref={liveChatScrollRef}
                onScroll={handleLiveChatScroll}
                className={`px-3.5 py-3 space-y-2.5 overflow-y-auto ${
                  compactMode ? 'flex-1 min-h-0' : 'max-h-[380px] min-h-[200px]'
                }`}
              >
                {loadingLiveChat && liveChatMessages.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400">
                    <Loader2 className="w-5 h-5 animate-spin text-white/75" />
                    <span className="text-xs">
                      {isActuallyReplay
                        ? isVi
                          ? 'Đang tải bản xem lại trò chuyện trực tiếp...'
                          : 'Loading live chat replay...'
                        : isVi
                        ? 'Đang tải cuộc trò chuyện trực tiếp từ YouTube...'
                        : 'Connecting to YouTube live chat...'}
                    </span>
                  </div>
                ) : liveChatMessages.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <Radio className="w-5 h-5 text-red-500/80 mx-auto" />
                    <p className="text-xs text-zinc-300 font-medium">
                      {isActuallyReplay
                        ? isVi
                          ? 'Bản xem lại trò chuyện trực tiếp'
                          : 'Live chat replay'
                        : isVi
                        ? 'Chào mừng đến với cuộc trò chuyện trực tiếp!'
                        : 'Welcome to live chat!'}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {isActuallyReplay
                        ? isVi
                          ? 'Tin nhắn đã phát trong buổi livestream sẽ hiển thị tại đây.'
                          : 'Messages from the original livestream will appear here.'
                        : isVi
                        ? 'Tin nhắn mới từ người xem sẽ tự động xuất hiện theo thời gian thực.'
                        : 'Live messages from viewers will stream here in real time.'}
                    </p>
                  </div>
                ) : (
                  liveChatMessages.map((m) => {
                    const clockLabel = formatLiveChatClockTime(
                      m.timestampMs,
                      m.timestampText,
                      isActuallyReplay
                    );
                    return (
                    <div
                      key={m.id}
                      data-testid="yt-live-chat-message"
                      data-user-owned={m.isUserOwned ? 'true' : 'false'}
                      className={`flex items-start gap-2 text-xs group ${
                        m.superChatAmount
                          ? 'p-2 rounded-lg bg-amber-500/15 border border-amber-400/30'
                          : m.isUserOwned
                          ? 'px-2 py-1.5 -mx-1 rounded-lg bg-red-500/[0.12] border border-red-500/25'
                          : ''
                      }`}
                    >
                      {m.authorAvatar ? (
                        <img
                          src={m.authorAvatar}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 rounded-full object-cover bg-zinc-800 shrink-0 mt-0.5"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-zinc-800 text-zinc-200 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {m.author.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0 leading-relaxed">
                        {clockLabel && (
                          <span className="text-[10px] font-mono text-zinc-500 mr-1.5 tabular-nums">
                            {clockLabel}
                          </span>
                        )}
                        <span
                          className={`font-semibold mr-1.5 ${
                            m.isUserOwned
                              ? 'text-red-400'
                              : m.isCreator
                              ? 'px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300'
                              : m.isModerator
                              ? 'text-sky-400'
                              : m.isMember
                              ? 'text-emerald-400'
                              : 'text-zinc-400'
                          }`}
                        >
                          {m.author}
                        </span>
                        {m.isUserOwned && (
                          <span className="inline-block mr-1.5 px-1.5 py-0.2 rounded bg-red-500/25 text-red-200 font-semibold text-[10px]">
                            {isVi ? 'Bạn' : 'You'}
                          </span>
                        )}
                        {m.superChatAmount && (
                          <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-bold text-[10px] tabular-nums">
                            {m.superChatAmount}
                          </span>
                        )}
                        <span className="text-zinc-100 break-words">
                          {m.runs && m.runs.length > 0
                            ? m.runs.map((run, rIdx) =>
                                run.emojiUrl ? (
                                  <img
                                    key={rIdx}
                                    src={run.emojiUrl}
                                    alt={run.emojiAlt || ''}
                                    referrerPolicy="no-referrer"
                                    className="w-4 h-4 inline-block align-text-bottom mx-0.5"
                                  />
                                ) : (
                                  <React.Fragment key={rIdx}>{run.text}</React.Fragment>
                                )
                              )
                            : m.text}
                        </span>
                      </div>
                      {m.isUserOwned && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = communityOnly.find((c) => c.id === m.id);
                            if (matched) void handleDeleteComment(matched);
                          }}
                          aria-label={isVi ? 'Xóa tin nhắn' : 'Delete message'}
                          className="opacity-70 hover:opacity-100 p-1 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    );
                  })
                )}
              </div>

              {/* Floating Scroll-to-Live Button when User Scrolled Up */}
              {!liveChatAutoScroll && (
                <button
                  type="button"
                  onClick={scrollLiveChatToBottom}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-zinc-900/95 border border-white/15 text-white text-[11px] font-semibold shadow-lg flex items-center gap-1.5 hover:bg-zinc-800 transition cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>
                    {unreadLiveCount > 0
                      ? isVi
                        ? `${unreadLiveCount} tin nhắn mới`
                        : `${unreadLiveCount} new messages`
                      : isVi
                      ? 'Cuộn xuống mới nhất'
                      : 'Jump to live'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Live Chat Input Bar (Active Live) OR Authentic Replay Notice (VOD Replay) */}
          {isActuallyReplay ? (
            <div className="px-4 py-2.5 border-t border-white/[0.08] bg-black/35 text-center text-[11.5px] text-zinc-400 shrink-0">
              {isVi
                ? 'Đang phát lại cuộc trò chuyện trực tiếp của buổi livestream này.'
                : 'Viewing live chat replay from this past livestream.'}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitComment(liveChatDraft, '', true);
              }}
              className="px-3.5 py-2.5 border-t border-white/[0.1] bg-black/40 backdrop-blur-2xl flex items-center gap-2.5 shrink-0"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-white/15 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-white/[0.12] border border-white/15 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {userInitial}
                </div>
              )}
              <input
                type="text"
                data-testid="yt-live-chat-input"
                aria-label={isVi ? 'Trò chuyện trực tiếp' : 'Live chat message'}
                value={liveChatDraft}
                onChange={(e) => setLiveChatDraft(e.target.value)}
                maxLength={300}
                placeholder={isVi ? 'Trò chuyện công khai...' : 'Chat publicly...'}
                className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-white/[0.09] border border-white/[0.12] focus:border-white/40 text-xs sm:text-sm text-white placeholder:text-zinc-400 outline-none transition"
              />
              <button
                type="submit"
                data-testid="yt-live-chat-submit"
                disabled={!liveChatDraft.trim() || submitting}
                aria-label={isVi ? 'Gửi tin nhắn trực tiếp' : 'Send live chat'}
                className="h-9 px-3.5 rounded-full bg-red-600 hover:bg-red-500 disabled:bg-white/[0.08] disabled:text-zinc-500 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{isVi ? 'Gửi' : 'Send'}</span>
              </button>
            </form>
          )}
        </div>
      ) : (
        /* ==================== MODE B: AUTHENTIC YOUTUBE GLASS COMMENTS ==================== */
        <div
          className={
            compactMode
              ? 'flex-1 flex flex-col min-h-0 bg-transparent'
              : 'px-4 py-3.5 bg-transparent space-y-4'
          }
        >
          {/* Desktop Top Comment Composer (Exact YouTube Web Placement) */}
          {!compactMode && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitComment(draftText, '', false);
              }}
              className="flex items-center gap-3 shrink-0"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-white/[0.1] border border-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {userInitial}
                </div>
              )}

              <div className="flex-1 min-w-0 flex items-center gap-2">
                <input
                  type="text"
                  data-testid="yt-comment-input"
                  aria-label={isVi ? 'Viết bình luận công khai' : 'Add a public comment'}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  maxLength={1000}
                  placeholder={isVi ? 'Viết bình luận...' : 'Add a comment...'}
                  className="flex-1 min-w-0 h-10 px-4 rounded-full bg-white/[0.07] border border-white/[0.1] focus:border-white/40 text-xs sm:text-sm text-white placeholder:text-zinc-400 outline-none transition"
                />
                <button
                  type="submit"
                  data-testid="yt-comment-submit"
                  disabled={!draftText.trim() || submitting}
                  aria-label={isVi ? 'Đăng bình luận' : 'Post comment'}
                  className="h-10 px-4 rounded-full bg-white hover:bg-zinc-200 disabled:bg-white/[0.08] disabled:text-zinc-500 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{isVi ? 'Bình luận' : 'Comment'}</span>
                </button>
              </div>
            </form>
          )}

          {expanded && (
            <>
              {/* Authentic YouTube Frosted Sort Pills Bar (Hàng đầu | Mới nhất) */}
              <div
                className={`flex items-center justify-between gap-2 flex-wrap shrink-0 ${
                  compactMode ? 'px-4 py-2.5 border-b border-white/[0.07]' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 hidden sm:inline" />
                  {(['top', 'newest'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`yt-comments-sort-${mode}`}
                      onClick={() => setSortBy(mode)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                        sortBy === mode
                          ? 'yt-liquid-glass-pill-active text-white'
                          : 'yt-liquid-glass-pill text-zinc-200'
                      }`}
                    >
                      {mode === 'top'
                        ? isVi
                          ? 'Hàng đầu'
                          : 'Top'
                        : isVi
                        ? 'Mới nhất'
                        : 'Newest'}
                    </button>
                  ))}
                </div>

                {!user && (
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="text-[11px] text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer transition"
                  >
                    {isVi ? 'Đăng nhập để đồng bộ' : 'Sign in to sync'}
                  </button>
                )}
              </div>

              {/* Scrollable Comments Thread */}
              {loadingYt && topLevelComments.length === 0 ? (
                <div className="py-10 flex-1 flex items-center justify-center gap-2 text-xs text-zinc-300">
                  <Loader2 className="w-4 h-4 animate-spin text-white/80" />
                  <span>
                    {isVi ? 'Đang tải bình luận từ YouTube...' : 'Loading YouTube comments...'}
                  </span>
                </div>
              ) : topLevelComments.length === 0 ? (
                <div className="py-8 flex-1 text-center text-xs text-zinc-400 px-4">
                  {isVi
                    ? 'Chưa có bình luận nào. Hãy là người đầu tiên bình luận!'
                    : 'No comments yet. Be the first to comment!'}
                </div>
              ) : (
                <div
                  ref={commentsListRef}
                  className={`space-y-4 overflow-y-auto ${
                    compactMode ? 'flex-1 min-h-0 px-4 py-3.5' : 'max-h-[480px] pr-1'
                  }`}
                >
                  {topLevelComments.map((c) => {
                    const liked = Boolean(likedIds[c.id]);
                    const disliked = Boolean(dislikedIds[c.id]);
                    const childReplies = repliesByParent[c.id] || [];
                    const displayLikes = liked
                      ? c.likeCount > 0 && c.likeCount < 1000
                        ? String(c.likeCount + 1)
                        : c.likeCountText || '1'
                      : c.likeCountText || (c.likeCount > 0 ? String(c.likeCount) : '');
                    const totalReplyCount = Math.max(childReplies.length, c.replyCount || 0);

                    return (
                      <div
                        key={c.id}
                        data-testid="yt-comment-item"
                        className="flex items-start gap-3 group"
                      >
                        {c.authorAvatar ? (
                          <img
                            src={c.authorAvatar}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover bg-white/10 shrink-0 mt-0.5 border border-white/10"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-white/[0.12] border border-white/10 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {c.author.slice(0, 1).toUpperCase()}
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap text-[12px]">
                            <span
                              className={`font-semibold truncate ${
                                c.isCreator
                                  ? 'px-2 py-0.5 rounded-full bg-white/15 text-white'
                                  : c.isUserOwned
                                  ? 'text-red-300'
                                  : 'text-zinc-300'
                              }`}
                            >
                              {c.author}
                            </span>
                            {c.publishedTime && (
                              <>
                                <span className="text-zinc-500" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-[11.5px] text-zinc-400">{c.publishedTime}</span>
                              </>
                            )}
                          </div>

                          <p className="text-[13.5px] text-white/95 leading-[1.45] whitespace-pre-wrap break-words">
                            {c.text}
                          </p>

                          {/* Authentic YouTube Comment Action Row: 👍 Like | 👎 Dislike | 💬 Reply | Delete */}
                          <div className="flex items-center gap-4 pt-1">
                            <button
                              type="button"
                              aria-label={isVi ? 'Thích bình luận' : 'Like comment'}
                              aria-pressed={liked}
                              onClick={() => {
                                setLikedIds((prev) => ({ ...prev, [c.id]: !prev[c.id] }));
                                setDislikedIds((prev) => ({ ...prev, [c.id]: false }));
                              }}
                              className={`flex items-center gap-1.5 text-[12px] font-medium transition cursor-pointer ${
                                liked ? 'text-white' : 'text-zinc-300 hover:text-white'
                              }`}
                            >
                              <AnimatedActionIcon kind="like" active={liked} tone="crimson" compact>
                                <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-white' : ''}`} />
                              </AnimatedActionIcon>
                              {displayLikes && (
                                <span className="font-num tabular-nums text-[11.5px]">
                                  {displayLikes}
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              aria-label={isVi ? 'Không thích bình luận' : 'Dislike comment'}
                              aria-pressed={disliked}
                              onClick={() => {
                                setDislikedIds((prev) => ({ ...prev, [c.id]: !prev[c.id] }));
                                setLikedIds((prev) => ({ ...prev, [c.id]: false }));
                              }}
                              className={`flex items-center transition cursor-pointer ${
                                disliked ? 'text-white' : 'text-zinc-300 hover:text-white'
                              }`}
                            >
                              <AnimatedActionIcon kind="dislike" active={disliked} compact>
                                <ThumbsDown className={`w-3.5 h-3.5 ${disliked ? 'fill-white' : ''}`} />
                              </AnimatedActionIcon>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReplyingToId((cur) => (cur === c.id ? null : c.id));
                                setReplyDraft('');
                              }}
                              className="flex items-center gap-1.5 text-[11.5px] font-semibold text-zinc-300 hover:text-white transition cursor-pointer"
                            >
                              <AnimatedActionIcon kind="comment" active={replyingToId === c.id} compact>
                                <MessageSquare className="w-3.5 h-3.5" />
                              </AnimatedActionIcon>
                              <span>
                                {totalReplyCount > 0
                                  ? `${totalReplyCount}`
                                  : isVi
                                  ? 'Phản hồi'
                                  : 'Reply'}
                              </span>
                            </button>

                            {c.isUserOwned && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(c)}
                                aria-label={isVi ? 'Xóa bình luận' : 'Delete comment'}
                                className="text-[11.5px] text-zinc-400 hover:text-red-400 flex items-center gap-1 transition cursor-pointer ml-auto"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isVi ? 'Xóa' : 'Delete'}</span>
                              </button>
                            )}
                          </div>

                          {/* Inline Reply Box */}
                          {replyingToId === c.id && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSubmitComment(replyDraft, c.id, false);
                              }}
                              className="pt-2 flex items-center gap-2"
                            >
                              <CornerDownRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              <input
                                type="text"
                                autoFocus
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                maxLength={1000}
                                placeholder={
                                  isVi ? `Phản hồi ${c.author}...` : `Reply to ${c.author}...`
                                }
                                className="flex-1 min-w-0 bg-white/[0.06] border border-white/[0.14] focus:border-white/40 rounded-full px-3 py-1.5 text-xs text-white placeholder:text-zinc-400 outline-none"
                              />
                              <button
                                type="submit"
                                disabled={!replyDraft.trim() || submitting}
                                className="px-3 py-1.5 rounded-full bg-white disabled:bg-white/10 disabled:text-zinc-500 text-zinc-950 text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                {isVi ? 'Gửi' : 'Send'}
                              </button>
                            </form>
                          )}

                          {/* Nested Replies */}
                          {childReplies.length > 0 && (
                            <div className="pt-2.5 pl-3 border-l border-white/[0.12] space-y-2.5">
                              {childReplies.map((r) => (
                                <div key={r.id} className="flex items-start gap-2">
                                  <div className="w-6 h-6 rounded-full bg-white/[0.12] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {r.author.slice(0, 1).toUpperCase()}
                                  </div>
                                  <div className="flex-1 min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11.5px] font-semibold text-zinc-200">
                                        {r.author}
                                      </span>
                                      <span className="text-[10.5px] text-zinc-400">
                                        {r.publishedTime}
                                      </span>
                                    </div>
                                    <p className="text-xs text-white/90 whitespace-pre-wrap break-words leading-relaxed">
                                      {r.text}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Mobile Sticky Bottom Comment Composer (Exact YouTube Mobile Comments Sheet UX!) */}
              {compactMode && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSubmitComment(draftText, '', false);
                  }}
                  data-testid="yt-mobile-comment-composer"
                  className="px-3.5 py-2.5 border-t border-white/[0.1] bg-black/45 backdrop-blur-2xl flex items-center gap-2.5 shrink-0"
                >
                  {user?.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-white/[0.14] border border-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {userInitial}
                    </div>
                  )}

                  <input
                    type="text"
                    data-testid="yt-comment-input"
                    aria-label={isVi ? 'Viết bình luận công khai' : 'Add a public comment'}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    maxLength={1000}
                    placeholder={isVi ? 'Viết bình luận...' : 'Add a comment...'}
                    className="flex-1 min-w-0 h-9 px-3.5 rounded-full bg-white/[0.09] border border-white/[0.12] focus:border-white/40 text-xs text-white placeholder:text-zinc-400 outline-none transition"
                  />

                  <button
                    type="submit"
                    data-testid="yt-comment-submit"
                    disabled={!draftText.trim() || submitting}
                    aria-label={isVi ? 'Đăng bình luận' : 'Post comment'}
                    className="w-9 h-9 rounded-full bg-white hover:bg-zinc-200 disabled:bg-white/[0.08] disabled:text-zinc-500 text-zinc-950 flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
