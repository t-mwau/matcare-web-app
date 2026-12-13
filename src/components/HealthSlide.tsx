import React, { useState } from 'react';
import {
  Smile,
  CalendarPlus,
  Baby,
  FileText,
  FlaskConical,
  Stethoscope,
  Phone,
  Plus,
  ExternalLink,
  CheckCircle2,
  FileDown,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentCategory,
  DoctorContact,
  HealthDocument,
  KickSession,
  SlideId,
  SymptomLog,
} from '../types/matcare';

interface HealthSlideProps {
  kickSessions: KickSession[];
  doctors: DoctorContact[];
  documents: HealthDocument[];
  symptomLogs: SymptomLog[];
  onSaveCheckIn: (item: Omit<SymptomLog, 'id' | 'userId'>) => Promise<void>;
  onSaveAppointment: (item: Omit<Appointment, 'id' | 'userId'>) => Promise<void>;
  onSaveKickSession: (item: Omit<KickSession, 'id' | 'userId'>) => Promise<void>;
  onSaveDoctor: (item: Omit<DoctorContact, 'id' | 'userId'>) => Promise<void>;
  onIncrementDoctorVisit: (doctorId: string, nextCount: number, dateISO: string) => Promise<void>;
  onSaveDocument: (item: Omit<HealthDocument, 'id' | 'userId'>) => Promise<void>;
  onExportPdf: () => void;
  onNavigate: (slide: SlideId) => void;
}

const MOODS = ['Calm & Rested', 'Energized', 'Tired', 'Anxious', 'Unwell'] as const;

