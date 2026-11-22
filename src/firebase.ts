import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  Timestamp,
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

export function generateHostToken(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

export function getSavedHostToken(code: string): string | null {
  return localStorage.getItem(`rr_host_${code.toUpperCase()}`);
}

export function saveHostToken(code: string, token: string): void {
  localStorage.setItem(`rr_host_${code.toUpperCase()}`, token);
}

export async function createSession(
  session: Omit<TournamentSession, 'code' | 'hostToken' | 'createdAt' | 'expiresAt'>
): Promise<TournamentSession> {
  let code = generateRoomCode();
  // Ensure uniqueness
  let exists = await getDoc(doc(db, 'sessions', code));
  while (exists.exists()) {
    code = generateRoomCode();
    exists = await getDoc(doc(db, 'sessions', code));
  }

  const hostToken = generateHostToken();
  const now = Date.now();
  const sevenDaysFromNow = new Date(now + 7 * 24 * 60 * 60 * 1000);

  const fullSession: TournamentSession = {
    ...session,
    code,
    hostToken,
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

  saveHostToken(code, hostToken);
  return fullSession;
}

export async function syncSession(session: TournamentSession): Promise<void> {
  const ref = doc(db, 'sessions', session.code);
  await updateDoc(
    ref,
    stripUndefined({
      title: session.title,
      settings: session.settings,
      players: session.players,
      rounds: session.rounds,
    })
  );
}

export function subscribeToSession(
  code: string,
  onData: (session: TournamentSession | null) => void,
  onError: (err: Error) => void
) {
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