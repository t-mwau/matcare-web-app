import { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { SlidersHorizontal, PhoneCall, Lock } from 'lucide-react';
import {
  auth,
  getUserProfile,
  upsertUserProfile,
  fetchUserSubcollection,
  subscribeAiMessages,
  saveKickSession,
  saveVitalLog,
  saveSymptomLog,
  saveChecklistItem,
  toggleChecklistItemRemote,
  saveAppointment,
  toggleAppointmentRemote,
  deleteAppointmentRemote,
  saveDoctorContact,
  incrementDoctorVisitRemote,
  saveHealthDocument,
  saveAiMessage,
  clearAiMessagesRemote,
} from './lib/firebase';
import { sanitizeDocId } from './lib/validation';
import { exportMatcareHealthPdf } from './lib/pdfExport';
import { AuthSlide } from './components/AuthSlide';
import { HomeSlide } from './components/HomeSlide';
import { JourneySlide } from './components/JourneySlide';
import { FindCareSlide } from './components/FindCareSlide';
import { HealthSlide } from './components/HealthSlide';
import { MatcareAiSlide } from './components/MatcareAiSlide';
import { SettingsModal } from './components/SettingsModal';
import type {
  AiMessage,
  Appointment,
  ChecklistItem,
  DoctorContact,
  HealthDocument,
  KickSession,
  SlideId,
  SymptomLog,
  ThemeMode,
  UserProfile,
  VitalLog,
} from './types/matcare';

const DEFAULT_PROFILE: UserProfile = {
  uid: '',
  displayName: 'Expectant Mother',
  email: '',
  gestationalWeeks: 24,
  bloodType: 'O+',
  themeMode: 'light',
  brightness: 100,
};

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: 'chk_default_1', userId: '', category: 'Documents', title: 'Maternal antenatal clinic card & ID', completed: false },
  { id: 'chk_default_2', userId: '', category: 'Mother', title: 'Comfortable front-opening maternity gowns', completed: false },
  { id: 'chk_default_3', userId: '', category: 'Baby', title: 'Warm newborn receiving blankets & onesies', completed: false },
  { id: 'chk_default_4', userId: '', category: 'Partner', title: 'Phone charger, snacks & hospital route plan', completed: false },
];

