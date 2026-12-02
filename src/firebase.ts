import { initializeApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  runTransaction,
  deleteField,
  onSnapshot,
  Timestamp,
  UpdateData,
} from 'firebase/firestore';
import { TournamentSession } from './types';

const firebaseConfig = {
  apiKey: "AIzaSyDwyBZ3BLpOkKe8jY2vJp8NlLacDlR9mrc",
  authDomain: "pickleball-rr-5d25c.firebaseapp.com",
  projectId: "pickleball-rr-5d25c",
  storageBucket: "pickleball-rr-5d25c.firebasestorage.app",
  messagingSenderId: "918171324044",
  appId: "1:918171324044:web:90622a57f00bfb0161b5a9"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

let pendingAuthPromise: Promise<string> | null = null;

/**
 * Restores any persisted Firebase Anonymous Auth session first so hosts keep
 * their exact UID across reloads, signing in anonymously only if none exists.
 */
export function ensureAuthUid(): Promise<string> {
  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser.uid);
  }
  if (pendingAuthPromise) {
    return pendingAuthPromise;
  }

  pendingAuthPromise = new Promise<string>((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        unsubscribe();
        try {
          if (user) {
            resolve(user.uid);
            return;
          }
          const credential = await signInAnonymously(auth);
          resolve(credential.user.uid);
        } catch (err) {
          reject(err);
        } finally {
          pendingAuthPromise = null;
        }
      },
      (err) => {
        unsubscribe();
        pendingAuthPromise = null;
        reject(err);
      }
    );
  });

  return pendingAuthPromise;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

export function generateRoomCode(length = 6): string {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }
  return result;
}

export async function createSession(
  session: Omit<TournamentSession, 'code' | 'hostUid' | 'createdAt' | 'expiresAt'>
): Promise<TournamentSession> {
  const hostUid = await ensureAuthUid();

  let code = generateRoomCode();
  let exists = await getDoc(doc(db, 'sessions', code));
  while (exists.exists()) {
    code = generateRoomCode();
    exists = await getDoc(doc(db, 'sessions', code));
  }

  const now = Date.now();
  const sevenDaysFromNow = new Date(now + 7 * 24 * 60 * 60 * 1000);

  const fullSession: TournamentSession = {
    ...session,
    code,
    hostUid,
    createdAt: now,
    expiresAt: sevenDaysFromNow,
  };

  await setDoc(
    doc(db, 'sessions', code),
    stripUndefined({
      ...fullSession,
      expiresAt: Timestamp.fromDate(sevenDaysFromNow),
    })
  );

  return fullSession;
}

export interface SyncSessionOptions {
  scoresOnly?: boolean;
  playersOnly?: boolean;
  statusOnly?: boolean;
}

export async function syncSession(
  session: TournamentSession,
  options?: SyncSessionOptions
): Promise<void> {
  await ensureAuthUid();
  const ref = doc(db, 'sessions', session.code);

  if (options?.scoresOnly) {
    await updateDoc(
      ref,
      stripUndefined({
        rounds: session.rounds,
      })
    );
    return;
  }

  if (options?.playersOnly) {
    await updateDoc(
      ref,
      stripUndefined({
        players: session.players,
      })
    );
    return;
  }

  if (options?.statusOnly) {
    await updateDoc(ref, {
      status: session.status ?? 'active',
      endedAt:
        session.endedAt === undefined ? deleteField() : session.endedAt,
    });
    return;
  }

  await updateDoc(
    ref,
    stripUndefined({
      title: session.title,
      status: session.status,
      endedAt: session.endedAt,
      settings: session.settings,
      players: session.players,
      rounds: session.rounds,
    })
  );
}

/**
 * Applies a patch computed against the latest server session inside a Firestore transaction
 * so host undo actions preserve concurrent updates (such as crowd-scored courts).
 */
export async function updateSessionTransaction(
  code: string,
  updater: (
    live: TournamentSession
  ) => {
    patch: UpdateData<TournamentSession>;
    clearFields?: ('endedAt')[];
  } | null
): Promise<void> {
  await ensureAuthUid();
  const ref = doc(db, 'sessions', code.toUpperCase());
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const live = snap.data() as TournamentSession;
    const result = updater(live);
    if (!result) return;
    const payload: UpdateData<TournamentSession> = stripUndefined({
      ...result.patch,
    });
    if (result.clearFields) {
      for (const field of result.clearFields) {
        payload[field] = deleteField();
      }
    }
    tx.update(ref, payload);
  });
}

export function subscribeToSession(
  code: string,
  onData: (session: TournamentSession | null) => void,
  onError: (err: Error) => void
) {
  void ensureAuthUid();
  const ref = doc(db, 'sessions', code.toUpperCase());
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as TournamentSession);
    },
    (error) => onError(error)
  );
}