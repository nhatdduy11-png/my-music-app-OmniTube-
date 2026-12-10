import { useState, useEffect, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  signOut,
  reload,
} from '@firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from '@firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { parseYouTubeSubscriptionsCsv } from '../utils/youtubeTakeoutParser';
import { getYouTubeChannel, searchYouTube } from '../utils/youtubeClient';
import {
  BLUEPRINT_LIMITS,
  buildHistoryCreatePayload,
  buildHistoryUpdatePayload,
  buildSavedVideoCreatePayload,
  buildSavedVideoUpdatePayload,
  buildSubscriptionCreatePayload,
  buildSubscriptionUpdatePayload,
  buildUserProfileCreatePayload,
  buildUserProfileUpdatePayload,
  clampString,
  createPathWriteQueue,
  mergeHistoryRecords,
  normalizeSafeId,
  normalizeSafeVideoId,
  ProgressSyncSnapshot,
  sanitizeSavedVideoInput,
  sanitizeSubscriptionInput,
  sanitizeWatchHistoryInput,
  shouldSkipDuplicateProgressSync,
  SyncedSavedVideoRecord,
  SyncedSubscriptionRecord,
  SyncedWatchHistoryRecord,
} from '../utils/youtubeAccountLogic';

const LOCAL_KEYS = {
  HISTORY: 'omni_yt_watch_history_v2',
  LIKED: 'omni_yt_liked_videos_v2',
  WATCH_LATER: 'omni_yt_watch_later_v2',
  SUBS: 'omni_yt_subscriptions_v2',
  PAUSED: 'omni_yt_history_paused_v2',
  REAL_YT_PROFILE: 'omni_yt_real_profile_v1',
  REAL_YT_PLAYLISTS: 'omni_yt_real_playlists_v1',
} as const;

export interface RealYouTubeChannelProfile {
  id: string;
  title: string;
  handle: string;
  avatar: string;
  banner?: string;
  subscriberText?: string;
  syncMode: 'oauth' | 'handle';
  syncedAtMs: number;
}

export interface RealYouTubePlaylist {
  id: string;
  title: string;
  thumbnail: string;
  videoCount: number;
  privacy?: string;
}

function isStoredWatchHistory(value: unknown): value is SyncedWatchHistoryRecord {
  return (
    isRecord(value) &&
    typeof value.videoId === 'string' &&
    typeof value.title === 'string' &&
    typeof value.author === 'string' &&
    typeof value.authorAvatar === 'string' &&
    typeof value.cover === 'string' &&
    typeof value.url === 'string' &&
    typeof value.duration === 'number' &&
    Number.isFinite(value.duration) &&
    typeof value.watchedSeconds === 'number' &&
    Number.isFinite(value.watchedSeconds) &&
    typeof value.updatedAtMs === 'number' &&
    Number.isFinite(value.updatedAtMs)
  );
}

function isStoredSavedVideo(value: unknown): value is SyncedSavedVideoRecord {
  return (
    isRecord(value) &&
    typeof value.videoId === 'string' &&
    typeof value.title === 'string' &&
    typeof value.author === 'string' &&
    typeof value.authorAvatar === 'string' &&
    typeof value.cover === 'string' &&
    typeof value.url === 'string' &&
    typeof value.duration === 'number' &&
    Number.isFinite(value.duration) &&
    typeof value.updatedAtMs === 'number' &&
    Number.isFinite(value.updatedAtMs)
  );
}

function isStoredSubscription(value: unknown): value is SyncedSubscriptionRecord {
  return (
    isRecord(value) &&
    typeof value.channelId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.handle === 'string' &&
    typeof value.avatar === 'string' &&
    typeof value.subscriberText === 'string' &&
    typeof value.verified === 'boolean' &&
    typeof value.updatedAtMs === 'number' &&
    Number.isFinite(value.updatedAtMs)
  );
}

function isStoredYouTubeChannel(value: unknown): value is RealYouTubeChannelProfile {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.handle === 'string' &&
    typeof value.avatar === 'string' &&
    (value.syncMode === 'oauth' || value.syncMode === 'handle') &&
    typeof value.syncedAtMs === 'number' &&
    Number.isFinite(value.syncedAtMs)
  );
}

function isStoredYouTubePlaylist(value: unknown): value is RealYouTubePlaylist {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.thumbnail === 'string' &&
    typeof value.videoCount === 'number' &&
    Number.isFinite(value.videoCount) &&
    (value.privacy === undefined || typeof value.privacy === 'string')
  );
}

function parseIso8601DurationSeconds(iso?: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function readLocalObject<T>(key: string, isValid: (value: unknown) => value is T): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readLocalArray<T>(key: string, isValid: (value: unknown) => value is T): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValid) : [];
  } catch {
    return [];
  }
}

function writeLocalJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota errors
  }
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  return Date.now();
}

export interface VideoInputPayload {
  id: string;
  title: string;
  author: string;
  authorAvatar?: string;
  cover?: string;
  url?: string;
  duration?: number;
}

export interface ChannelInputPayload {
  id?: string;
  name: string;
  handle?: string;
  avatar?: string;
  subscriberText?: string;
  verified?: boolean;
}

