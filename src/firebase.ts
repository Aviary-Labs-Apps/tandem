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
import { HostTransferInvite, TournamentSession } from './types';
import { hashSecretToken, isSessionHostUid } from './utils/hostTokens';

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

export type SessionClearableField =
  | 'endedAt'
  | 'coHostTokenHash'
  | 'hostTransfer'
  | 'coHostUids';

/**
 * Applies a patch computed against the latest server session inside a Firestore transaction
 * so concurrent updates (such as multi-host edits or crowd-scored courts) are preserved.
 */
export async function updateSessionTransaction(
  code: string,
  updater: (
    live: TournamentSession
  ) => {
    patch: UpdateData<TournamentSession>;
    clearFields?: SessionClearableField[];
  } | null
): Promise<TournamentSession | null> {
  await ensureAuthUid();
  const ref = doc(db, 'sessions', code.toUpperCase());
  let updatedSession: TournamentSession | null = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const live = snap.data() as TournamentSession;
    const result = updater(live);
    if (!result) {
      updatedSession = live;
      return;
    }
    const payload: UpdateData<TournamentSession> = stripUndefined({
      ...result.patch,
    });
    const nextSnapshot: TournamentSession = {
      ...live,
      ...(result.patch as Partial<TournamentSession>),
    };
    if (result.clearFields) {
      for (const field of result.clearFields) {
        payload[field] = deleteField();
        delete nextSnapshot[field];
      }
    }
    tx.update(ref, payload);
    updatedSession = nextSnapshot;
  });

  return updatedSession;
}

export async function setCoHostTokenHash(
  code: string,
  tokenHash: string
): Promise<TournamentSession | null> {
  return updateSessionTransaction(code, () => ({
    patch: { coHostTokenHash: tokenHash } as UpdateData<TournamentSession>,
  }));
}

export async function clearCoHostAccess(
  code: string,
  options?: { clearMembers?: boolean; preserveUid?: string; newTokenHash?: string }
): Promise<TournamentSession | null> {
  const clearMembers = Boolean(options?.clearMembers);
  const preserveUid = options?.preserveUid;
  const newTokenHash = options?.newTokenHash;

  return updateSessionTransaction(code, (live) => {
    const patch: UpdateData<TournamentSession> = {};
    const clearFields: SessionClearableField[] = [];

    if (newTokenHash) {
      patch.coHostTokenHash = newTokenHash;
    } else {
      clearFields.push('coHostTokenHash');
    }

    if (clearMembers) {
      if (preserveUid && live.coHostUids?.includes(preserveUid)) {
        patch.coHostUids = [preserveUid];
      } else {
        clearFields.push('coHostUids');
      }
    }

    return { patch, clearFields };
  });
}

export async function createHostTransfer(
  code: string,
  tokenHash: string
): Promise<TournamentSession | null> {
  const fromUid = await ensureAuthUid();
  const transfer: HostTransferInvite = { tokenHash, fromUid };
  return updateSessionTransaction(code, () => ({
    patch: { hostTransfer: transfer },
  }));
}

export async function clearHostTransfer(
  code: string
): Promise<TournamentSession | null> {
  return updateSessionTransaction(code, () => ({
    patch: {},
    clearFields: ['hostTransfer'],
  }));
}

export type RedeemHostInviteResult =
  | { status: 'claimed_cohost'; session: TournamentSession }
  | { status: 'claimed_transfer'; session: TournamentSession }
  | { status: 'already_host'; session: TournamentSession }
  | { status: 'invalid_or_expired' }
  | { status: 'not_found' };

/**
 * Redeems a `?cohost=` or `?transfer=` URL capability token inside a Firestore transaction,
 * writing an owner-only `/claims/{uid}` proof doc so security rules can verify the SHA-256 hash
 * without storing plaintext tokens on the public session document.
 */
export async function redeemHostInvite(
  code: string,
  kind: 'cohost' | 'transfer',
  rawToken: string
): Promise<RedeemHostInviteResult> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode || !rawToken) {
    return { status: 'invalid_or_expired' };
  }

  const uid = await ensureAuthUid();
  const tokenHash = await hashSecretToken(rawToken);
  const sessionRef = doc(db, 'sessions', cleanCode);
  const claimRef = doc(db, 'sessions', cleanCode, 'claims', uid);

  let outcome: RedeemHostInviteResult = { status: 'invalid_or_expired' };

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(sessionRef);
    if (!snap.exists()) {
      outcome = { status: 'not_found' };
      return;
    }

    const live = snap.data() as TournamentSession;

    if (kind === 'cohost') {
      if (isSessionHostUid(live, uid)) {
        outcome = { status: 'already_host', session: live };
        return;
      }
      if (!live.coHostTokenHash || live.coHostTokenHash !== tokenHash) {
        outcome = { status: 'invalid_or_expired' };
        return;
      }

      const nextCoHosts = Array.from(new Set([...(live.coHostUids ?? []), uid]));
      tx.set(claimRef, {
        token: rawToken,
        kind: 'cohost',
        updatedAt: Date.now(),
      });
      tx.update(sessionRef, { coHostUids: nextCoHosts });

      outcome = {
        status: 'claimed_cohost',
        session: { ...live, coHostUids: nextCoHosts },
      };
      return;
    }

    if (!live.hostTransfer || live.hostTransfer.tokenHash !== tokenHash) {
      outcome = { status: 'invalid_or_expired' };
      return;
    }

    // Do not burn a pending transfer token if the sender accidentally opens their own link
    if (uid === live.hostTransfer.fromUid) {
      outcome = { status: 'already_host', session: live };
      return;
    }

    const fromUid = live.hostTransfer.fromUid;
    const filteredCoHosts = (live.coHostUids ?? []).filter(
      (id) => id !== uid && id !== fromUid
    );

    let nextHostUid = live.hostUid;
    const nextCoHosts = [...filteredCoHosts];

    if (fromUid === live.hostUid) {
      nextHostUid = uid;
    } else if (uid !== live.hostUid) {
      nextCoHosts.push(uid);
    }

    tx.set(claimRef, {
      token: rawToken,
      kind: 'transfer',
      updatedAt: Date.now(),
    });
    tx.update(sessionRef, {
      hostUid: nextHostUid,
      coHostUids: nextCoHosts,
      hostTransfer: deleteField(),
    });

    const nextSession: TournamentSession = {
      ...live,
      hostUid: nextHostUid,
      coHostUids: nextCoHosts,
    };
    delete nextSession.hostTransfer;

    outcome = {
      status: 'claimed_transfer',
      session: nextSession,
    };
  });

  return outcome;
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