export const HealthSlide: React.FC<HealthSlideProps> = ({
  kickSessions,
  doctors,
  documents,
  symptomLogs,
  onSaveCheckIn,
  onSaveAppointment,
  onSaveKickSession,
  onSaveDoctor,
  onIncrementDoctorVisit,
  onSaveDocument,
  onExportPdf,
  onNavigate,
}) => {
  // Check-in state
  const [mood, setMood] = useState<string>('Calm & Rested');
  const [checkInNote, setCheckInNote] = useState('');

  // Quick appointment modal/panel
  const [showAptForm, setShowAptForm] = useState(false);
  const [aptTitle, setAptTitle] = useState('');
  const [aptDate, setAptDate] = useState(new Date().toISOString().slice(0, 10));
  const [aptCat, setAptCat] = useState<AppointmentCategory>('Prenatal Visit');
  const [aptDoc, setAptDoc] = useState('');

  // Quick movement counter
  const [quickMoves, setQuickMoves] = useState(0);

  // Doctor Visit PDF state
  const [visitTitle, setVisitTitle] = useState('');
  const [visitClinic, setVisitClinic] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [visitFile, setVisitFile] = useState<{ name: string; size: number; url?: string } | null>(null);

  // Prenatal Test File state
  const [testTitle, setTestTitle] = useState('');
  const [testStatus, setTestStatus] = useState<'Normal' | 'Follow-up' | 'Pending'>('Normal');
  const [testSummary, setTestSummary] = useState('');
  const [testFile, setTestFile] = useState<{ name: string; size: number; url?: string } | null>(null);

  // Care Team Doctor state
  const [docName, setDocName] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('Obstetrician / Gynecologist');
  const [docFacility, setDocFacility] = useState('');
  const [docPhone, setDocPhone] = useState('');
  const [docEmergency, setDocEmergency] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);

  const checkIns = symptomLogs.filter((s) => s.kind === 'checkin');
  const visitPdfs = documents.filter((d) => d.docType === 'visit_pdf');
  const prenatalTests = documents.filter((d) => d.docType === 'prenatal_test');

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveCheckIn({
      kind: 'checkin',
      mood,
      notes: checkInNote.trim() || undefined,
      recordedAt: new Date().toLocaleString(),
    });
    setCheckInNote('');
    setFeedback('Daily check-in saved.');
  };

  const handleAptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aptTitle.trim()) return;
    await onSaveAppointment({
      title: aptTitle.trim(),
      category: aptCat,
      dateISO: aptDate,
      doctorName: aptDoc.trim() || undefined,
      completed: false,
    });
    setAptTitle('');
    setShowAptForm(false);
    setFeedback('Appointment added to your Journey calendar.');
  };

  const handleSaveQuickMovement = async () => {
    if (quickMoves < 1) return;
    await onSaveKickSession({
      kickCount: quickMoves,
      durationSeconds: 300,
      notes: 'Quick movement check from Health tab',
      recordedAt: new Date().toLocaleString(),
    });
    setQuickMoves(0);
    setFeedback('Fetal movement count saved.');
  };

  const handleVisitPdfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitTitle.trim() && !visitFile) return;
    await onSaveDocument({
      docType: 'visit_pdf',
      title: visitTitle.trim() || visitFile?.name || 'Doctor Visit Summary',
      fileName: visitFile?.name || 'doctor-visit-summary.pdf',
      fileSizeBytes: visitFile?.size ?? 1024,
      visitDate,
      clinicName: visitClinic.trim() || undefined,
      status: 'Normal',
      localPreviewUrl: visitFile?.url,
    });
    setVisitTitle('');
    setVisitClinic('');
    setVisitFile(null);
    setFeedback('Doctor visit PDF document recorded.');
  };

  const handlePrenatalTestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTitle.trim() && !testFile) return;
    await onSaveDocument({
      docType: 'prenatal_test',
      title: testTitle.trim() || testFile?.name || 'Prenatal Lab Report',
      fileName: testFile?.name || 'prenatal-test-report.pdf',
      fileSizeBytes: testFile?.size ?? 1024,
      visitDate: new Date().toISOString().slice(0, 10),
      summary: testSummary.trim() || undefined,
      status: testStatus,
      localPreviewUrl: testFile?.url,
    });
    setTestTitle('');
    setTestSummary('');
    setTestFile(null);
    setFeedback('Prenatal test file recorded.');
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim() || !docPhone.trim()) return;
    await onSaveDoctor({
      name: docName.trim(),
      specialty: docSpecialty.trim() || 'OB/GYN',
      facility: docFacility.trim() || undefined,
      phone: docPhone.trim(),
      emergencyPhone: docEmergency.trim() || undefined,
      visitCount: 1,
      lastVisitDate: new Date().toISOString().slice(0, 10),
    });
    setDocName('');
    setDocFacility('');
    setDocPhone('');
    setDocEmergency('');
    setFeedback('Doctor contact saved to your Care Team.');
  };

  return (
    <section className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-rose-200/70 dark:border-rose-900/40 pb-5">
        <div>
          <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6] mb-1.5">
            Personal Care Hub
          </p>
          <h1 className="text-3xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            Daily Check-In, Records & Care Team
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {feedback && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {feedback}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onExportPdf();
              setFeedback('Complete health report downloaded as PDF.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#1C1217] text-[#9D174D] dark:text-[#F9A8D4] text-xs md:text-sm font-semibold hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4" />
            Export Health PDF
          </button>
          <button
            type="button"
            onClick={() => setShowAptForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D6286E] text-white text-xs md:text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-4 h-4" />
            Add Appointment
          </button>
        </div>
      </div>

      {showAptForm && (
        <form
          onSubmit={handleAptSubmit}
          className="bg-white dark:bg-[#1C1217] border border-rose-200 dark:border-rose-800 rounded-2xl p-6 space-y-4"
        >
          <h2 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            Schedule New Prenatal Appointment
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              maxLength={160}
              value={aptTitle}
              onChange={(e) => setAptTitle(e.target.value)}
              placeholder="Appointment title (e.g. Anatomy Scan)"
              className="md:col-span-2 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            />
            <select
              value={aptCat}
              onChange={(e) => setAptCat(e.target.value as AppointmentCategory)}
              className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            >
              <option value="Prenatal Visit">Prenatal Visit</option>
              <option value="Ultrasound">Ultrasound</option>
              <option value="Lab Test">Lab Test</option>
              <option value="Class">Class</option>
            </select>
            <input
              type="date"
              value={aptDate}
              onChange={(e) => setAptDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
            />
          </div>
          <div className="flex flex-wrap justify-between gap-3">
            <input
              type="text"
              value={aptDoc}
              onChange={(e) => setAptDoc(e.target.value)}
              placeholder="Doctor / Midwife name (optional)"
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm flex-1 min-w-[200px]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAptForm(false)}
                className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold cursor-pointer"
              >
                Save Appointment
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Check-in + Movement Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCheckInSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Smile className="w-5 h-5 text-[#D6286E]" />
            <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              How are you feeling today?
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  mood === m
                    ? 'bg-[#D6286E] text-white border-[#D6286E]'
                    : 'bg-[#FFF9FB] dark:bg-[#140C10] text-[#5C4450] dark:text-[#D9C6CE] border-rose-200 dark:border-rose-900/50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            maxLength={600}
            value={checkInNote}
            onChange={(e) => setCheckInNote(e.target.value)}
            placeholder="Share sleep quality, energy, swelling, or questions for your doctor..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
          />

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
              {checkIns.length > 0 ? `Last check-in: ${checkIns[0].mood}` : 'No check-in logged today'}
            </span>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer"
            >
              Save Check-In
            </button>
          </div>
        </form>

        {/* Start Counting Movement */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Baby className="w-5 h-5 text-[#D6286E]" />
              <h2 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Start Counting Movement
              </h2>
            </div>
            <span className="font-mono-nums text-2xl font-semibold text-[#D6286E] dark:text-[#F472B6]">
              {quickMoves}
            </span>
          </div>
          <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            Quick movement check or open the full timed Kick Counter on Home. Latest saved session:{' '}
            <strong className="font-mono-nums">
              {kickSessions[0] ? `${kickSessions[0].kickCount} kicks` : 'None yet'}
            </strong>
            .
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setQuickMoves((n) => n + 1)}
              className="px-4 py-2 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer"
            >
              +1 Movement
            </button>
            <button
              type="button"
              disabled={quickMoves === 0}
              onClick={handleSaveQuickMovement}
              className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              Save Count
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[#9D174D] dark:text-[#F472B6] hover:underline cursor-pointer"
            >
              Full Timer
            </button>
          </div>
        </div>
      </div>

      {/* Doctor Visit PDF + Prenatal Test File Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleVisitPdfSubmit}
          className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#D6286E]" />
            <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Add Doctor Visit PDF Document
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              maxLength={160}
              value={visitTitle}
              onChange={(e) => setVisitTitle(e.target.value)}
              placeholder="Visit summary title"
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            />
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
            />
          </div>

          <input
            type="text"
            maxLength={160}
            value={visitClinic}
            onChange={(e) => setVisitClinic(e.target.value)}
            placeholder="Clinic or Hospital name"
            className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
          />

          <label className="block border border-dashed border-rose-300 dark:border-rose-800 rounded-xl p-4 text-center cursor-pointer hover:bg-rose-50/50 dark:hover:bg-[#24161D]">
            <input
              type="file"
              accept=".pdf,application/pdf,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setVisitFile({
                    name: file.name,
                    size: file.size,
                    url: URL.createObjectURL(file),
                  });
                }
              }}
            />
            <span className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">
              {visitFile ? `Attached: ${visitFile.name}` : 'Select Doctor Visit PDF File'}
            </span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
          >
            Save Doctor Visit PDF
          </button>

          {visitPdfs.length > 0 && (
            <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40 divide-y divide-rose-100 dark:divide-rose-900/40">
              {visitPdfs.map((doc) => (
                <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#23141B] dark:text-[#FAF2F5]">{doc.title}</p>
                    <p className="text-[#6B4E5C] dark:text-[#CBB5C0]">
                      {doc.fileName} {doc.visitDate ? `· ${doc.visitDate}` : ''}
                    </p>
                  </div>
                  {doc.localPreviewUrl && (
                    <a
                      href={doc.localPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D6286E] font-medium shrink-0"
                    >
                      View <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>

        <form
          onSubmit={handlePrenatalTestSubmit}
          className="lg:col-span-6 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-5 h-5 text-[#D6286E]" />
            <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              Add Prenatal Test File
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              maxLength={160}
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder="Test name (e.g. OGTT Glucose, CBC)"
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            />
            <select
              value={testStatus}
              onChange={(e) => setTestStatus(e.target.value as 'Normal' | 'Follow-up' | 'Pending')}
              className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            >
              <option value="Normal">Normal</option>
              <option value="Follow-up">Follow-up Needed</option>
              <option value="Pending">Pending Result</option>
            </select>
          </div>

          <input
            type="text"
            maxLength={600}
            value={testSummary}
            onChange={(e) => setTestSummary(e.target.value)}
            placeholder="Key lab values or doctor note (optional)"
            className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
          />

          <label className="block border border-dashed border-rose-300 dark:border-rose-800 rounded-xl p-4 text-center cursor-pointer hover:bg-rose-50/50 dark:hover:bg-[#24161D]">
            <input
              type="file"
              accept=".pdf,application/pdf,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setTestFile({
                    name: file.name,
                    size: file.size,
                    url: URL.createObjectURL(file),
                  });
                }
              }}
            />
            <span className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6]">
              {testFile ? `Attached: ${testFile.name}` : 'Select Prenatal Lab or Scan File'}
            </span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
          >
            Save Prenatal Test File
          </button>

          {prenatalTests.length > 0 && (
            <div className="pt-3 border-t border-rose-100 dark:border-rose-900/40 divide-y divide-rose-100 dark:divide-rose-900/40">
              {prenatalTests.map((doc) => (
                <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#23141B] dark:text-[#FAF2F5]">{doc.title}</p>
                    <p className="text-[#6B4E5C] dark:text-[#CBB5C0]">
                      {doc.fileName} · Status: {doc.status}
                    </p>
                  </div>
                  {doc.localPreviewUrl && (
                    <a
                      href={doc.localPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D6286E] font-medium shrink-0"
                    >
                      View <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Quick Tools & Care Team */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl overflow-hidden">
          <div className="aspect-[4/3] bg-rose-50 dark:bg-[#24161D]">
            <img
              src="/src/assets/images/matcare_care_team_1797174535331.jpg"
              alt="Obstetrician and midwife consulting warmly with an expectant mother"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <form onSubmit={handleAddDoctor} className="p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-[#D6286E]" />
              <h3 className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Add Doctor Contact Information
              </h3>
            </div>
            <input
              type="text"
              required
              maxLength={120}
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="Doctor / Midwife full name"
              className="w-full px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={120}
                value={docSpecialty}
                onChange={(e) => setDocSpecialty(e.target.value)}
                placeholder="Specialty"
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />
              <input
                type="text"
                maxLength={160}
                value={docFacility}
                onChange={(e) => setDocFacility(e.target.value)}
                placeholder="Hospital / Clinic"
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="tel"
                required
                maxLength={40}
                value={docPhone}
                onChange={(e) => setDocPhone(e.target.value)}
                placeholder="Clinic Phone"
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
              />
              <input
                type="tel"
                maxLength={40}
                value={docEmergency}
                onChange={(e) => setDocEmergency(e.target.value)}
                placeholder="Emergency Line"
                className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm font-mono-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Save Doctor to Care Team
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              My Care Team & Visit Monitor
            </h3>
            <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] mt-1">
              Call your obstetric team directly and log completed visits per provider.
            </p>
          </div>

          {doctors.length === 0 ? (
            <p className="text-sm text-[#6B4E5C] dark:text-[#CBB5C0] py-8 text-center">
              No doctors saved yet. Add your OB/GYN, midwife, or pediatrician on the left.
            </p>
          ) : (
            <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
              {doctors.map((doc) => (
                <div key={doc.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-base font-semibold text-[#23141B] dark:text-[#FAF2F5]">{doc.name}</p>
                    <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
                      {doc.specialty} {doc.facility ? `· ${doc.facility}` : ''}
                    </p>
                    <p className="text-xs text-[#9D174D] dark:text-[#F472B6] font-mono-nums mt-1">
                      Visits monitored: {doc.visitCount}{' '}
                      {doc.lastVisitDate ? `· Last visit ${doc.lastVisitDate}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <a
                      href={`tel:${doc.phone}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-[#2A1921]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#D6286E]" />
                      Call
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onIncrementDoctorVisit(
                          doc.id,
                          doc.visitCount + 1,
                          new Date().toISOString().slice(0, 10)
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-[#D6286E] text-white text-xs font-semibold hover:bg-[#B91C5C] cursor-pointer"
                    >
                      +1 Log Visit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
