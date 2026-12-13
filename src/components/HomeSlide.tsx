import React, { useState, useEffect } from 'react';
import {
  Baby,
  HeartPulse,
  Activity,
  CheckSquare,
  Utensils,
  Scale,
  Play,
  Square,
  Plus,
  RotateCcw,
  AlertTriangle,
  Search,
  FileDown,
} from 'lucide-react';
import type {
  ChecklistCategory,
  ChecklistItem,
  KickSession,
  SlideId,
  SymptomLog,
  UserProfile,
  VitalLog,
} from '../types/matcare';

interface HomeSlideProps {
  profile: UserProfile;
  kickSessions: KickSession[];
  vitalLogs: VitalLog[];
  symptomLogs: SymptomLog[];
  checklistItems: ChecklistItem[];
  onSaveKickSession: (item: Omit<KickSession, 'id' | 'userId'>) => Promise<void>;
  onSaveVitalLog: (item: Omit<VitalLog, 'id' | 'userId'>) => Promise<void>;
  onSaveSymptomLog: (item: Omit<SymptomLog, 'id' | 'userId'>) => Promise<void>;
  onAddChecklistItem: (item: Omit<ChecklistItem, 'id' | 'userId'>) => Promise<void>;
  onToggleChecklistItem: (id: string, completed: boolean) => Promise<void>;
  onExportPdf: () => void;
  onNavigate: (slide: SlideId) => void;
}

type HomeToolTab = 'kicks' | 'symptoms' | 'summary' | 'checklist' | 'nutrition' | 'vitals';

const SYMPTOM_OPTIONS = [
  'Morning Nausea',
  'Lower Backache',
  'Fatigue',
  'Ankle Swelling',
  'Braxton Hicks',
  'Heartburn',
  'Headache',
  'Shortness of Breath',
  'Dizziness',
  'Blurred Vision',
];

const FOOD_SAFETY_GUIDE = [
  {
    item: 'Leafy Greens, Lentils & Beans',
    category: 'Folate & Iron',
    status: 'Safe' as const,
    note: 'Wash fresh greens thoroughly; rich in folate for neural tube support and iron for maternal blood volume.',
  },
  {
    item: 'Wild Salmon, Sardines & Trout',
    category: 'Omega-3 DHA',
    status: 'Safe' as const,
    note: 'Cooked fully to 63°C; low-mercury fatty fish supports fetal brain and eye development.',
  },
  {
    item: 'Pasteurized Yogurt, Milk & Hard Cheese',
    category: 'Calcium & Protein',
    status: 'Safe' as const,
    note: 'Always verify pasteurized labels; provides 1,000 mg daily calcium target.',
  },
  {
    item: 'Coffee & Tea (Caffeine)',
    category: 'Beverages',
    status: 'Limit' as const,
    note: 'Keep total caffeine under 200 mg/day (about one 12 oz brewed coffee).',
  },
  {
    item: 'Tuna (Albacore / White)',
    category: 'Seafood',
    status: 'Limit' as const,
    note: 'Limit to 170 g (6 oz) per week due to moderate mercury levels.',
  },
  {
    item: 'Raw Fish, Unpasteurized Soft Cheese & Deli Meats',
    category: 'Listeria Risk',
    status: 'Avoid' as const,
    note: 'Avoid raw sushi, unpasteurized brie/feta, and cold deli meats unless heated steaming hot.',
  },
  {
    item: 'Alcohol & High-Mercury Fish (Swordfish, King Mackerel)',
    category: 'Strict Avoidance',
    status: 'Avoid' as const,
    note: 'No safe level during pregnancy; choose alcohol-free drinks and low-mercury fish.',
  },
];

