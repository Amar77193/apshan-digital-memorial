import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_NAVBAR_SPEED,
  isValidNavbarSpeedInput,
  normalizeNavbarSpeed,
} from './navbarMarquee';

const COLLECTION = 'siteSettings';
const DOC_ID = 'navbar';

export class NavbarSettingSaveError extends Error {
  readonly requiresLogin: boolean;

  constructor(message: string, requiresLogin = false) {
    super(message);
    this.name = 'NavbarSettingSaveError';
    this.requiresLogin = requiresLogin;
  }
}

/**
 * Loads the site-wide navbar link-row rotation speed (px/s) from Firestore.
 * Falls back cleanly to 25 px/s if missing, invalid, or unreachable.
 */
export async function fetchNavbarSpeed(): Promise<number> {
  try {
    const snap = await getDoc(doc(db, COLLECTION, DOC_ID));
    if (!snap.exists()) {
      return DEFAULT_NAVBAR_SPEED;
    }
    const raw = snap.data()?.navbar_speed;
    return normalizeNavbarSpeed(raw, DEFAULT_NAVBAR_SPEED);
  } catch {
    return DEFAULT_NAVBAR_SPEED;
  }
}

/**
 * Saves `navbar_speed` to Firestore (siteSettings/navbar).
 * Requires a verified signed-in administrator and a whole number 0..60.
 * Security rules also enforce these checks server-side on every write.
 */
export async function saveNavbarSpeed(speed: number): Promise<number> {
  if (!isValidNavbarSpeedInput(speed)) {
    throw new NavbarSettingSaveError(
      'Speed must be a whole number between 0 and 60 px/s.',
      false,
    );
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new NavbarSettingSaveError(
      'Your admin session has ended. Please log in again to save.',
      true,
    );
  }

  const path = `${COLLECTION}/${DOC_ID}`;
  try {
    await setDoc(doc(db, COLLECTION, DOC_ID), {
      navbar_speed: speed,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    return speed;
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    if (code === 'unauthenticated') {
      throw new NavbarSettingSaveError(
        'Your admin session has expired. Please log in again to save.',
        true,
      );
    }
    if (code === 'permission-denied') {
      throw new NavbarSettingSaveError(
        'Administrator permission was denied. Please sign in again as an administrator.',
        true,
      );
    }
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // handleFirestoreError logs JSON context before rethrowing; map to friendly UI error
    }
    throw new NavbarSettingSaveError(
      'Could not save the navbar speed right now. Please check your connection and try again.',
      false,
    );
  }
}
