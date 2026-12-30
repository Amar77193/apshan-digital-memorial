import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_NAVBAR_SPEED,
  isValidNavbarSpeedInput,
  normalizeNavbarSpeed,
} from './navbarMarquee';

const COLLECTION = 'siteSettings';
const DOC_ID = 'navbar';

export const NAVBAR_SPEED_UPDATED_EVENT = 'navbar-speed-updated';

export const FIRESTORE_RULES_CONSOLE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/security/rules`;

export const CLOUD_SHELL_URL = `https://shell.cloud.google.com/?project=${firebaseConfig.projectId}`;

export const CLOUD_SHELL_DEPLOY_RULES_CMD = `python3 -c 'import json,subprocess,urllib.request;p="${firebaseConfig.projectId}";d="${firebaseConfig.firestoreDatabaseId}";t=subprocess.check_output(["gcloud","auth","print-access-token"]).decode().strip();h={"Authorization":"Bearer "+t,"Content-Type":"application/json"};c=open("firestore.rules",encoding="utf-8").read();rs=json.loads(urllib.request.urlopen(urllib.request.Request(f"https://firebaserules.googleapis.com/v1/projects/{p}/rulesets",json.dumps({"source":{"files":[{"name":"firestore.rules","content":c}]}}).encode(),h,method="POST")).read())["name"];rel=f"projects/{p}/releases/cloud.firestore/{d}";r=urllib.request.Request(f"https://firebaserules.googleapis.com/v1/{rel}",json.dumps({"release":{"name":rel,"rulesetName":rs},"updateMask":"rulesetName"}).encode(),h,method="PATCH");print("Deployed:",json.loads(urllib.request.urlopen(r).read())["rulesetName"])'`;

export const NAVBAR_SETTINGS_RULE_SNIPPET = `    function isValidNavbarSettings(data) {
      return data.keys().hasAll(['navbar_speed', 'updatedBy', 'updatedAt'])
        && data.keys().hasOnly(['navbar_speed', 'updatedBy', 'updatedAt'])
        && data.navbar_speed is int
        && data.navbar_speed >= 0
        && data.navbar_speed <= 60
        && isValidId(data.updatedBy)
        && data.updatedAt is timestamp;
    }

    match /siteSettings/{settingId} {
      allow get: if isValidId(settingId) && (settingId == 'navbar' || isAdmin());
      allow list: if isAdmin();
      allow create: if isValidId(settingId)
        && settingId == 'navbar'
        && isAdmin()
        && isValidNavbarSettings(incoming())
        && incoming().updatedBy == request.auth.uid
        && incoming().updatedAt == request.time;
      allow update: if isValidId(settingId)
        && settingId == 'navbar'
        && isAdmin()
        && isValidNavbarSettings(incoming())
        && incoming().updatedBy == request.auth.uid
        && incoming().updatedAt == request.time
        && incoming().diff(existing()).affectedKeys().hasOnly([
          'navbar_speed', 'updatedBy', 'updatedAt'
        ]);
      allow delete: if false;
    }`;

export class NavbarSettingSaveError extends Error {
  readonly requiresLogin: boolean;
  readonly needsRulesPublish: boolean;

  constructor(message: string, requiresLogin = false, needsRulesPublish = false) {
    super(message);
    this.name = 'NavbarSettingSaveError';
    this.requiresLogin = requiresLogin;
    this.needsRulesPublish = needsRulesPublish;
  }
}

export function broadcastNavbarSpeed(speed: number): void {
  if (typeof window === 'undefined' || !isValidNavbarSpeedInput(speed)) return;
  window.dispatchEvent(new CustomEvent<number>(NAVBAR_SPEED_UPDATED_EVENT, { detail: speed }));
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
      false,
    );
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new NavbarSettingSaveError(
      'Your admin session has ended. Please log in again to save.',
      true,
      false,
    );
  }

  if (!currentUser.emailVerified) {
    throw new NavbarSettingSaveError(
      'Your administrator email must be verified before saving site settings.',
      true,
      false,
    );
  }

  const path = `${COLLECTION}/${DOC_ID}`;
  try {
    await setDoc(doc(db, COLLECTION, DOC_ID), {
      navbar_speed: speed,
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    broadcastNavbarSpeed(speed);
    return speed;
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    if (code === 'unauthenticated') {
      throw new NavbarSettingSaveError(
        'Your admin session has expired. Please log in again to save.',
        true,
        false,
      );
    }
    if (code === 'permission-denied') {
      const signedInLabel = currentUser.email ? ` (${currentUser.email})` : '';
      throw new NavbarSettingSaveError(
        `Save blocked for siteSettings/navbar${signedInLabel}. Deploy firestore.rules via Cloud Shell as ${BOOTSTRAPPED_ADMIN_EMAIL}.`,
        false,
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
      false,
    );
  }
}
