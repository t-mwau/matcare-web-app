import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ScanLine,
  Watch,
  Flame,
  CheckSquare,
  HeartPulse,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  FileDown,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentCategory,
  ChecklistItem,
  SlideId,
  UserProfile,
  VitalLog,
} from '../types/matcare';

interface JourneySlideProps {
  profile: UserProfile;
  appointments: Appointment[];
  vitalLogs: VitalLog[];
  checklistItems: ChecklistItem[];
  onSaveAppointment: (item: Omit<Appointment, 'id' | 'userId'>) => Promise<void>;
  onToggleAppointment: (id: string, completed: boolean) => Promise<void>;
  onDeleteAppointment: (id: string) => Promise<void>;
  onSaveVitalLog: (item: Omit<VitalLog, 'id' | 'userId'>) => Promise<void>;
  onToggleChecklistItem: (id: string, completed: boolean) => Promise<void>;
  onExportPdf: () => void;
  onNavigate: (slide: SlideId) => void;
}

type JourneyToolTab = 'calendar' | 'scanner' | 'wristband' | 'calories' | 'checklist' | 'summary';

const SCANNER_SYMPTOMS = [
  { label: 'Mild leg cramps or fatigue', risk: 'routine' as const },
  { label: 'Mild nausea or heartburn', risk: 'routine' as const },
  { label: 'Persistent headache', risk: 'urgent' as const },
  { label: 'Sudden hand or face swelling', risk: 'urgent' as const },
  { label: 'Reduced fetal movement', risk: 'emergency' as const },
  { label: 'Vaginal bleeding or fluid leak', risk: 'emergency' as const },
  { label: 'Blurred vision or severe upper abdominal pain', risk: 'emergency' as const },
  { label: 'Fever above 38°C (100.4°F)', risk: 'urgent' as const },
];

