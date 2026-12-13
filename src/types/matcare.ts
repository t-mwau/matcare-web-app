export type SlideId = 'auth' | 'home' | 'journey' | 'find-care' | 'health' | 'ai';

export type ThemeMode = 'light' | 'dark';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  dueDate?: string;
  gestationalWeeks?: number;
  bloodType?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  primaryDoctorName?: string;
  themeMode: ThemeMode;
  brightness: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KickSession {
  id: string;
  userId: string;
  kickCount: number;
  durationSeconds: number;
  notes?: string;
  recordedAt: string;
  createdAt?: unknown;
}

export type VitalKind = 'bp' | 'weight' | 'wristband' | 'calories';

export interface VitalLog {
  id: string;
  userId: string;
  kind: VitalKind;
  systolic?: number;
  diastolic?: number;
  pulse?: number;
  weightKg?: number;
  glucoseMgDl?: number;
  spo2Pct?: number;
  ironStatus?: string;
  calciumMg?: number;
  folateMcg?: number;
  caloriesKcal?: number;
  mealLabel?: string;
  notes?: string;
  recordedAt: string;
  createdAt?: unknown;
}

export interface SymptomLog {
  id: string;
  userId: string;
  kind: 'symptom' | 'checkin';
  mood?: string;
  symptoms?: string[];
  severity?: 'Mild' | 'Moderate' | 'Severe';
  triageLevel?: string;
  notes?: string;
  recordedAt: string;
  createdAt?: unknown;
}

export type ChecklistCategory = 'Mother' | 'Baby' | 'Documents' | 'Partner';

export interface ChecklistItem {
  id: string;
  userId: string;
  category: ChecklistCategory;
  title: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppointmentCategory = 'Prenatal Visit' | 'Ultrasound' | 'Lab Test' | 'Class' | 'Reminder';

export interface Appointment {
  id: string;
  userId: string;
  title: string;
  category: AppointmentCategory;
  dateISO: string;
  timeLabel?: string;
  location?: string;
  doctorName?: string;
  notes?: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DoctorContact {
  id: string;
  userId: string;
  name: string;
  specialty: string;
  facility?: string;
  phone: string;
  email?: string;
  emergencyPhone?: string;
  visitCount: number;
  lastVisitDate?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HealthDocument {
  id: string;
  userId: string;
  docType: 'visit_pdf' | 'prenatal_test';
  title: string;
  fileName: string;
  fileSizeBytes: number;
  visitDate?: string;
  clinicName?: string;
  summary?: string;
  status: 'Normal' | 'Follow-up' | 'Pending';
  localPreviewUrl?: string;
  createdAt?: unknown;
}

export interface AiMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  urgency: 'routine' | 'urgent' | 'emergency';
  createdAt?: unknown;
}