export default function App() {
  const [activeSlide, setActiveSlide] = useState<SlideId>('auth');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [hasRemoteProfile, setHasRemoteProfile] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [kickSessions, setKickSessions] = useState<KickSession[]>([]);
  const [vitalLogs, setVitalLogs] = useState<VitalLog[]>([]);
  const [symptomLogs, setSymptomLogs] = useState<SymptomLog[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>(DEFAULT_CHECKLIST);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<DoctorContact[]>([]);
  const [documents, setDocuments] = useState<HealthDocument[]>([]);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (profile.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile.themeMode]);

  const loadAccountData = useCallback(async (currentUser: User) => {
    if (!currentUser.emailVerified) {
      setProfile((prev) => ({
        ...prev,
        uid: currentUser.uid,
        displayName: currentUser.displayName || prev.displayName,
        email: currentUser.email || prev.email,
      }));
      return;
    }

    const existingProfile = await getUserProfile(currentUser.uid);
    if (existingProfile) {
      setProfile(existingProfile);
      setHasRemoteProfile(true);
    } else {
      const initialProfile: UserProfile = {
        ...DEFAULT_PROFILE,
        uid: currentUser.uid,
        displayName: currentUser.displayName || 'Expectant Mother',
        email: currentUser.email || '',
      };
      await upsertUserProfile(initialProfile, true);
      setProfile(initialProfile);
      setHasRemoteProfile(true);
    }

    const [kicks, vitals, symptoms, checks, apts, docsList, filesList] = await Promise.all([
      fetchUserSubcollection<KickSession>(currentUser.uid, 'kickSessions', 30),
      fetchUserSubcollection<VitalLog>(currentUser.uid, 'vitalLogs', 40),
      fetchUserSubcollection<SymptomLog>(currentUser.uid, 'symptomLogs', 40),
      fetchUserSubcollection<ChecklistItem>(currentUser.uid, 'checklistItems', 60),
      fetchUserSubcollection<Appointment>(currentUser.uid, 'appointments', 50),
      fetchUserSubcollection<DoctorContact>(currentUser.uid, 'doctors', 30),
      fetchUserSubcollection<HealthDocument>(currentUser.uid, 'documents', 40),
    ]);

    setKickSessions(kicks);
    setVitalLogs(vitals);
    setSymptomLogs(symptoms);
    setChecklistItems(checks.length > 0 ? checks : DEFAULT_CHECKLIST);
    setAppointments(apts);
    setDoctors(docsList);
    setDocuments(filesList);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadAccountData(firebaseUser);
      } else {
        setHasRemoteProfile(false);
        setProfile(DEFAULT_PROFILE);
        setKickSessions([]);
        setVitalLogs([]);
        setSymptomLogs([]);
        setChecklistItems(DEFAULT_CHECKLIST);
        setAppointments([]);
        setDoctors([]);
        setDocuments([]);
        setAiMessages([]);
      }
    });
    return unsub;
  }, [loadAccountData]);

  // Subscribe to single saved MatCare AI conversation per account
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    const unsub = subscribeAiMessages(user.uid, (msgs) => {
      setAiMessages(msgs);
    });
    return unsub;
  }, [authReady, user]);

  const canSyncCloud = Boolean(user && user.emailVerified);

  const handleRefreshUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setUser(refreshed);
    if (refreshed) {
      await loadAccountData(refreshed);
    }
  };

  const handleSaveProfile = async (updated: UserProfile) => {
    if (!user) return;
    const nextProfile: UserProfile = {
      ...updated,
      uid: user.uid,
    };
    setProfile(nextProfile);
    if (canSyncCloud) {
      await upsertUserProfile(nextProfile, !hasRemoteProfile);
      setHasRemoteProfile(true);
    }
  };

  const handleChangeTheme = (mode: ThemeMode) => {
    const next = { ...profile, themeMode: mode };
    setProfile(next);
    if (canSyncCloud && user && hasRemoteProfile) {
      void upsertUserProfile(next, false);
    }
  };

  const handleChangeBrightness = (brightness: number) => {
    const next = { ...profile, brightness };
    setProfile(next);
    if (canSyncCloud && user && hasRemoteProfile) {
      void upsertUserProfile(next, false);
    }
  };

  const handleSaveKickSession = async (item: Omit<KickSession, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveKickSession(user.uid, item);
      setKickSessions((prev) => [saved, ...prev]);
    } else {
      setKickSessions((prev) => [{ id: sanitizeDocId('kick'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleSaveVitalLog = async (item: Omit<VitalLog, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveVitalLog(user.uid, item);
      setVitalLogs((prev) => [saved, ...prev]);
    } else {
      setVitalLogs((prev) => [{ id: sanitizeDocId('vital'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleSaveSymptomLog = async (item: Omit<SymptomLog, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveSymptomLog(user.uid, item);
      setSymptomLogs((prev) => [saved, ...prev]);
    } else {
      setSymptomLogs((prev) => [{ id: sanitizeDocId('sym'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleAddChecklistItem = async (item: Omit<ChecklistItem, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveChecklistItem(user.uid, item);
      setChecklistItems((prev) => [saved, ...prev]);
    } else {
      setChecklistItems((prev) => [{ id: sanitizeDocId('chk'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleToggleChecklistItem = async (id: string, completed: boolean) => {
    if (!user) return;
    setChecklistItems((prev) => prev.map((c) => (c.id === id ? { ...c, completed } : c)));
    if (canSyncCloud && !id.startsWith('chk_default_')) {
      await toggleChecklistItemRemote(user.uid, id, completed);
    } else if (canSyncCloud && id.startsWith('chk_default_')) {
      const target = checklistItems.find((c) => c.id === id);
      if (target) {
        const saved = await saveChecklistItem(user.uid, {
          category: target.category,
          title: target.title,
          completed,
        });
        setChecklistItems((prev) => prev.map((c) => (c.id === id ? saved : c)));
      }
    }
  };

  const handleSaveAppointment = async (item: Omit<Appointment, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveAppointment(user.uid, item);
      setAppointments((prev) => [saved, ...prev]);
    } else {
      setAppointments((prev) => [{ id: sanitizeDocId('apt'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleToggleAppointment = async (id: string, completed: boolean) => {
    if (!user) return;
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, completed } : a)));
    if (canSyncCloud) {
      await toggleAppointmentRemote(user.uid, id, completed);
    }
  };

  const handleDeleteAppointment = async (id: string) => {
    if (!user) return;
    setAppointments((prev) => prev.filter((a) => a.id !== id));
    if (canSyncCloud) {
      await deleteAppointmentRemote(user.uid, id);
    }
  };

  const handleSaveDoctor = async (item: Omit<DoctorContact, 'id' | 'userId'>) => {
    if (!user) return;
    if (canSyncCloud) {
      const saved = await saveDoctorContact(user.uid, item);
      setDoctors((prev) => [saved, ...prev]);
    } else {
      setDoctors((prev) => [{ id: sanitizeDocId('doc'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleIncrementDoctorVisit = async (doctorId: string, nextCount: number, dateISO: string) => {
    if (!user) return;
    setDoctors((prev) =>
      prev.map((d) => (d.id === doctorId ? { ...d, visitCount: nextCount, lastVisitDate: dateISO } : d))
    );
    if (canSyncCloud) {
      await incrementDoctorVisitRemote(user.uid, doctorId, nextCount, dateISO);
    }
  };

  const handleSaveDocument = async (item: Omit<HealthDocument, 'id' | 'userId'>) => {
    if (!user) return;
    const { localPreviewUrl, ...remoteFields } = item;
    if (canSyncCloud) {
      const saved = await saveHealthDocument(user.uid, remoteFields);
      setDocuments((prev) => [{ ...saved, localPreviewUrl }, ...prev]);
    } else {
      setDocuments((prev) => [{ id: sanitizeDocId('file'), userId: user.uid, ...item }, ...prev]);
    }
  };

  const handleSendAiMessage = async (
    userText: string,
    assistantText: string,
    urgency: 'routine' | 'urgent' | 'emergency'
  ) => {
    if (!user) return;
    if (canSyncCloud) {
      await saveAiMessage(user.uid, { role: 'user', content: userText, urgency: 'routine' });
      await saveAiMessage(user.uid, { role: 'assistant', content: assistantText, urgency });
    } else {
      setAiMessages((prev) => [
        ...prev,
        { id: sanitizeDocId('msg'), userId: user.uid, role: 'user', content: userText, urgency: 'routine' },
        { id: sanitizeDocId('msg'), userId: user.uid, role: 'assistant', content: assistantText, urgency },
      ]);
    }
  };

  const handleClearAiConversation = async () => {
    const ids = aiMessages.map((m) => m.id);
    setAiMessages([]);
    if (canSyncCloud && user && ids.length > 0) {
      await clearAiMessagesRemote(user.uid, ids);
    }
  };

  const handleExportPdf = useCallback(() => {
    exportMatcareHealthPdf({
      profile,
      kickSessions,
      vitalLogs,
      symptomLogs,
      checklistItems,
      appointments,
      doctors,
      documents,
    });
  }, [
    profile,
    kickSessions,
    vitalLogs,
    symptomLogs,
    checklistItems,
    appointments,
    doctors,
    documents,
  ]);

  const navLinks: Array<{ id: SlideId; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'journey', label: 'Journey' },
    { id: 'find-care', label: 'Find Care' },
    { id: 'health', label: 'Health' },
    { id: 'ai', label: 'MatCare AI' },
  ];

  return (
    <div
      className="min-h-screen bg-[#FFF9FB] dark:bg-[#120B0F] text-[#23141B] dark:text-[#FAF2F5] transition-colors duration-200"
      style={{ filter: `brightness(${profile.brightness}%)` }}
    >
      {/* Top Bar Contract: Zone 1 Wordmark — Zone 2 5 Nav Links — Zone 3 1 Primary Action */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#180F14]/95 backdrop-blur-xs border-b border-rose-200/80 dark:border-rose-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveSlide('home')}
            className="font-display text-2xl font-bold tracking-tight text-[#D6286E] dark:text-[#F472B6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Matcare
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setActiveSlide(link.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  activeSlide === link.id
                    ? 'text-[#D6286E] dark:text-[#F472B6] border-[#D6286E] dark:border-[#F472B6]'
                    : 'text-[#5C4450] dark:text-[#D9C6CE] border-transparent hover:text-[#23141B] dark:hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setActiveSlide('auth')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSlide === 'auth'
                ? 'bg-[#9D174D] text-white'
                : 'bg-[#D6286E] text-white hover:bg-[#B91C5C]'
            }`}
          >
            {user ? 'Account' : 'Login / Register'}
          </button>
        </div>
      </header>

      {/* Workspace Utility Toolbar (below header) */}
      <div className="border-b border-rose-100 dark:border-rose-900/40 bg-[#FFF5F8] dark:bg-[#160D12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto md:hidden">
            {[{ id: 'auth' as SlideId, label: 'Login/Register' }, ...navLinks].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSlide(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSlide === item.id
                    ? 'bg-[#D6286E] text-white'
                    : 'bg-white dark:bg-[#23151C] text-[#5C4450] dark:text-[#D9C6CE] border border-rose-200/70 dark:border-rose-900/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <p className="hidden md:block text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            One platform, a more supported pregnancy journey · Week {profile.gestationalWeeks ?? 24}
          </p>

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#23151C] border border-rose-200 dark:border-rose-800 text-xs font-medium text-[#23141B] dark:text-[#FAF2F5] hover:border-[#D6286E] cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D6286E]" />
              Settings ({profile.themeMode === 'dark' ? 'Dark' : 'Bright'} · {profile.brightness}%)
            </button>
            <a
              href={`tel:${profile.emergencyContactPhone || '911'}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Emergency
            </a>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10">
        {activeSlide === 'auth' && (
          <AuthSlide
            user={user}
            profile={profile}
            onSaveProfile={handleSaveProfile}
            onNavigateHome={() => setActiveSlide('home')}
            onRefreshUser={handleRefreshUser}
          />
        )}
        {activeSlide === 'find-care' && <FindCareSlide />}
        {activeSlide !== 'auth' && activeSlide !== 'find-care' && !user && (
          <section className="max-w-xl mx-auto bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-[#2A1921] border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[#D6286E]" />
            </div>
            <h1 className="text-2xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Sign In or Create an Account to Track Your Pregnancy
            </h1>
            <p className="text-sm text-[#5C4450] dark:text-[#D9C6CE] leading-relaxed">
              Matcare stores real personal health records per account. Sign in with Google or register with your email address to log blood pressure, weight, fetal kicks, schedules, care team contacts, and MatCare AI guidance.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveSlide('auth')}
                className="px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                onClick={() => setActiveSlide('find-care')}
                className="px-5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-semibold text-[#9D174D] dark:text-[#F9A8D4] hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer"
              >
                Locate Nearby Care
              </button>
            </div>
          </section>
        )}
        {user && activeSlide === 'home' && (
          <HomeSlide
            profile={profile}
            kickSessions={kickSessions}
            vitalLogs={vitalLogs}
            symptomLogs={symptomLogs}
            checklistItems={checklistItems}
            onSaveKickSession={handleSaveKickSession}
            onSaveVitalLog={handleSaveVitalLog}
            onSaveSymptomLog={handleSaveSymptomLog}
            onAddChecklistItem={handleAddChecklistItem}
            onToggleChecklistItem={handleToggleChecklistItem}
            onExportPdf={handleExportPdf}
            onNavigate={setActiveSlide}
          />
        )}
        {user && activeSlide === 'journey' && (
          <JourneySlide
            profile={profile}
            appointments={appointments}
            vitalLogs={vitalLogs}
            checklistItems={checklistItems}
            onSaveAppointment={handleSaveAppointment}
            onToggleAppointment={handleToggleAppointment}
            onDeleteAppointment={handleDeleteAppointment}
            onSaveVitalLog={handleSaveVitalLog}
            onToggleChecklistItem={handleToggleChecklistItem}
            onExportPdf={handleExportPdf}
            onNavigate={setActiveSlide}
          />
        )}
        {user && activeSlide === 'health' && (
          <HealthSlide
            kickSessions={kickSessions}
            doctors={doctors}
            documents={documents}
            symptomLogs={symptomLogs}
            onSaveCheckIn={handleSaveSymptomLog}
            onSaveAppointment={handleSaveAppointment}
            onSaveKickSession={handleSaveKickSession}
            onSaveDoctor={handleSaveDoctor}
            onIncrementDoctorVisit={handleIncrementDoctorVisit}
            onSaveDocument={handleSaveDocument}
            onExportPdf={handleExportPdf}
            onNavigate={setActiveSlide}
          />
        )}
        {user && activeSlide === 'ai' && (
          <MatcareAiSlide
            profile={profile}
            messages={aiMessages}
            onSendMessage={handleSendAiMessage}
            onClearConversation={handleClearAiConversation}
            onNavigate={setActiveSlide}
          />
        )}
      </main>

      <footer className="border-t border-rose-200/70 dark:border-rose-900/40 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
          <span>Matcare · One platform, a more supported pregnancy journey</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSlide('find-care')}
              className="hover:text-[#D6286E] cursor-pointer"
            >
              Find Care
            </button>
            <button
              type="button"
              onClick={() => setActiveSlide('ai')}
              className="hover:text-[#D6286E] cursor-pointer"
            >
              MatCare AI
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-[#D6286E] cursor-pointer"
            >
              Display Settings
            </button>
          </div>
        </div>
      </footer>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        themeMode={profile.themeMode}
        brightness={profile.brightness}
        onChangeTheme={handleChangeTheme}
        onChangeBrightness={handleChangeBrightness}
        emergencyPhone={profile.emergencyContactPhone}
      />
    </div>
  );
}