export const HomeSlide: React.FC<HomeSlideProps> = ({
  profile,
  kickSessions,
  vitalLogs,
  symptomLogs,
  checklistItems,
  onSaveKickSession,
  onSaveVitalLog,
  onSaveSymptomLog,
  onAddChecklistItem,
  onToggleChecklistItem,
  onExportPdf,
  onNavigate,
}) => {
  const [activeTool, setActiveTool] = useState<HomeToolTab>('kicks');

  // Kick Counter state
  const [kickRunning, setKickRunning] = useState(false);
  const [kickCount, setKickCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [kickNote, setKickNote] = useState('');

  // Symptom recorder state
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [severity, setSeverity] = useState<'Mild' | 'Moderate' | 'Severe'>('Mild');
  const [symptomNotes, setSymptomNotes] = useState('');

  // Checklist state
  const [checklistFilter, setChecklistFilter] = useState<ChecklistCategory | 'All'>('All');
  const [newCheckTitle, setNewCheckTitle] = useState('');
  const [newCheckCategory, setNewCheckCategory] = useState<ChecklistCategory>('Mother');

  // Food safety search
  const [foodQuery, setFoodQuery] = useState('');

  // Wellbeing BP & Weight state (starts empty until user enters real measurements)
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [toolFeedback, setToolFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!kickRunning) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [kickRunning]);

  const weeks = profile.gestationalWeeks ?? 24;
  const trimester = weeks <= 13 ? 'First Trimester' : weeks <= 27 ? 'Second Trimester' : 'Third Trimester';
  const progressPct = Math.min(100, Math.round((weeks / 40) * 100));

  const bpLogs = vitalLogs.filter((v) => v.kind === 'bp');
  const weightLogs = vitalLogs.filter((v) => v.kind === 'weight');
  const latestBp = bpLogs[0];
  const latestWeight = weightLogs[0];
  const latestKicks = kickSessions[0];
  const completedChecklist = checklistItems.filter((c) => c.completed).length;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleRecordKick = () => {
    if (!kickRunning) setKickRunning(true);
    setKickCount((c) => c + 1);
  };

  const handleSaveKicks = async () => {
    if (kickCount < 1) return;
    setKickRunning(false);
    await onSaveKickSession({
      kickCount,
      durationSeconds: elapsedSec,
      notes: kickNote.trim() || undefined,
      recordedAt: new Date().toLocaleString(),
    });
    setKickCount(0);
    setElapsedSec(0);
    setKickNote('');
    setToolFeedback('Kick session saved to your health timeline.');
  };

  const handleToggleSymptom = (sym: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((item) => item !== sym) : prev.length < 10 ? [...prev, sym] : prev
    );
  };

  const handleSubmitSymptoms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSymptoms.length === 0 && !symptomNotes.trim()) return;
    const redFlags = ['Blurred Vision', 'Shortness of Breath', 'Dizziness', 'Headache'];
    const hasRedFlag = selectedSymptoms.some((s) => redFlags.includes(s)) && severity === 'Severe';
    await onSaveSymptomLog({
      kind: 'symptom',
      symptoms: selectedSymptoms,
      severity,
      triageLevel: hasRedFlag ? 'Seek Urgent Obstetric Evaluation' : severity === 'Severe' ? 'Contact OB Clinic Today' : 'Monitor & Rest',
      notes: symptomNotes.trim() || undefined,
      recordedAt: new Date().toLocaleString(),
    });
    setSelectedSymptoms([]);
    setSymptomNotes('');
    setToolFeedback('Symptoms logged to your maternal record.');
  };

  const handleSaveBp = async (e: React.FormEvent) => {
    e.preventDefault();
    const sys = Number(systolic);
    const dia = Number(diastolic);
    const pul = Number(pulse);
    if (!sys || !dia) return;
    await onSaveVitalLog({
      kind: 'bp',
      systolic: sys,
      diastolic: dia,
      pulse: pul || undefined,
      recordedAt: new Date().toLocaleString(),
    });
    setSystolic('');
    setDiastolic('');
    setPulse('');
    setToolFeedback('Blood pressure reading recorded.');
  };

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = Number(weightKg);
    if (!w) return;
    await onSaveVitalLog({
      kind: 'weight',
      weightKg: w,
      recordedAt: new Date().toLocaleString(),
    });
    setWeightKg('');
    setToolFeedback('Maternal weight recorded.');
  };

  const handleAddCheckItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckTitle.trim()) return;
    await onAddChecklistItem({
      category: newCheckCategory,
      title: newCheckTitle.trim(),
      completed: false,
    });
    setNewCheckTitle('');
  };

  const classifyBp = (sys?: number, dia?: number) => {
    if (!sys || !dia) return { label: 'No Reading', tone: 'text-[#6B4E5C] dark:text-[#CBB5C0]' };
    if (sys >= 140 || dia >= 90) return { label: 'High — Contact OB / Screen for Preeclampsia', tone: 'text-rose-700 dark:text-rose-300 font-semibold' };
    if (sys >= 130 || dia >= 80) return { label: 'Elevated — Monitor Twice Daily', tone: 'text-amber-700 dark:text-amber-300 font-medium' };
    return { label: 'Normal Maternal Range', tone: 'text-emerald-700 dark:text-emerald-300 font-medium' };
  };

  const filteredFoods = FOOD_SAFETY_GUIDE.filter(
    (f) =>
      f.item.toLowerCase().includes(foodQuery.toLowerCase()) ||
      f.category.toLowerCase().includes(foodQuery.toLowerCase()) ||
      f.note.toLowerCase().includes(foodQuery.toLowerCase())
  );

  const visibleChecklist =
    checklistFilter === 'All'
      ? checklistItems
      : checklistItems.filter((item) => item.category === checklistFilter);

  return (
    <section className="space-y-10">
      {/* Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-7 md:p-9 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9D174D] dark:text-[#F472B6] font-medium mb-3">
              <span>Week {weeks} of 40</span>
              <span aria-hidden="true">·</span>
              <span>{trimester}</span>
              {profile.dueDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Due {profile.dueDate}</span>
                </>
              )}
            </div>
            <h1 className="text-3xl md:text-4xl font-semibold text-[#23141B] dark:text-[#FAF2F5] leading-tight">
              Welcome back, {profile.displayName}
            </h1>
            <p className="mt-3 text-base text-[#5C4450] dark:text-[#D9C6CE] max-w-xl leading-relaxed">
              One platform, a more supported pregnancy journey. Track baby kicks, daily symptoms, blood pressure, nutrition, and birth readiness from one calm maternal workspace.
            </p>
          </div>

          <div className="mt-7 space-y-4">
            <div>
              <div className="flex justify-between text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mb-1.5 font-mono-nums">
                <span>Gestational Progress</span>
                <span>{progressPct}% complete</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-rose-100 dark:bg-[#2F1B25] overflow-hidden">
                <div
                  className="h-full bg-[#D6286E] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveTool('kicks')}
                className="px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Start Kick Counter
              </button>
              <button
                type="button"
                onClick={() => onNavigate('find-care')}
                className="px-5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-[#9D174D] dark:text-[#F9A8D4] text-sm font-semibold hover:bg-rose-50 dark:hover:bg-[#2A1921] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Locate Nearby Care
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-rose-200/80 dark:border-rose-900/50 bg-rose-50 dark:bg-[#23151C] min-h-[260px]">
          <img
            src="/src/assets/images/matcare_hero_mother_1797174534989.jpg"
            alt="Serene expectant mother in a sunlit modern room"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover lg:h-full"
          />
        </div>
      </div>

      {/* 4-column KPI strip below hero */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/70 dark:border-rose-900/50 rounded-2xl p-5">
          <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Latest Blood Pressure</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono-nums text-[#23141B] dark:text-[#FAF2F5]">
            {latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            {latestBp ? classifyBp(latestBp.systolic, latestBp.diastolic).label : 'No readings yet · Target < 120/80 mmHg'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/70 dark:border-rose-900/50 rounded-2xl p-5">
          <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Maternal Weight</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono-nums text-[#23141B] dark:text-[#FAF2F5]">
            {latestWeight?.weightKg ? `${latestWeight.weightKg} kg` : '— kg'}
          </p>
          <p className="mt-1 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            {weightLogs.length} recorded {weightLogs.length === 1 ? 'log' : 'logs'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/70 dark:border-rose-900/50 rounded-2xl p-5">
          <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Last Kick Session</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono-nums text-[#23141B] dark:text-[#FAF2F5]">
            {latestKicks ? `${latestKicks.kickCount} kicks` : '0 kicks'}
          </p>
          <p className="mt-1 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            {latestKicks ? `In ${formatTimer(latestKicks.durationSeconds)}` : '0 sessions · Goal: 10 in < 2 hrs'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1C1217] border border-rose-200/70 dark:border-rose-900/50 rounded-2xl p-5">
          <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Birth Checklist</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono-nums text-[#23141B] dark:text-[#FAF2F5]">
            {completedChecklist}/{checklistItems.length}
          </p>
          <p className="mt-1 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">Hospital bag & documents</p>
        </div>
      </div>

      {/* Care & Wellbeing Tool Selector */}
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-rose-200/70 dark:border-rose-900/40 pb-4">
          <div>
            <h2 className="text-2xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Care & Wellbeing Tools
            </h2>
            <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
              Kick counter · Symptom logger · Health summary · Birth checklist · Food safety · BP & Weight
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {toolFeedback && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{toolFeedback}</span>
            )}
            <button
              type="button"
              onClick={() => {
                onExportPdf();
                setToolFeedback('Complete health report downloaded as PDF.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#1C1217] text-xs font-semibold text-[#9D174D] dark:text-[#F9A8D4] hover:bg-rose-50 dark:hover:bg-[#2A1921] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export Health PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 bg-rose-50/90 dark:bg-[#23151C] rounded-xl border border-rose-100 dark:border-rose-900/40">
          {[
            { id: 'kicks', label: 'Kick Counter', icon: Baby },
            { id: 'symptoms', label: 'Record Symptoms', icon: Activity },
            { id: 'summary', label: 'My Health Summary', icon: HeartPulse },
            { id: 'checklist', label: 'Birth Checklist', icon: CheckSquare },
            { id: 'nutrition', label: 'Food Safety & Nutrition', icon: Utensils },
            { id: 'vitals', label: 'BP & Weight', icon: Scale },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTool(tab.id as HomeToolTab);
                  setToolFeedback(null);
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

        {/* Active Tool Panel */}
        {activeTool === 'kicks' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                    Fetal Kick Counter
                  </h3>
                  <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                    Tap each time you feel a distinct kick, flutter, or roll. Healthy target: 10 movements within 2 hours.
                  </p>
                </div>
                <span className="font-mono-nums text-lg font-semibold text-[#D6286E] dark:text-[#F472B6]">
                  {formatTimer(elapsedSec)}
                </span>
              </div>

              <div className="flex flex-col items-center py-6 bg-[#FFF9FB] dark:bg-[#140C10] rounded-2xl border border-rose-100 dark:border-rose-900/40">
                <p className="text-xs text-[#7D606E] dark:text-[#B59AA7]">Recorded Movements</p>
                <p className="text-6xl font-semibold font-mono-nums text-[#D6286E] dark:text-[#F472B6] my-2">
                  {kickCount}
                </p>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mb-5">
                  {kickCount >= 10 ? '10-kick target reached!' : `${10 - kickCount} more to reach 10 kicks`}
                </p>
                <button
                  type="button"
                  onClick={handleRecordKick}
                  className="px-8 py-3.5 rounded-xl bg-[#D6286E] text-white text-base font-semibold hover:bg-[#B91C5C] active:scale-[0.98] transition-all cursor-pointer"
                >
                  +1 Record Kick
                </button>
              </div>

              <input
                type="text"
                value={kickNote}
                onChange={(e) => setKickNote(e.target.value)}
                maxLength={400}
                placeholder="Optional note (e.g., active after lunch)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setKickRunning((r) => !r)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-medium cursor-pointer"
                >
                  {kickRunning ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {kickRunning ? 'Pause Timer' : 'Start Timer'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKickRunning(false);
                    setKickCount(0);
                    setElapsedSec(0);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-sm font-medium cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset
                </button>
                <button
                  type="button"
                  disabled={kickCount === 0}
                  onClick={handleSaveKicks}
                  className="ml-auto px-5 py-2 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] disabled:opacity-50 cursor-pointer"
                >
                  Save Session
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6">
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5] mb-4">
                Recent Kick Sessions
              </h3>
              {kickSessions.length === 0 ? (
                <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8 text-center">
                  No kick sessions logged yet. Tap "+1 Record Kick" to begin your first count.
                </p>
              ) : (
                <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
                  {kickSessions.slice(0, 8).map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                          {s.kickCount} kicks · {formatTimer(s.durationSeconds)}
                        </p>
                        <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                          {s.recordedAt}
                          {s.notes ? ` · ${s.notes}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6] shrink-0">
                        {s.kickCount >= 10 ? 'Target Met' : 'Partial'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTool === 'symptoms' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSubmitSymptoms}
              className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5"
            >
              <div>
                <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  Record Symptoms
                </h3>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                  Select any symptoms experienced today and rate their intensity.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {SYMPTOM_OPTIONS.map((sym) => {
                  const selected = selectedSymptoms.includes(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => handleToggleSymptom(sym)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D6286E] text-white border-[#D6286E]'
                          : 'bg-[#FFF9FB] dark:bg-[#140C10] text-[#5C4450] dark:text-[#D9C6CE] border-rose-200 dark:border-rose-900/50 hover:border-[#D6286E]'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-2">Severity Level</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['Mild', 'Moderate', 'Severe'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSeverity(lvl)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        severity === lvl
                          ? 'bg-[#9D174D] text-white border-[#9D174D]'
                          : 'bg-[#FFF9FB] dark:bg-[#140C10] text-[#5C4450] dark:text-[#D9C6CE] border-rose-200 dark:border-rose-900/50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                maxLength={600}
                value={symptomNotes}
                onChange={(e) => setSymptomNotes(e.target.value)}
                placeholder="Describe onset, triggers, or anything you want to mention to your OB..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
              >
                Save Symptom Entry
              </button>
            </form>

            <div className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6">
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5] mb-4">
                Symptom History
              </h3>
              {symptomLogs.length === 0 ? (
                <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8 text-center">
                  No symptoms recorded yet. Logging patterns helps your care team spot trends early.
                </p>
              ) : (
                <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
                  {symptomLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                          {log.kind === 'checkin'
                            ? `Daily Check-In: ${log.mood || 'Logged'}`
                            : log.symptoms?.join(', ') || 'Symptom Note'}
                        </span>
                        <span className="text-xs text-[#9D174D] dark:text-[#F472B6] font-medium shrink-0">
                          {log.severity || 'Logged'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                        {log.recordedAt}
                        {log.triageLevel ? ` · ${log.triageLevel}` : ''}
                      </p>
                      {log.notes && (
                        <p className="text-xs text-[#5C4450] dark:text-[#D9C6CE]">{log.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTool === 'summary' && (
          <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rose-100 dark:border-rose-900/40 pb-4">
              <div>
                <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  My Health Summary
                </h3>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
                  Consolidated snapshot ready to review before your next prenatal checkup.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onExportPdf();
                    setToolFeedback('Complete health report downloaded as PDF.');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-[#9D174D] dark:text-[#F9A8D4] text-xs font-semibold hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Export Complete Health PDF
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ai')}
                  className="px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ask MatCare AI About My Summary
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">Maternal Profile</p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Gestation: <strong className="font-mono-nums">Week {weeks}</strong> ({trimester})
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Blood Type: <strong>{profile.bloodType || 'Not specified'}</strong>
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Primary Doctor: <strong>{profile.primaryDoctorName || 'Unassigned'}</strong>
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">Vitals & Movement</p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Latest BP:{' '}
                  <strong className="font-mono-nums">
                    {latestBp ? `${latestBp.systolic}/${latestBp.diastolic} mmHg` : 'No log yet'}
                  </strong>
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Latest Weight:{' '}
                  <strong className="font-mono-nums">
                    {latestWeight?.weightKg ? `${latestWeight.weightKg} kg` : 'No log yet'}
                  </strong>
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Kick Sessions Logged: <strong className="font-mono-nums">{kickSessions.length}</strong>
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">Preparedness & Symptoms</p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Checklist Ready: <strong className="font-mono-nums">{completedChecklist} of {checklistItems.length}</strong>
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Symptom Logs: <strong className="font-mono-nums">{symptomLogs.length}</strong>
                </p>
                <p className="text-sm text-[#23141B] dark:text-[#FAF2F5]">
                  Emergency Contact: <strong>{profile.emergencyContactName || 'Add in Account'}</strong>
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTool === 'checklist' && (
          <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  Birth Preparedness Checklist
                </h3>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1 font-mono-nums">
                  {completedChecklist} of {checklistItems.length} items packed or confirmed
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['All', 'Mother', 'Baby', 'Documents', 'Partner'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setChecklistFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      checklistFilter === cat
                        ? 'bg-[#D6286E] text-white'
                        : 'bg-rose-50 dark:bg-[#2A1921] text-[#5C4450] dark:text-[#D9C6CE]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddCheckItem} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCheckTitle}
                onChange={(e) => setNewCheckTitle(e.target.value)}
                maxLength={160}
                placeholder="Add custom hospital bag or birth plan item..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />
              <select
                value={newCheckCategory}
                onChange={(e) => setNewCheckCategory(e.target.value as ChecklistCategory)}
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              >
                <option value="Mother">Mother</option>
                <option value="Baby">Baby</option>
                <option value="Documents">Documents</option>
                <option value="Partner">Partner</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Item
              </button>
            </form>

            <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
              {visibleChecklist.map((item) => (
                <label
                  key={item.id}
                  className="py-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-rose-50/40 dark:hover:bg-[#24161D] px-2 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={(e) => onToggleChecklistItem(item.id, e.target.checked)}
                      className="w-4 h-4 accent-[#D6286E] rounded cursor-pointer"
                    />
                    <span
                      className={`text-sm ${
                        item.completed
                          ? 'line-through text-[#8D717E] dark:text-[#8E7380]'
                          : 'text-[#23141B] dark:text-[#FAF2F5]'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>
                  <span className="text-xs text-[#7D606E] dark:text-[#B59AA7] shrink-0">{item.category}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {activeTool === 'nutrition' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-rose-50 dark:bg-[#24161D]">
                <img
                  src="/src/assets/images/matcare_nutrition_plate_1797174535821.jpg"
                  alt="Balanced prenatal meal bowl with salmon, spinach, avocado, quinoa, and berries"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 space-y-2">
                <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  Daily Trimester Nutrient Targets
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs text-[#5C4450] dark:text-[#D9C6CE] pt-1 font-mono-nums">
                  <div>Folate: 600 mcg</div>
                  <div>Iron: 27 mg</div>
                  <div>Calcium: 1,000 mg</div>
                  <div>Protein: 75–90 g</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  Food Safety & Nutrition Reference
                </h3>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#7D606E] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={foodQuery}
                    onChange={(e) => setFoodQuery(e.target.value)}
                    placeholder="Filter foods (e.g. salmon, coffee)"
                    className="pl-9 pr-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-xs"
                  />
                </div>
              </div>

              <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
                {filteredFoods.map((food) => (
                  <div key={food.item} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-[#23141B] dark:text-[#FAF2F5]">{food.item}</p>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          food.status === 'Safe'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : food.status === 'Limit'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {food.status} · {food.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] leading-relaxed">{food.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTool === 'vitals' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveBp}
              className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Blood Pressure Recording
              </h3>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                Rest seated for 5 minutes before measuring. Readings at or above 140/90 mmHg require prompt clinical review.
              </p>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                    Systolic (mmHg)
                  </label>
                  <input
                    type="number"
                    required
                    min={40}
                    max={260}
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    placeholder="e.g. 118"
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                    Diastolic (mmHg)
                  </label>
                  <input
                    type="number"
                    required
                    min={30}
                    max={180}
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    placeholder="e.g. 76"
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                    Pulse (bpm)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={pulse}
                    onChange={(e) => setPulse(e.target.value)}
                    placeholder="e.g. 78"
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                  />
                </div>
              </div>

              {(Number(systolic) >= 140 || Number(diastolic) >= 90) && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Elevated threshold alert: Repeat after 15 minutes of rest. Contact your obstetric provider or visit Find Care if persistent.
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
              >
                Record Blood Pressure
              </button>

              {bpLogs.length > 0 && (
                <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40 divide-y divide-rose-100 dark:divide-rose-900/40">
                  {bpLogs.slice(0, 4).map((b) => (
                    <div key={b.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-mono-nums font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                        {b.systolic}/{b.diastolic} mmHg {b.pulse ? `· ${b.pulse} bpm` : ''}
                      </span>
                      <span className="text-[#6B4E5C] dark:text-[#CBB5C0]">{b.recordedAt}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form
              onSubmit={handleSaveWeight}
              className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Weight Recording
              </h3>
              <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                Log weekly morning weight in kilograms to track steady gestational growth.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#5C4450] dark:text-[#D9C6CE] mb-1">
                  Current Weight (kg)
                </label>
                <input
                  type="number"
                  required
                  step="0.1"
                  min={25}
                  max={300}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g. 68.5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
              >
                Record Weight
              </button>

              {weightLogs.length > 0 && (
                <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40 divide-y divide-rose-100 dark:divide-rose-900/40">
                  {weightLogs.slice(0, 5).map((w) => (
                    <div key={w.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-mono-nums font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                        {w.weightKg} kg
                      </span>
                      <span className="text-[#6B4E5C] dark:text-[#CBB5C0]">{w.recordedAt}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