export const JourneySlide: React.FC<JourneySlideProps> = ({
  profile,
  appointments,
  vitalLogs,
  checklistItems,
  onSaveAppointment,
  onToggleAppointment,
  onDeleteAppointment,
  onSaveVitalLog,
  onToggleChecklistItem,
  onExportPdf,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<JourneyToolTab>('calendar');

  // Calendar state
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateISO, setSelectedDateISO] = useState(today.toISOString().slice(0, 10));
  const [aptTitle, setAptTitle] = useState('');
  const [aptCategory, setAptCategory] = useState<AppointmentCategory>('Prenatal Visit');
  const [aptTime, setAptTime] = useState('09:30');
  const [aptLocation, setAptLocation] = useState('');
  const [aptDoctor, setAptDoctor] = useState(profile.primaryDoctorName || '');

  // Symptom scanner state
  const [scanSelected, setScanSelected] = useState<string[]>([]);

  // Wristband detector state (starts empty until user enters or syncs real values)
  const [glucose, setGlucose] = useState('');
  const [spo2, setSpo2] = useState('');
  const [ironStatus, setIronStatus] = useState('');
  const [calcium, setCalcium] = useState('');
  const [folate, setFolate] = useState('');

  // Calorie scanner state
  const [mealInput, setMealInput] = useState('');
  const [mealLoading, setMealLoading] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const [mealResult, setMealResult] = useState<{
    mealLabel: string;
    caloriesKcal: number;
    proteinGrams: number;
    ironMg: number;
    folateMcg: number;
    calciumMg: number;
    safetyStatus: 'Safe' | 'Limit' | 'Avoid';
    guidance: string;
  } | null>(null);

  const [notice, setNotice] = useState<string | null>(null);

  const monthDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: '' });
    for (let d = 1; d <= totalDays; d++) {
      const m = String(viewMonth + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      cells.push({ day: d, iso: `${viewYear}-${m}-${dayStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handleAddAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aptTitle.trim()) return;
    await onSaveAppointment({
      title: aptTitle.trim(),
      category: aptCategory,
      dateISO: selectedDateISO,
      timeLabel: aptTime,
      location: aptLocation.trim() || undefined,
      doctorName: aptDoctor.trim() || undefined,
      completed: false,
    });
    setAptTitle('');
    setAptLocation('');
    setNotice(`Scheduled "${aptTitle.trim()}" for ${selectedDateISO}.`);
  };

  const scannerAssessment = useMemo(() => {
    if (scanSelected.length === 0) return null;
    const matched = SCANNER_SYMPTOMS.filter((s) => scanSelected.includes(s.label));
    if (matched.some((m) => m.risk === 'emergency')) {
      return {
        level: 'Immediate Emergency Evaluation',
        advice:
          'One or more selected symptoms can signal urgent pregnancy complications such as preeclampsia, placental abruption, or fetal distress. Contact your maternity unit or emergency services immediately.',
        tone: 'emergency' as const,
      };
    }
    if (matched.some((m) => m.risk === 'urgent')) {
      return {
        level: 'Same-Day Clinical Review',
        advice:
          'Call your obstetrician or prenatal clinic today to check blood pressure, urine protein, or temperature.',
        tone: 'urgent' as const,
      };
    }
    return {
      level: 'Routine Pregnancy Care',
      advice:
        'These symptoms are commonly part of normal gestational adaptation. Stay hydrated, rest on your left side, and bring them up at your next scheduled visit.',
      tone: 'routine' as const,
    };
  }, [scanSelected]);

  const handleSaveWristband = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!glucose.trim() && !spo2.trim() && !ironStatus.trim() && !calcium.trim() && !folate.trim()) {
      return;
    }
    await onSaveVitalLog({
      kind: 'wristband',
      glucoseMgDl: glucose.trim() ? Number(glucose) : undefined,
      spo2Pct: spo2.trim() ? Number(spo2) : undefined,
      ironStatus: ironStatus.trim() || undefined,
      calciumMg: calcium.trim() ? Number(calcium) : undefined,
      folateMcg: folate.trim() ? Number(folate) : undefined,
      recordedAt: new Date().toLocaleString(),
    });
    setGlucose('');
    setSpo2('');
    setIronStatus('');
    setCalcium('');
    setFolate('');
    setNotice('Wristband blood sugar & nutrient snapshot saved.');
  };

  const handleAnalyzeMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealInput.trim()) return;
    setMealLoading(true);
    setMealError(null);
    try {
      const res = await fetch('/api/journey/analyze-meal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mealDescription: mealInput.trim(),
          gestationalWeeks: profile.gestationalWeeks ?? 24,
        }),
      });
      const rawText = await res.text();
      let data: {
        error?: string;
        mealLabel?: string;
        caloriesKcal?: number;
        proteinGrams?: number;
        ironMg?: number;
        folateMcg?: number;
        calciumMg?: number;
        safetyStatus?: 'Safe' | 'Limit' | 'Avoid';
        guidance?: string;
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error(
            data.error ||
              'Meal scanner rate limit reached. Please wait briefly and try again, or add a billing-enabled Gemini API key in Settings > Secrets.'
          );
        }
        throw new Error(data.error || 'Unable to scan meal.');
      }
      const normalized = {
        mealLabel: data.mealLabel || mealInput.trim(),
        caloriesKcal: Number(data.caloriesKcal) || 0,
        proteinGrams: Number(data.proteinGrams) || 0,
        ironMg: Number(data.ironMg) || 0,
        folateMcg: Number(data.folateMcg) || 0,
        calciumMg: Number(data.calciumMg) || 0,
        safetyStatus: (data.safetyStatus || 'Safe') as 'Safe' | 'Limit' | 'Avoid',
        guidance: data.guidance || 'Balanced prenatal meal guidance.',
      };
      setMealResult(normalized);
      await onSaveVitalLog({
        kind: 'calories',
        caloriesKcal: normalized.caloriesKcal,
        mealLabel: normalized.mealLabel,
        ironStatus: `${normalized.ironMg}mg Iron`,
        calciumMg: normalized.calciumMg,
        folateMcg: normalized.folateMcg,
        notes: `${normalized.safetyStatus}: ${normalized.guidance}`.slice(0, 390),
        recordedAt: new Date().toLocaleString(),
      });
      setNotice('Meal scanned and logged to your daily calorie & nutrient record.');
    } catch (err: unknown) {
      setMealError(err instanceof Error ? err.message : 'Unable to scan meal.');
    } finally {
      setMealLoading(false);
    }
  };

  const wristbandLogs = vitalLogs.filter((v) => v.kind === 'wristband');
  const calorieLogs = vitalLogs.filter((v) => v.kind === 'calories');
  const totalTodayKcal = calorieLogs.reduce((sum, item) => sum + (item.caloriesKcal || 0), 0);

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-rose-200/70 dark:border-rose-900/40 pb-5">
        <div>
          <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6] mb-1.5">
            Week {profile.gestationalWeeks ?? 24} Journey Planner
          </p>
          <h1 className="text-3xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            Schedule, Scanners & Wearable Nutrients
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {notice && <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{notice}</span>}
          <button
            type="button"
            onClick={() => {
              onExportPdf();
              setNotice('Health summary, vital logs, and schedule exported to PDF.');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#1C1217] text-xs font-semibold text-[#9D174D] dark:text-[#F9A8D4] hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export Health PDF
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-rose-50/90 dark:bg-[#23151C] rounded-xl border border-rose-100 dark:border-rose-900/40">
        {[
          { id: 'calendar', label: 'Schedule Calendar', icon: CalendarIcon },
          { id: 'scanner', label: 'Symptom Scanner', icon: ScanLine },
          { id: 'wristband', label: 'Wristband Detector', icon: Watch },
          { id: 'calories', label: 'Calorie Scanner', icon: Flame },
          { id: 'checklist', label: 'Birth Checklist', icon: CheckSquare },
          { id: 'summary', label: 'My Health Summary', icon: HeartPulse },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as JourneyToolTab);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#3A222E] text-[#9D174D] dark:text-white shadow-xs border border-rose-200 dark:border-rose-800'
                  : 'text-[#6B4E5C] dark:text-[#CBB5C0] hover:text-[#23141B] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">{monthLabel}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => {
                    if (viewMonth === 0) {
                      setViewMonth(11);
                      setViewYear((y) => y - 1);
                    } else {
                      setViewMonth((m) => m - 1);
                    }
                  }}
                  className="p-2 rounded-lg border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => {
                    if (viewMonth === 11) {
                      setViewMonth(0);
                      setViewYear((y) => y + 1);
                    } else {
                      setViewMonth((m) => m + 1);
                    }
                  }}
                  className="p-2 rounded-lg border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-[#7D606E] dark:text-[#B59AA7]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthDays.map((cell, idx) => {
                if (!cell.day) return <div key={`empty-${idx}`} className="h-12" />;
                const dayEvents = appointments.filter((a) => a.dateISO === cell.iso);
                const isSelected = selectedDateISO === cell.iso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDateISO(cell.iso)}
                    className={`h-12 rounded-xl border text-xs font-mono-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#D6286E] text-white border-[#D6286E]'
                        : dayEvents.length > 0
                        ? 'bg-rose-50 dark:bg-[#2E1A24] border-rose-200 dark:border-rose-800 text-[#9D174D] dark:text-[#F9A8D4] font-semibold'
                        : 'bg-[#FFF9FB] dark:bg-[#140C10] border-rose-100 dark:border-rose-900/40 text-[#23141B] dark:text-[#FAF2F5] hover:border-[#D6286E]'
                    }`}
                  >
                    <span>{cell.day}</span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] leading-none mt-0.5">
                        {dayEvents.length} {dayEvents.length === 1 ? 'visit' : 'visits'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleAddAppointment}
              className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Set Schedule for {selectedDateISO}
              </h3>

              <input
                type="text"
                required
                maxLength={160}
                value={aptTitle}
                onChange={(e) => setAptTitle(e.target.value)}
                placeholder="e.g., 28-Week Glucose Screening or Ultrasound"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={aptCategory}
                  onChange={(e) => setAptCategory(e.target.value as AppointmentCategory)}
                  className="px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
                >
                  <option value="Prenatal Visit">Prenatal Visit</option>
                  <option value="Ultrasound">Ultrasound</option>
                  <option value="Lab Test">Lab Test</option>
                  <option value="Class">Class</option>
                  <option value="Reminder">Reminder</option>
                </select>
                <input
                  type="time"
                  value={aptTime}
                  onChange={(e) => setAptTime(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={200}
                  value={aptLocation}
                  onChange={(e) => setAptLocation(e.target.value)}
                  placeholder="Clinic / Hospital"
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={aptDoctor}
                  onChange={(e) => setAptDoctor(e.target.value)}
                  placeholder="Doctor name"
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add to Schedule
              </button>
            </form>

            <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-3">
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Upcoming Schedule
              </h3>
              {appointments.length === 0 ? (
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                  No prenatal milestones scheduled yet. Pick a date on the calendar to add one.
                </p>
              ) : (
                <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
                  {appointments.slice(0, 8).map((apt) => (
                    <div key={apt.id} className="py-3 flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={apt.completed}
                          onChange={(e) => onToggleAppointment(apt.id, e.target.checked)}
                          className="mt-1 w-4 h-4 accent-[#D6286E] cursor-pointer"
                        />
                        <div>
                          <p
                            className={`text-sm font-medium ${
                              apt.completed
                                ? 'line-through text-[#8D717E]'
                                : 'text-[#23141B] dark:text-[#FAF2F5]'
                            }`}
                          >
                            {apt.title}
                          </p>
                          <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] font-mono-nums">
                            {apt.dateISO} {apt.timeLabel ? `· ${apt.timeLabel}` : ''} · {apt.category}
                          </p>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => onDeleteAppointment(apt.id)}
                        aria-label="Delete schedule item"
                        className="p-1.5 text-[#7D606E] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Pregnancy Symptom Scanner
              </h2>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                Select any symptoms you are noticing right now for an instant maternal triage check.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SCANNER_SYMPTOMS.map((item) => {
                const active = scanSelected.includes(item.label);
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      setScanSelected((prev) =>
                        prev.includes(item.label)
                          ? prev.filter((x) => x !== item.label)
                          : [...prev, item.label]
                      )
                    }
                    className={`p-3 rounded-xl border text-left text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D6286E] text-white border-[#D6286E]'
                        : 'bg-[#FFF9FB] dark:bg-[#140C10] text-[#23141B] dark:text-[#FAF2F5] border-rose-200 dark:border-rose-900/50 hover:border-[#D6286E]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5">
            <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Scanner Result
            </h3>
            {!scannerAssessment ? (
              <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8">
                Select one or more symptoms on the left to evaluate urgency and recommended next steps.
              </p>
            ) : (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl border ${
                    scannerAssessment.tone === 'emergency'
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                      : scannerAssessment.tone === 'urgent'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm mb-1.5">
                    {scannerAssessment.tone === 'routine' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{scannerAssessment.level}</span>
                  </div>
                  <p className="text-xs leading-relaxed">{scannerAssessment.advice}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('find-care')}
                    className="px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer"
                  >
                    Find Nearest Hospital
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('ai')}
                    className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
                  >
                    Consult MatCare AI
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'wristband' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl overflow-hidden">
            <div className="aspect-[4/3] bg-rose-50 dark:bg-[#24161D]">
              <img
                src="/src/assets/images/matcare_wristband_sensor_1797174536005.jpg"
                alt="Pearl-white and rose-gold maternal wellness wristband tracker"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2">
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Wristband Blood, Sugar & Nutrient Detector
              </h3>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] leading-relaxed">
                Log or sync optical wristband readings for fasting blood sugar, oxygen saturation, hemoglobin/iron readiness, calcium, and folate intake.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSaveWristband}
            className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Sync / Record Wristband Biometrics
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Blood Glucose (mg/dL · Fasting target &lt; 95)
                </label>
                <input
                  type="number"
                  value={glucose}
                  onChange={(e) => setGlucose(e.target.value)}
                  placeholder="e.g. 92"
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Blood Oxygen SpO2 (% · Target 95–100)
                </label>
                <input
                  type="number"
                  value={spo2}
                  onChange={(e) => setSpo2(e.target.value)}
                  placeholder="e.g. 98"
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Hemoglobin / Iron Status
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={ironStatus}
                  onChange={(e) => setIronStatus(e.target.value)}
                  placeholder="e.g. Normal (12.1 g/dL)"
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Daily Calcium (mg · Target 1,000)
                </label>
                <input
                  type="number"
                  value={calcium}
                  onChange={(e) => setCalcium(e.target.value)}
                  placeholder="e.g. 980"
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Daily Folate (mcg · Target 600)
                </label>
                <input
                  type="number"
                  value={folate}
                  onChange={(e) => setFolate(e.target.value)}
                  placeholder="e.g. 620"
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
            >
              Save Wristband Reading
            </button>

            {wristbandLogs.length > 0 && (
              <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40 divide-y divide-rose-100 dark:divide-rose-900/40">
                {wristbandLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="py-2 text-xs flex flex-wrap justify-between gap-2">
                    <span className="font-mono-nums text-[#23141B] dark:text-[#FAF2F5] font-medium">
                      Sugar {log.glucoseMgDl} mg/dL · SpO2 {log.spo2Pct}% · {log.ironStatus}
                    </span>
                    <span className="text-[#6B4E5C] dark:text-[#CBB5C0]">{log.recordedAt}</span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'calories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAnalyzeMeal}
            className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Pregnancy Calorie & Nutrient Scanner
              </h2>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                Describe any meal or snack to estimate calories, protein, iron, folate, calcium, and pregnancy food safety.
              </p>
            </div>

            <textarea
              rows={3}
              maxLength={400}
              value={mealInput}
              onChange={(e) => setMealInput(e.target.value)}
              placeholder="e.g., Grilled tilapia with sukuma wiki, brown ugali, and sliced avocado"
              className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            />

            <button
              type="submit"
              disabled={mealLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] disabled:opacity-60 cursor-pointer"
            >
              {mealLoading ? 'Scanning Meal Nutrients...' : 'Scan & Log Meal'}
            </button>

            {mealError && <p className="text-xs text-rose-600 dark:text-rose-300">{mealError}</p>}

            {mealResult && (
              <div className="p-4 rounded-xl bg-[#FFF9FB] dark:bg-[#140C10] border border-rose-200/70 dark:border-rose-900/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                    {mealResult.mealLabel}
                  </p>
                  <span className="text-xs font-semibold text-[#D6286E] dark:text-[#F472B6]">
                    {mealResult.safetyStatus}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono-nums text-[#5C4450] dark:text-[#D9C6CE]">
                  <div>{mealResult.caloriesKcal} kcal</div>
                  <div>{mealResult.proteinGrams}g protein</div>
                  <div>{mealResult.ironMg}mg iron</div>
                  <div>{mealResult.folateMcg}mcg folate</div>
                  <div>{mealResult.calciumMg}mg calcium</div>
                </div>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] leading-relaxed">{mealResult.guidance}</p>
              </div>
            )}
          </form>

          <div className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Scanned Calorie Log
              </h3>
              <span className="font-mono-nums text-sm font-semibold text-[#D6286E] dark:text-[#F472B6]">
                {totalTodayKcal} kcal logged
              </span>
            </div>

            {calorieLogs.length === 0 ? (
              <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8 text-center">
                No meals scanned yet. Scan your breakfast, lunch, or snack on the left.
              </p>
            ) : (
              <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
                {calorieLogs.slice(0, 6).map((c) => (
                  <div key={c.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#23141B] dark:text-[#FAF2F5]">{c.mealLabel}</span>
                      <span className="font-mono-nums font-semibold text-[#9D174D] dark:text-[#F472B6]">
                        {c.caloriesKcal} kcal
                      </span>
                    </div>
                    {c.notes && <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">{c.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'checklist' && (
        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
          <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            Birth Checklist Progress
          </h2>
          <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
            {checklistItems.map((item) => (
              <label key={item.id} className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={(e) => onToggleChecklistItem(item.id, e.target.checked)}
                    className="w-4 h-4 accent-[#D6286E]"
                  />
                  <span className={`text-sm ${item.completed ? 'line-through text-[#8D717E]' : ''}`}>
                    {item.title}
                  </span>
                </div>
                <span className="text-xs text-[#7D606E] dark:text-[#B59AA7]">{item.category}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'summary' && (
        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Journey Health Summary
            </h2>
            <button
              type="button"
              onClick={() => {
                onExportPdf();
                setNotice('Complete health summary, vitals, and appointment schedule exported as PDF.');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export Complete Health PDF
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-xs text-[#9D174D] dark:text-[#F472B6] font-medium mb-1">Scheduled Visits</p>
              <p className="font-mono-nums text-2xl font-semibold">{appointments.length}</p>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                {appointments.filter((a) => !a.completed).length} upcoming milestones
              </p>
            </div>
            <div>
              <p className="text-xs text-[#9D174D] dark:text-[#F472B6] font-medium mb-1">Latest Wristband Glucose</p>
              <p className="font-mono-nums text-2xl font-semibold">
                {wristbandLogs[0]?.glucoseMgDl !== undefined ? `${wristbandLogs[0].glucoseMgDl} mg/dL` : '— mg/dL'}
              </p>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                {wristbandLogs[0]
                  ? `SpO2 ${wristbandLogs[0].spo2Pct ?? '—'}% · ${wristbandLogs[0].ironStatus || 'Logged'}`
                  : 'No wristband readings logged yet'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#9D174D] dark:text-[#F472B6] font-medium mb-1">Scanned Nutrition</p>
              <p className="font-mono-nums text-2xl font-semibold">{totalTodayKcal} kcal</p>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                Across {calorieLogs.length} logged meals
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