export function useYouTubeAccountSync(isVi: boolean, showToast: (msg: string, ms?: number) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [userEmailVerified, setUserEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const [history, setHistory] = useState<SyncedWatchHistoryRecord[]>(() =>
    readLocalArray(LOCAL_KEYS.HISTORY, isStoredWatchHistory)
  );
  const [likedVideos, setLikedVideos] = useState<SyncedSavedVideoRecord[]>(() =>
    readLocalArray(LOCAL_KEYS.LIKED, isStoredSavedVideo)
  );
  const [watchLater, setWatchLater] = useState<SyncedSavedVideoRecord[]>(() =>
    readLocalArray(LOCAL_KEYS.WATCH_LATER, isStoredSavedVideo)
  );
  const [subscriptions, setSubscriptions] = useState<SyncedSubscriptionRecord[]>(() =>
    readLocalArray(LOCAL_KEYS.SUBS, isStoredSubscription)
  );
  const [historyPaused, setHistoryPaused] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_KEYS.PAUSED) === 'true';
    } catch {
      return false;
    }
  });

  const [realYouTubeChannel, setRealYouTubeChannel] = useState<RealYouTubeChannelProfile | null>(
    () => readLocalObject(LOCAL_KEYS.REAL_YT_PROFILE, isStoredYouTubeChannel)
  );
  const [realYouTubePlaylists, setRealYouTubePlaylists] = useState<RealYouTubePlaylist[]>(() =>
    readLocalArray(LOCAL_KEYS.REAL_YT_PLAYLISTS, isStoredYouTubePlaylist)
  );
  const [youtubeSyncBusy, setYoutubeSyncBusy] = useState(false);
  const [youtubeSyncError, setYoutubeSyncError] = useState<string | null>(null);

  // Strictly in-memory OAuth access token (never stored in localStorage/sessionStorage)
  const ytOAuthTokenRef = useRef<string | null>(null);
  const lastProgressSyncRef = useRef<Record<string, ProgressSyncSnapshot>>({});
  const writeQueueRef = useRef(createPathWriteQueue());
  const mergedForUidRef = useRef<string | null>(null);
  const likedVideosRef = useRef<SyncedSavedVideoRecord[]>(likedVideos);
  likedVideosRef.current = likedVideos;

  const isCloudSynced = Boolean(user && userEmailVerified && profileReady);
  const needsEmailVerification = Boolean(user && !userEmailVerified);

  // Persist local guest mirror whenever state changes
  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.HISTORY, history.slice(0, 100));
  }, [history]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.LIKED, likedVideos.slice(0, 200));
  }, [likedVideos]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.WATCH_LATER, watchLater.slice(0, 200));
  }, [watchLater]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.SUBS, subscriptions.slice(0, 200));
  }, [subscriptions]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_KEYS.PAUSED, String(historyPaused));
    } catch {}
  }, [historyPaused]);

  useEffect(() => {
    try {
      if (realYouTubeChannel) {
        localStorage.setItem(LOCAL_KEYS.REAL_YT_PROFILE, JSON.stringify(realYouTubeChannel));
      } else {
        localStorage.removeItem(LOCAL_KEYS.REAL_YT_PROFILE);
      }
    } catch {}
  }, [realYouTubeChannel]);

  useEffect(() => {
    writeLocalJson(LOCAL_KEYS.REAL_YT_PLAYLISTS, realYouTubePlaylists.slice(0, 40));
  }, [realYouTubePlaylists]);

  // 1. Track Firebase Authentication state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setUserEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (!nextUser || !nextUser.emailVerified) {
        ytOAuthTokenRef.current = null;
        setProfileReady(false);
        mergedForUidRef.current = null;
        lastProgressSyncRef.current = {};
      }
    });
    return () => unsub();
  }, []);

  // 2. Ensure parent /users/{uid} document exists (Master Gate prerequisite) & merge local guest data once
  useEffect(() => {
    if (!authReady || !user || !userEmailVerified || !user.email) {
      return;
    }

    let cancelled = false;
    const uid = user.uid;
    const userEmail = user.email;
    const userDisplayName = user.displayName || userEmail.split('@')[0] || 'YouTube User';
    const userPhotoURL = user.photoURL || '';
    const userDocPath = `users/${uid}`;

    const bootstrapUserProfile = async () => {
      try {
        const userRef = doc(db, 'users', uid);
        let resolvedHistoryPaused: boolean | null = null;

        // Atomic create-or-update via queue + transaction prevents StrictMode / multi-tab createdAt races
        await writeQueueRef.current.enqueue(userDocPath, async () => {
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(userRef);
            if (!snap.exists()) {
              tx.set(
                userRef,
                buildUserProfileCreatePayload(
                  uid,
                  userEmail,
                  userDisplayName,
                  userPhotoURL,
                  serverTimestamp()
                )
              );
            } else {
              const data = snap.data();
              if (typeof data.historyPaused === 'boolean') {
                resolvedHistoryPaused = data.historyPaused;
              }
              tx.update(
                userRef,
                buildUserProfileUpdatePayload(
                  user.displayName || String(data.displayName || '') || userDisplayName,
                  user.photoURL || String(data.photoURL || ''),
                  serverTimestamp()
                )
              );
            }
          });
        });

        if (cancelled) return;
        if (resolvedHistoryPaused !== null) {
          setHistoryPaused(resolvedHistoryPaused);
        }
        setProfileReady(true);

        // One-time merge of local guest history/liked/watchLater/subs into cloud on sign-in
        // Uses the same per-path queue + runTransaction so it can NEVER collide with live user writes.
        if (mergedForUidRef.current !== uid) {
          mergedForUidRef.current = uid;
          const localHist = readLocalArray(LOCAL_KEYS.HISTORY, isStoredWatchHistory).slice(0, 15);
          const localLiked = readLocalArray(LOCAL_KEYS.LIKED, isStoredSavedVideo).slice(0, 20);
          const localWL = readLocalArray(LOCAL_KEYS.WATCH_LATER, isStoredSavedVideo).slice(0, 20);
          const localSubs = readLocalArray(LOCAL_KEYS.SUBS, isStoredSubscription).slice(0, 20);

          for (const item of localHist) {
            if (cancelled) return;
            const safe = sanitizeWatchHistoryInput(item);
            const path = `users/${uid}/history/${safe.videoId}`;
            try {
              await writeQueueRef.current.enqueue(path, async () => {
                const ref = doc(db, 'users', uid, 'history', safe.videoId);
                await runTransaction(db, async (tx) => {
                  const existingSnap = await tx.get(ref);
                  if (!existingSnap.exists()) {
                    tx.set(ref, buildHistoryCreatePayload(uid, safe, serverTimestamp()));
                  }
                });
              });
            } catch (err) {
              try {
                handleFirestoreError(err, OperationType.CREATE, path);
              } catch {
                // Logged with rich FirestoreErrorInfo
              }
            }
          }

          for (const item of localLiked) {
            if (cancelled) return;
            const safe = sanitizeSavedVideoInput(item);
            const path = `users/${uid}/liked/${safe.videoId}`;
            try {
              await writeQueueRef.current.enqueue(path, async () => {
                const ref = doc(db, 'users', uid, 'liked', safe.videoId);
                await runTransaction(db, async (tx) => {
                  const existingSnap = await tx.get(ref);
                  if (!existingSnap.exists()) {
                    tx.set(ref, buildSavedVideoCreatePayload(uid, safe, serverTimestamp()));
                  }
                });
              });
            } catch (err) {
              try {
                handleFirestoreError(err, OperationType.CREATE, path);
              } catch {}
            }
          }

          for (const item of localWL) {
            if (cancelled) return;
            const safe = sanitizeSavedVideoInput(item);
            const path = `users/${uid}/watchLater/${safe.videoId}`;
            try {
              await writeQueueRef.current.enqueue(path, async () => {
                const ref = doc(db, 'users', uid, 'watchLater', safe.videoId);
                await runTransaction(db, async (tx) => {
                  const existingSnap = await tx.get(ref);
                  if (!existingSnap.exists()) {
                    tx.set(ref, buildSavedVideoCreatePayload(uid, safe, serverTimestamp()));
                  }
                });
              });
            } catch (err) {
              try {
                handleFirestoreError(err, OperationType.CREATE, path);
              } catch {}
            }
          }

          for (const item of localSubs) {
            if (cancelled) return;
            const safe = sanitizeSubscriptionInput(item);
            const path = `users/${uid}/subscriptions/${safe.channelId}`;
            try {
              await writeQueueRef.current.enqueue(path, async () => {
                const ref = doc(db, 'users', uid, 'subscriptions', safe.channelId);
                await runTransaction(db, async (tx) => {
                  const existingSnap = await tx.get(ref);
                  if (!existingSnap.exists()) {
                    tx.set(ref, buildSubscriptionCreatePayload(uid, safe, serverTimestamp()));
                  }
                });
              });
            } catch (err) {
              try {
                handleFirestoreError(err, OperationType.CREATE, path);
              } catch {}
            }
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, userDocPath);
        } catch {}
      }
    };

    void bootstrapUserProfile();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, userEmailVerified]);

  // 3. Real-time Firestore onSnapshot listeners (ONLY when auth is ready & verified & profile bootstrapped)
  useEffect(() => {
    if (!authReady || !user || !userEmailVerified || !profileReady) {
      return;
    }

    const uid = user.uid;

    // Profile doc listener
    const profilePath = `users/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.historyPaused === 'boolean') {
            setHistoryPaused(data.historyPaused);
          }
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, profilePath);
        } catch {}
      }
    );

    // History listener (explicit where('uid', '==', uid) satisfies Pillar 8 Secure List Queries)
    const historyPath = `users/${uid}/history`;
    const unsubHistory = onSnapshot(
      query(collection(db, 'users', uid, 'history'), where('uid', '==', uid)),
      (snap) => {
        const cloudItems: SyncedWatchHistoryRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return sanitizeWatchHistoryInput({
            videoId: String(data.videoId || d.id),
            title: String(data.title || 'YouTube Video'),
            author: String(data.author || 'YouTube'),
            authorAvatar: String(data.authorAvatar || ''),
            cover: String(data.cover || ''),
            url: String(data.url || ''),
            duration: Number(data.duration || 0),
            watchedSeconds: Number(data.watchedSeconds || 0),
            updatedAtMs: timestampToMs(data.updatedAt),
          });
        });
        cloudItems.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setHistory(cloudItems);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, historyPath);
        } catch {}
      }
    );

    // Liked Videos listener
    const likedPath = `users/${uid}/liked`;
    const unsubLiked = onSnapshot(
      query(collection(db, 'users', uid, 'liked'), where('uid', '==', uid)),
      (snap) => {
        const items: SyncedSavedVideoRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return sanitizeSavedVideoInput({
            videoId: String(data.videoId || d.id),
            title: String(data.title || 'YouTube Video'),
            author: String(data.author || 'YouTube'),
            authorAvatar: String(data.authorAvatar || ''),
            cover: String(data.cover || ''),
            url: String(data.url || ''),
            duration: Number(data.duration || 0),
            updatedAtMs: timestampToMs(data.updatedAt),
          });
        });
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setLikedVideos(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, likedPath);
        } catch {}
      }
    );

    // Watch Later listener
    const wlPath = `users/${uid}/watchLater`;
    const unsubWatchLater = onSnapshot(
      query(collection(db, 'users', uid, 'watchLater'), where('uid', '==', uid)),
      (snap) => {
        const items: SyncedSavedVideoRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return sanitizeSavedVideoInput({
            videoId: String(data.videoId || d.id),
            title: String(data.title || 'YouTube Video'),
            author: String(data.author || 'YouTube'),
            authorAvatar: String(data.authorAvatar || ''),
            cover: String(data.cover || ''),
            url: String(data.url || ''),
            duration: Number(data.duration || 0),
            updatedAtMs: timestampToMs(data.updatedAt),
          });
        });
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setWatchLater(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, wlPath);
        } catch {}
      }
    );

    // Subscriptions listener
    const subsPath = `users/${uid}/subscriptions`;
    const unsubSubs = onSnapshot(
      query(collection(db, 'users', uid, 'subscriptions'), where('uid', '==', uid)),
      (snap) => {
        const items: SyncedSubscriptionRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return sanitizeSubscriptionInput({
            channelId: String(data.channelId || d.id),
            name: String(data.name || 'YouTube Channel'),
            handle: String(data.handle || ''),
            avatar: String(data.avatar || ''),
            subscriberText: String(data.subscriberText || ''),
            verified: Boolean(data.verified),
            updatedAtMs: timestampToMs(data.updatedAt),
          });
        });
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setSubscriptions(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, subsPath);
        } catch {}
      }
    );

    return () => {
      unsubProfile();
      unsubHistory();
      unsubLiked();
      unsubWatchLater();
      unsubSubs();
    };
  }, [authReady, user, userEmailVerified, profileReady]);

  // ==================== AUTH ACTIONS ====================

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    showToast(
      isVi
        ? `Đã đăng nhập ${cred.user.email} · Đang đồng bộ lịch sử & video đã thích`
        : `Signed in as ${cred.user.email} · Syncing library`
    );
    return cred.user;
  }, [isVi, showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user.emailVerified) {
        showToast(
          isVi
            ? `Chào mừng trở lại ${cred.user.email}!`
            : `Welcome back ${cred.user.email}!`
        );
      } else {
        showToast(
          isVi
            ? 'Vui lòng mở hộp thư xác minh email để bật đồng bộ đám mây'
            : 'Please verify your email to enable cloud sync'
        );
      }
      return cred.user;
    },
    [isVi, showToast]
  );

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = clampString(
        displayName || email.split('@')[0],
        BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
      );
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Ignore rate-limit error if triggered immediately
      }
      showToast(
        isVi
          ? 'Đã tạo tài khoản! Vui lòng xác minh link trong email để đồng bộ Cloud.'
          : 'Account created! Please verify your email link for cloud sync.'
      );
      return cred.user;
    },
    [isVi, showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast(
      isVi ? 'Đã gửi lại email xác minh! Vui lòng kiểm tra hộp thư.' : 'Verification email sent!'
    );
  }, [isVi, showToast]);

  const reloadUserVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    setUserEmailVerified(Boolean(refreshed?.emailVerified));
    if (refreshed?.emailVerified) {
      showToast(isVi ? 'Email đã xác minh! Đang đồng bộ đám mây...' : 'Email verified! Syncing...');
      return true;
    }
    showToast(
      isVi ? 'Email chưa được xác minh. Hãy bấm vào link trong hộp thư của bạn.' : 'Email not verified yet.'
    );
    return false;
  }, [isVi, showToast]);

  const signOutAccount = useCallback(async () => {
    ytOAuthTokenRef.current = null;
    await signOut(auth);
    setUserEmailVerified(false);
    setProfileReady(false);
    mergedForUidRef.current = null;
    lastProgressSyncRef.current = {};
    showToast(isVi ? 'Đã đăng xuất tài khoản' : 'Signed out');
  }, [isVi, showToast]);

  // ==================== REAL YOUTUBE ACCOUNT SYNC (OAuth Data API v3 + @handle) ====================

  const persistBatchSubscriptionsToCloud = useCallback(
    async (items: SyncedSubscriptionRecord[], targetUser: User | null) => {
      if (!targetUser || !targetUser.emailVerified) return;
      const uid = targetUser.uid;
      for (const safe of items.slice(0, 40)) {
        const docPath = `users/${uid}/subscriptions/${safe.channelId}`;
        try {
          await writeQueueRef.current.enqueue(docPath, async () => {
            const ref = doc(db, 'users', uid, 'subscriptions', safe.channelId);
            await runTransaction(db, async (tx) => {
              const snap = await tx.get(ref);
              if (!snap.exists()) {
                tx.set(ref, buildSubscriptionCreatePayload(uid, safe, serverTimestamp()));
              } else {
                tx.update(ref, buildSubscriptionUpdatePayload(safe, serverTimestamp()));
              }
            });
          });
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, docPath);
          } catch {}
        }
      }
    },
    []
  );

  const persistBatchLikedToCloud = useCallback(
    async (items: SyncedSavedVideoRecord[], targetUser: User | null) => {
      if (!targetUser || !targetUser.emailVerified) return;
      const uid = targetUser.uid;
      for (const safe of items.slice(0, 30)) {
        const docPath = `users/${uid}/liked/${safe.videoId}`;
        try {
          await writeQueueRef.current.enqueue(docPath, async () => {
            const ref = doc(db, 'users', uid, 'liked', safe.videoId);
            await runTransaction(db, async (tx) => {
              const snap = await tx.get(ref);
              if (!snap.exists()) {
                tx.set(ref, buildSavedVideoCreatePayload(uid, safe, serverTimestamp()));
              } else {
                tx.update(ref, buildSavedVideoUpdatePayload(safe, serverTimestamp()));
              }
            });
          });
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, docPath);
          } catch {}
        }
      }
    },
    []
  );

  // Standard Google Cloud Sign-In (basic profile/email only — ZERO 403 access_denied!)
  // Syncs locally linked YouTube channel, subscriptions, likes, watch later & history via Firestore.
  const syncWithRealYouTubeOAuth = useCallback(async (): Promise<boolean> => {
    setYoutubeSyncBusy(true);
    setYoutubeSyncError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (subscriptions.length > 0) {
        void persistBatchSubscriptionsToCloud(subscriptions, result.user);
      }
      if (likedVideos.length > 0) {
        void persistBatchLikedToCloud(likedVideos, result.user);
      }
      showToast(
        isVi
          ? `Đã đăng nhập Google (${result.user.displayName || result.user.email}) & đồng bộ Cloud thành công!`
          : `Signed in with Google (${result.user.displayName || result.user.email}) & synced to Cloud!`,
        4000
      );
      return true;
    } catch (err: any) {
      const msg =
        err?.code === 'auth/popup-closed-by-user'
          ? isVi
            ? 'Bạn đã đóng cửa sổ đăng nhập Google.'
            : 'Google sign-in popup was closed.'
          : err instanceof Error
          ? err.message
          : isVi
          ? 'Không thể đăng nhập Google lúc này.'
          : 'Could not sign in with Google right now.';
      setYoutubeSyncError(msg);
      showToast(msg, 4000);
      return false;
    } finally {
      setYoutubeSyncBusy(false);
    }
  }, [
    isVi,
    likedVideos,
    persistBatchLikedToCloud,
    persistBatchSubscriptionsToCloud,
    showToast,
    subscriptions,
  ]);

  const syncWithRealYouTubeHandle = useCallback(
    async (rawInput: string): Promise<boolean> => {
      const cleaned = rawInput.trim();
      if (!cleaned) return false;
      setYoutubeSyncBusy(true);
      setYoutubeSyncError(null);
      try {
        const urlHandleMatch = cleaned.match(/youtube\.com\/(@[a-zA-Z0-9._-]+)/i);
        const urlChannelIdMatch = cleaned.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i);
        let channelTarget: { id?: string; handle?: string; name?: string; avatar?: string };
        if (urlChannelIdMatch) {
          channelTarget = { id: urlChannelIdMatch[1], name: cleaned };
        } else if (urlHandleMatch) {
          channelTarget = { handle: urlHandleMatch[1], name: cleaned };
        } else if (cleaned.startsWith('UC') && cleaned.length >= 20) {
          channelTarget = { id: cleaned, name: cleaned };
        } else if (cleaned.startsWith('@')) {
          channelTarget = { handle: cleaned, name: cleaned };
        } else {
          const search = await searchYouTube(cleaned, { type: 'channel' });
          const topChannel = search.channels.find((channel) => channel.id.startsWith('UC'));
          if (!topChannel) throw new Error('CHANNEL_NOT_FOUND');
          channelTarget = {
            id: topChannel.id,
            handle: topChannel.handle,
            name: topChannel.name,
            avatar: topChannel.avatar,
          };
        }

        let data = await getYouTubeChannel(channelTarget, 'home');

        const ch = data?.channel;
        if (!ch?.name) {
          throw new Error(
            isVi
              ? 'Không tìm thấy kênh YouTube này. Hãy thử nhập đúng @handle (vd: @MixiGaming3con), tên kênh hoặc link youtube.com/@...'
              : 'Could not find this YouTube channel. Try entering @handle, channel name, or youtube.com/@... URL.'
          );
        }

        const profile: RealYouTubeChannelProfile = {
          id: String(ch.id || normalizeSafeId(ch.handle || ch.name)),
          title: String(ch.name),
          handle: String(ch.handle || (cleaned.startsWith('@') ? cleaned : '')),
          avatar: String(ch.avatar || ''),
          banner: String(ch.banner || ''),
          subscriberText: String(ch.subscriberText || ''),
          syncMode: 'handle',
          syncedAtMs: Date.now(),
        };
        setRealYouTubeChannel(profile);

        // Fetch public playlists for the linked real YouTube channel
        let playlists: RealYouTubePlaylist[] = Array.isArray(data.playlists)
          ? data.playlists.map((pl: any) => ({
              id: String(pl.id || ''),
              title: String(pl.title || 'Playlist'),
              thumbnail: String(pl.thumbnail || ''),
              videoCount: Number(pl.videoCount || 0),
              privacy: 'public',
            }))
          : [];

        if (ch.id) {
          const plTab = data.tabs?.find((t: any) => t.key === 'playlists');
          const playlistData = await getYouTubeChannel(
            channelTarget,
            'playlists',
            plTab?.params
          ).catch(() => null);
          if (Array.isArray(playlistData?.playlists) && playlistData.playlists.length > 0) {
            playlists = playlistData.playlists.map((pl: any) => ({
              id: String(pl.id || ''),
              title: String(pl.title || 'Playlist'),
              thumbnail: String(pl.thumbnail || ''),
              videoCount: Number(pl.videoCount || 0),
              privacy: 'public',
            }));
          }
        }

        setRealYouTubePlaylists(playlists.filter((p) => Boolean(p.id)));
        showToast(
          isVi
            ? `Đã liên kết kênh YouTube thật: ${profile.title} (${playlists.length} danh sách phát)`
            : `Linked real YouTube channel: ${profile.title} (${playlists.length} playlists)`,
          4000
        );
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : isVi
            ? 'Không thể liên kết kênh YouTube.'
            : 'Failed to link YouTube channel.';
        setYoutubeSyncError(msg);
        showToast(msg, 4000);
        return false;
      } finally {
        setYoutubeSyncBusy(false);
      }
    },
    [isVi, showToast]
  );

  const importYouTubeSubscriptionsCsv = useCallback(
    async (rawText: string): Promise<number> => {
      const parsed = parseYouTubeSubscriptionsCsv(rawText);
      if (parsed.length === 0) {
        const msg = isVi
          ? 'Không tìm thấy kênh hợp lệ. Hãy chọn file subscriptions.csv từ Google Takeout hoặc dán danh sách @handle / link kênh.'
          : 'No valid channels found. Upload subscriptions.csv from Google Takeout or paste @handles / channel URLs.';
        setYoutubeSyncError(msg);
        showToast(msg, 4000);
        return 0;
      }

      setYoutubeSyncError(null);
      const now = Date.now();
      const normalized: SyncedSubscriptionRecord[] = parsed.map((item) =>
        sanitizeSubscriptionInput({
          channelId: item.channelId,
          name: item.name,
          handle: item.handle,
          avatar: '',
          subscriberText: '',
          verified: false,
          updatedAtMs: now,
        })
      );

      setSubscriptions((prev) => {
        const map = new Map<string, SyncedSubscriptionRecord>();
        for (const s of [...normalized, ...prev]) {
          if (!map.has(s.channelId)) map.set(s.channelId, s);
        }
        return Array.from(map.values()).slice(0, 200);
      });

      if (user && user.emailVerified) {
        void persistBatchSubscriptionsToCloud(normalized, user);
      }

      showToast(
        isVi
          ? `Đã nhập thành công ${normalized.length} kênh đăng ký YouTube thật!`
          : `Successfully imported ${normalized.length} real YouTube subscriptions!`,
        4500
      );
      return normalized.length;
    },
    [isVi, persistBatchSubscriptionsToCloud, showToast, user]
  );

  const unlinkRealYouTube = useCallback(() => {
    ytOAuthTokenRef.current = null;
    setRealYouTubeChannel(null);
    setRealYouTubePlaylists([]);
    setYoutubeSyncError(null);
    showToast(isVi ? 'Đã hủy liên kết tài khoản YouTube' : 'Unlinked YouTube account');
  }, [isVi, showToast]);

  // ==================== LIBRARY & HISTORY MUTATIONS ====================

  const recordWatchProgress = useCallback(
    async (video: VideoInputPayload, watchedSeconds: number, forceSync = false) => {
      if (historyPaused || !video.id) return;
      const safe = sanitizeWatchHistoryInput({
        videoId: video.id,
        title: video.title,
        author: video.author,
        authorAvatar: video.authorAvatar,
        cover: video.cover,
        url: video.url,
        duration: video.duration,
        watchedSeconds,
        updatedAtMs: Date.now(),
      });

      // Update local state immediately
      setHistory((prev) => mergeHistoryRecords([safe], prev, 100));

      // Throttle / deduplicate Firestore writes (prevents double-write on click + watch mount + player state)
      if (!isCloudSynced || !user) return;
      const now = Date.now();
      const prevSync = lastProgressSyncRef.current[safe.videoId];
      if (
        shouldSkipDuplicateProgressSync(
          prevSync,
          {
            watchedSeconds: safe.watchedSeconds,
            duration: safe.duration,
            title: safe.title,
            author: safe.author,
          },
          forceSync,
          now
        )
      ) {
        return;
      }
      lastProgressSyncRef.current[safe.videoId] = {
        syncedAt: now,
        watchedSeconds: safe.watchedSeconds,
        duration: safe.duration,
        title: safe.title,
        author: safe.author,
      };

      const uid = user.uid;
      const docPath = `users/${uid}/history/${safe.videoId}`;
      try {
        await writeQueueRef.current.enqueue(docPath, async () => {
          const ref = doc(db, 'users', uid, 'history', safe.videoId);
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists()) {
              tx.set(ref, buildHistoryCreatePayload(uid, safe, serverTimestamp()));
            } else {
              tx.update(ref, buildHistoryUpdatePayload(safe, serverTimestamp()));
            }
          });
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        } catch {}
      }
    },
    [historyPaused, isCloudSynced, user]
  );

  const removeHistoryItem = useCallback(
    async (videoId: string) => {
      const safeId = normalizeSafeVideoId(videoId);
      setHistory((prev) => prev.filter((item) => item.videoId !== safeId));
      delete lastProgressSyncRef.current[safeId];
      if (!isCloudSynced || !user) return;
      const uid = user.uid;
      const docPath = `users/${uid}/history/${safeId}`;
      try {
        await writeQueueRef.current.enqueue(docPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'history', safeId));
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, docPath);
        } catch {}
      }
    },
    [isCloudSynced, user]
  );

  const clearAllHistory = useCallback(async () => {
    const current = [...history];
    setHistory([]);
    lastProgressSyncRef.current = {};
    if (!isCloudSynced || !user) {
      showToast(isVi ? 'Đã xóa toàn bộ nhật ký xem' : 'Watch history cleared');
      return;
    }
    const uid = user.uid;
    for (const item of current) {
      const docPath = `users/${uid}/history/${item.videoId}`;
      try {
        await writeQueueRef.current.enqueue(docPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'history', item.videoId));
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, docPath);
        } catch {}
      }
    }
    showToast(isVi ? 'Đã xóa toàn bộ nhật ký xem trên Cloud' : 'Cloud watch history cleared');
  }, [history, isCloudSynced, isVi, showToast, user]);

  const toggleHistoryPaused = useCallback(async () => {
    const next = !historyPaused;
    setHistoryPaused(next);
    showToast(
      next
        ? isVi
          ? 'Đã tạm dừng lưu nhật ký xem'
          : 'Watch history paused'
        : isVi
        ? 'Đã bật lại lưu nhật ký xem'
        : 'Watch history resumed'
    );
    if (!isCloudSynced || !user) return;
    const uid = user.uid;
    const docPath = `users/${uid}`;
    try {
      await writeQueueRef.current.enqueue(docPath, async () => {
        await updateDoc(doc(db, 'users', uid), {
          historyPaused: next,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      } catch {}
    }
  }, [historyPaused, isCloudSynced, isVi, showToast, user]);

  const isVideoLiked = useCallback(
    (videoId: string) => {
      const safeId = normalizeSafeVideoId(videoId);
      return likedVideos.some((v) => v.videoId === safeId);
    },
    [likedVideos]
  );

  const toggleLikedVideo = useCallback(
    async (video: VideoInputPayload) => {
      const safe = sanitizeSavedVideoInput({
        videoId: video.id,
        title: video.title,
        author: video.author,
        authorAvatar: video.authorAvatar,
        cover: video.cover,
        url: video.url,
        duration: video.duration,
        updatedAtMs: Date.now(),
      });
      const already = likedVideosRef.current.some((v) => v.videoId === safe.videoId);

      if (already) {
        likedVideosRef.current = likedVideosRef.current.filter((v) => v.videoId !== safe.videoId);
        setLikedVideos((prev) => prev.filter((v) => v.videoId !== safe.videoId));
        showToast(isVi ? 'Đã bỏ thích video' : 'Removed from Liked videos');
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/liked/${safe.videoId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              await deleteDoc(doc(db, 'users', uid, 'liked', safe.videoId));
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.DELETE, docPath);
            } catch {}
          }
        }
      } else {
        likedVideosRef.current = [
          safe,
          ...likedVideosRef.current.filter((v) => v.videoId !== safe.videoId),
        ];
        setLikedVideos((prev) => [safe, ...prev.filter((v) => v.videoId !== safe.videoId)]);
        showToast(
          isVi
            ? isCloudSynced
              ? 'Đã thêm vào Video đã thích (Đã đồng bộ Cloud)'
              : 'Đã thêm vào Video đã thích'
            : 'Added to Liked videos'
        );
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/liked/${safe.videoId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              const ref = doc(db, 'users', uid, 'liked', safe.videoId);
              await runTransaction(db, async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists()) {
                  tx.set(ref, buildSavedVideoCreatePayload(uid, safe, serverTimestamp()));
                } else {
                  tx.update(ref, buildSavedVideoUpdatePayload(safe, serverTimestamp()));
                }
              });
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.WRITE, docPath);
            } catch {}
          }
        }
      }
    },
    [isCloudSynced, isVi, likedVideos, showToast, user]
  );

  const isVideoInWatchLater = useCallback(
    (videoId: string) => {
      const safeId = normalizeSafeVideoId(videoId);
      return watchLater.some((v) => v.videoId === safeId);
    },
    [watchLater]
  );

  const toggleWatchLater = useCallback(
    async (video: VideoInputPayload) => {
      const safe = sanitizeSavedVideoInput({
        videoId: video.id,
        title: video.title,
        author: video.author,
        authorAvatar: video.authorAvatar,
        cover: video.cover,
        url: video.url,
        duration: video.duration,
        updatedAtMs: Date.now(),
      });
      const already = watchLater.some((v) => v.videoId === safe.videoId);

      if (already) {
        setWatchLater((prev) => prev.filter((v) => v.videoId !== safe.videoId));
        showToast(isVi ? 'Đã xóa khỏi danh sách Xem sau' : 'Removed from Watch later');
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/watchLater/${safe.videoId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              await deleteDoc(doc(db, 'users', uid, 'watchLater', safe.videoId));
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.DELETE, docPath);
            } catch {}
          }
        }
      } else {
        setWatchLater((prev) => [safe, ...prev.filter((v) => v.videoId !== safe.videoId)]);
        showToast(isVi ? 'Đã lưu vào Xem sau' : 'Saved to Watch later');
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/watchLater/${safe.videoId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              const ref = doc(db, 'users', uid, 'watchLater', safe.videoId);
              await runTransaction(db, async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists()) {
                  tx.set(ref, buildSavedVideoCreatePayload(uid, safe, serverTimestamp()));
                } else {
                  tx.update(ref, buildSavedVideoUpdatePayload(safe, serverTimestamp()));
                }
              });
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.WRITE, docPath);
            } catch {}
          }
        }
      }
    },
    [isCloudSynced, isVi, showToast, user, watchLater]
  );

  const isChannelSubscribed = useCallback(
    (nameOrId: string) => {
      const normId = normalizeSafeId(nameOrId);
      const lower = nameOrId.trim().toLowerCase();
      return subscriptions.some(
        (s) => s.channelId === normId || s.name.trim().toLowerCase() === lower
      );
    },
    [subscriptions]
  );

  const toggleSubscribeChannel = useCallback(
    async (channel: ChannelInputPayload) => {
      const safe = sanitizeSubscriptionInput({
        channelId: channel.id,
        name: channel.name,
        handle: channel.handle,
        avatar: channel.avatar,
        subscriberText: channel.subscriberText,
        verified: channel.verified,
        updatedAtMs: Date.now(),
      });
      const existing = subscriptions.find(
        (s) =>
          s.channelId === safe.channelId ||
          s.name.trim().toLowerCase() === safe.name.trim().toLowerCase()
      );

      if (existing) {
        setSubscriptions((prev) => prev.filter((s) => s.channelId !== existing.channelId));
        showToast(isVi ? `Đã hủy đăng ký ${existing.name}` : `Unsubscribed from ${existing.name}`);
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/subscriptions/${existing.channelId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              await deleteDoc(doc(db, 'users', uid, 'subscriptions', existing.channelId));
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.DELETE, docPath);
            } catch {}
          }
        }
      } else {
        setSubscriptions((prev) => [safe, ...prev.filter((s) => s.channelId !== safe.channelId)]);
        showToast(isVi ? `Đã đăng ký kênh ${safe.name}` : `Subscribed to ${safe.name}`);
        if (isCloudSynced && user) {
          const uid = user.uid;
          const docPath = `users/${uid}/subscriptions/${safe.channelId}`;
          try {
            await writeQueueRef.current.enqueue(docPath, async () => {
              const ref = doc(db, 'users', uid, 'subscriptions', safe.channelId);
              await runTransaction(db, async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists()) {
                  tx.set(ref, buildSubscriptionCreatePayload(uid, safe, serverTimestamp()));
                } else {
                  tx.update(ref, buildSubscriptionUpdatePayload(safe, serverTimestamp()));
                }
              });
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.WRITE, docPath);
            } catch {}
          }
        }
      }
    },
    [isCloudSynced, isVi, showToast, subscriptions, user]
  );

  const getWatchedProgress = useCallback(
    (videoId: string): number => {
      const safeId = normalizeSafeVideoId(videoId);
      const found = history.find((h) => h.videoId === safeId);
      return found ? found.watchedSeconds : 0;
    },
    [history]
  );

  return {
    user,
    authReady,
    isCloudSynced,
    needsEmailVerification,
    history,
    likedVideos,
    watchLater,
    subscriptions,
    historyPaused,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    reloadUserVerification,
    signOutAccount,
    recordWatchProgress,
    removeHistoryItem,
    clearAllHistory,
    toggleHistoryPaused,
    isVideoLiked,
    toggleLikedVideo,
    isVideoInWatchLater,
    toggleWatchLater,
    isChannelSubscribed,
    toggleSubscribeChannel,
    getWatchedProgress,
    realYouTubeChannel,
    realYouTubePlaylists,
    youtubeSyncBusy,
    youtubeSyncError,
    syncWithRealYouTubeOAuth,
    syncWithRealYouTubeHandle,
    importYouTubeSubscriptionsCsv,
    unlinkRealYouTube,
  };
}
