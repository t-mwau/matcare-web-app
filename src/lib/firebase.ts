import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { clampInt, clampNumber, clampString, BLUEPRINT_LIMITS, sanitizeDocId } from './validation';
import type {
  AiMessage,
  Appointment,
  ChecklistItem,
  DoctorContact,
  HealthDocument,
  KickSession,
  SymptomLog,
  UserProfile,
  VitalLog,
} from '../types/matcare';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
};

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(profile: UserProfile, isCreate: boolean): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const basePayload: Record<string, unknown> = {
      uid: profile.uid,
      displayName: clampString(profile.displayName, BLUEPRINT_LIMITS.displayNameMaxLength) || 'Expectant Mother',
      email: clampString(profile.email, BLUEPRINT_LIMITS.emailMaxLength),
      themeMode: profile.themeMode === 'dark' ? 'dark' : 'light',
      brightness: clampInt(profile.brightness ?? 100, 50, 100),
      updatedAt: serverTimestamp(),
    };
    if (profile.dueDate) basePayload.dueDate = clampString(profile.dueDate, BLUEPRINT_LIMITS.dueDateMaxLength);
    if (typeof profile.gestationalWeeks === 'number') {
      basePayload.gestationalWeeks = clampInt(profile.gestationalWeeks, 1, 45);
    }
    if (profile.bloodType) basePayload.bloodType = clampString(profile.bloodType, BLUEPRINT_LIMITS.bloodTypeMaxLength);
    if (profile.emergencyContactName) {
      basePayload.emergencyContactName = clampString(
        profile.emergencyContactName,
        BLUEPRINT_LIMITS.displayNameMaxLength
      );
    }
    if (profile.emergencyContactPhone) {
      basePayload.emergencyContactPhone = clampString(profile.emergencyContactPhone, BLUEPRINT_LIMITS.phoneMaxLength);
    }
    if (profile.primaryDoctorName) {
      basePayload.primaryDoctorName = clampString(profile.primaryDoctorName, BLUEPRINT_LIMITS.displayNameMaxLength);
    }

    if (isCreate) {
      basePayload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'users', profile.uid), basePayload);
    } else {
      await updateDoc(doc(db, 'users', profile.uid), basePayload);
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchUserSubcollection<T>(uid: string, subcollectionName: string, maxItems = 50): Promise<T[]> {
  const path = `users/${uid}/${subcollectionName}`;
  try {
    const q = query(
      collection(db, 'users', uid, subcollectionName),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAiMessages(
  uid: string,
  onData: (messages: AiMessage[]) => void
): Unsubscribe {
  const path = `users/${uid}/aiMessages`;
  const q = query(
    collection(db, 'users', uid, 'aiMessages'),
    where('userId', '==', uid),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as AiMessage);
      onData(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveKickSession(uid: string, item: Omit<KickSession, 'id' | 'userId'>): Promise<KickSession> {
  const id = sanitizeDocId('kick');
  const path = `users/${uid}/kickSessions/${id}`;
  const payload = {
    userId: uid,
    kickCount: clampInt(item.kickCount, 1, 200),
    durationSeconds: clampInt(item.durationSeconds, 0, 86400),
    ...(item.notes ? { notes: clampString(item.notes, BLUEPRINT_LIMITS.notesMaxLength) } : {}),
    recordedAt: clampString(item.recordedAt, BLUEPRINT_LIMITS.recordedAtMaxLength),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'kickSessions', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString() } as KickSession;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveVitalLog(uid: string, item: Omit<VitalLog, 'id' | 'userId'>): Promise<VitalLog> {
  const id = sanitizeDocId('vital');
  const path = `users/${uid}/vitalLogs/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    kind: item.kind,
    recordedAt: clampString(item.recordedAt, BLUEPRINT_LIMITS.recordedAtMaxLength),
    createdAt: serverTimestamp(),
  };
  if (typeof item.systolic === 'number') payload.systolic = clampInt(item.systolic, 40, 260);
  if (typeof item.diastolic === 'number') payload.diastolic = clampInt(item.diastolic, 30, 180);
  if (typeof item.pulse === 'number') payload.pulse = clampInt(item.pulse, 30, 240);
  if (typeof item.weightKg === 'number') payload.weightKg = clampNumber(item.weightKg, 25, 300);
  if (typeof item.glucoseMgDl === 'number') payload.glucoseMgDl = clampNumber(item.glucoseMgDl, 20, 600);
  if (typeof item.spo2Pct === 'number') payload.spo2Pct = clampNumber(item.spo2Pct, 50, 100);
  if (item.ironStatus) payload.ironStatus = clampString(item.ironStatus, BLUEPRINT_LIMITS.ironStatusMaxLength);
  if (typeof item.calciumMg === 'number') payload.calciumMg = clampNumber(item.calciumMg, 0, 5000);
  if (typeof item.folateMcg === 'number') payload.folateMcg = clampNumber(item.folateMcg, 0, 5000);
  if (typeof item.caloriesKcal === 'number') payload.caloriesKcal = clampInt(item.caloriesKcal, 0, 10000);
  if (item.mealLabel) payload.mealLabel = clampString(item.mealLabel, BLUEPRINT_LIMITS.mealLabelMaxLength);
  if (item.notes) payload.notes = clampString(item.notes, BLUEPRINT_LIMITS.notesMaxLength);

  try {
    await setDoc(doc(db, 'users', uid, 'vitalLogs', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString() } as VitalLog;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveSymptomLog(uid: string, item: Omit<SymptomLog, 'id' | 'userId'>): Promise<SymptomLog> {
  const id = sanitizeDocId('sym');
  const path = `users/${uid}/symptomLogs/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    kind: item.kind,
    recordedAt: clampString(item.recordedAt, BLUEPRINT_LIMITS.recordedAtMaxLength),
    createdAt: serverTimestamp(),
  };
  if (item.mood) payload.mood = clampString(item.mood, BLUEPRINT_LIMITS.moodMaxLength);
  if (Array.isArray(item.symptoms)) {
    payload.symptoms = item.symptoms
      .slice(0, BLUEPRINT_LIMITS.maxSymptomsArray)
      .map((s) => clampString(s, 80))
      .filter(Boolean);
  }
  if (item.severity) payload.severity = item.severity;
  if (item.triageLevel) payload.triageLevel = clampString(item.triageLevel, BLUEPRINT_LIMITS.triageLevelMaxLength);
  if (item.notes) payload.notes = clampString(item.notes, BLUEPRINT_LIMITS.symptomNotesMaxLength);

  try {
    await setDoc(doc(db, 'users', uid, 'symptomLogs', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString() } as SymptomLog;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveChecklistItem(
  uid: string,
  item: Omit<ChecklistItem, 'id' | 'userId'>
): Promise<ChecklistItem> {
  const id = sanitizeDocId('chk');
  const path = `users/${uid}/checklistItems/${id}`;
  const payload = {
    userId: uid,
    category: item.category,
    title: clampString(item.title, BLUEPRINT_LIMITS.titleMaxLength),
    completed: Boolean(item.completed),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'checklistItems', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as ChecklistItem;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleChecklistItemRemote(uid: string, itemId: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/checklistItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'checklistItems', itemId), {
      completed: Boolean(completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAppointment(uid: string, item: Omit<Appointment, 'id' | 'userId'>): Promise<Appointment> {
  const id = sanitizeDocId('apt');
  const path = `users/${uid}/appointments/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    title: clampString(item.title, BLUEPRINT_LIMITS.titleMaxLength),
    category: item.category,
    dateISO: clampString(item.dateISO, BLUEPRINT_LIMITS.dueDateMaxLength),
    completed: Boolean(item.completed),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (item.timeLabel) payload.timeLabel = clampString(item.timeLabel, 32);
  if (item.location) payload.location = clampString(item.location, BLUEPRINT_LIMITS.locationMaxLength);
  if (item.doctorName) payload.doctorName = clampString(item.doctorName, BLUEPRINT_LIMITS.displayNameMaxLength);
  if (item.notes) payload.notes = clampString(item.notes, BLUEPRINT_LIMITS.notesMaxLength);

  try {
    await setDoc(doc(db, 'users', uid, 'appointments', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Appointment;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleAppointmentRemote(uid: string, id: string, completed: boolean): Promise<void> {
  const path = `users/${uid}/appointments/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'appointments', id), {
      completed: Boolean(completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppointmentRemote(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/appointments/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'appointments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDoctorContact(
  uid: string,
  item: Omit<DoctorContact, 'id' | 'userId'>
): Promise<DoctorContact> {
  const id = sanitizeDocId('doc');
  const path = `users/${uid}/doctors/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    name: clampString(item.name, BLUEPRINT_LIMITS.displayNameMaxLength),
    specialty: clampString(item.specialty, BLUEPRINT_LIMITS.specialtyMaxLength),
    phone: clampString(item.phone, BLUEPRINT_LIMITS.phoneMaxLength),
    visitCount: clampInt(item.visitCount ?? 0, 0, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (item.facility) payload.facility = clampString(item.facility, BLUEPRINT_LIMITS.facilityMaxLength);
  if (item.email) payload.email = clampString(item.email, BLUEPRINT_LIMITS.emailMaxLength);
  if (item.emergencyPhone) payload.emergencyPhone = clampString(item.emergencyPhone, BLUEPRINT_LIMITS.phoneMaxLength);
  if (item.lastVisitDate) payload.lastVisitDate = clampString(item.lastVisitDate, 32);
  if (item.notes) payload.notes = clampString(item.notes, BLUEPRINT_LIMITS.notesMaxLength);

  try {
    await setDoc(doc(db, 'users', uid, 'doctors', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as DoctorContact;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementDoctorVisitRemote(
  uid: string,
  doctorId: string,
  visitCount: number,
  lastVisitDate: string
): Promise<void> {
  const path = `users/${uid}/doctors/${doctorId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'doctors', doctorId), {
      visitCount: clampInt(visitCount, 0, 500),
      lastVisitDate: clampString(lastVisitDate, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveHealthDocument(
  uid: string,
  item: Omit<HealthDocument, 'id' | 'userId' | 'localPreviewUrl'>
): Promise<HealthDocument> {
  const id = sanitizeDocId('file');
  const path = `users/${uid}/documents/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    docType: item.docType,
    title: clampString(item.title, BLUEPRINT_LIMITS.titleMaxLength),
    fileName: clampString(item.fileName, BLUEPRINT_LIMITS.fileNameMaxLength),
    fileSizeBytes: clampInt(item.fileSizeBytes, 0, 52428800),
    status: item.status,
    createdAt: serverTimestamp(),
  };
  if (item.visitDate) payload.visitDate = clampString(item.visitDate, 32);
  if (item.clinicName) payload.clinicName = clampString(item.clinicName, BLUEPRINT_LIMITS.facilityMaxLength);
  if (item.summary) payload.summary = clampString(item.summary, BLUEPRINT_LIMITS.summaryMaxLength);

  try {
    await setDoc(doc(db, 'users', uid, 'documents', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString() } as HealthDocument;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveAiMessage(
  uid: string,
  item: Omit<AiMessage, 'id' | 'userId'>
): Promise<AiMessage> {
  const id = sanitizeDocId('msg');
  const path = `users/${uid}/aiMessages/${id}`;
  const payload = {
    userId: uid,
    role: item.role,
    content: clampString(item.content, BLUEPRINT_LIMITS.aiMessageMaxLength),
    urgency: item.urgency,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'aiMessages', id), payload);
    return { id, ...payload, createdAt: new Date().toISOString() } as AiMessage;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearAiMessagesRemote(uid: string, messageIds: string[]): Promise<void> {
  for (const id of messageIds) {
    const path = `users/${uid}/aiMessages/${id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'aiMessages', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
