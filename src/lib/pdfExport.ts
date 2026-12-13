import { jsPDF } from 'jspdf';
import type {
  Appointment,
  ChecklistItem,
  DoctorContact,
  HealthDocument,
  KickSession,
  SymptomLog,
  UserProfile,
  VitalLog,
} from '../types/matcare';

export interface MatcarePdfExportInput {
  profile: UserProfile;
  kickSessions: KickSession[];
  vitalLogs: VitalLog[];
  symptomLogs: SymptomLog[];
  checklistItems: ChecklistItem[];
  appointments: Appointment[];
  doctors: DoctorContact[];
  documents: HealthDocument[];
}

function classifyBpText(sys?: number, dia?: number): string {
  if (!sys || !dia) return 'No reading recorded';
  if (sys >= 140 || dia >= 90) return 'High — Prompt OB / Preeclampsia Review';
  if (sys >= 130 || dia >= 80) return 'Elevated — Monitor Twice Daily';
  return 'Normal Maternal Range';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function exportMatcareHealthPdf(data: MatcarePdfExportInput): string {
  const {
    profile,
    kickSessions,
    vitalLogs,
    symptomLogs,
    checklistItems,
    appointments,
    doctors,
    documents,
  } = data;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ROSE: [number, number, number] = [214, 40, 110];
  const DARK: [number, number, number] = [35, 20, 27];
  const MUTED: [number, number, number] = [92, 68, 80];
  const BORDER: [number, number, number] = [244, 210, 224];
  const SOFT_BG: [number, number, number] = [255, 245, 249];

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(16);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...ROSE);
    doc.text(title, margin, y);
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.text(subtitle, pageWidth - margin, y, { align: 'right' });
    }
    y += 2.5;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.4);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;
  };

  const drawWrappedText = (text: string, fontSize = 9.5, color: [number, number, number] = DARK, indent = 0) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, contentWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, margin + indent, y);
      y += 4.6;
    }
  };

  const drawKeyValueRow = (label: string, value: string, xOffset = 0, colWidth = contentWidth) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(`${label}:`, margin + xOffset, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...DARK);
    const labelWidth = doc.getTextWidth(`${label}: `);
    const valueLines = doc.splitTextToSize(value || '—', Math.max(20, colWidth - labelWidth - 2)) as string[];
    doc.text(valueLines[0] || '—', margin + xOffset + labelWidth + 1, y);
    if (valueLines.length > 1) {
      for (let i = 1; i < valueLines.length; i++) {
        y += 4.4;
        ensureSpace(5);
        doc.text(valueLines[i], margin + xOffset + labelWidth + 1, y);
      }
    }
  };

  // Top Branded Header Banner
  doc.setFillColor(...ROSE);
  doc.roundedRect(margin, y - 6, contentWidth, 24, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Matcare', margin + 6, y + 3);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Complete Maternal Health Summary, Vital Logs & Appointment Schedule', margin + 6, y + 9.5);
  doc.setFontSize(8.5);
  doc.text(`Generated ${new Date().toLocaleString()}`, pageWidth - margin - 6, y + 3, { align: 'right' });
  doc.text('One platform, a more supported pregnancy journey', pageWidth - margin - 6, y + 9.5, { align: 'right' });
  y += 24;

  // Maternal Profile Box
  const weeks = profile.gestationalWeeks ?? 24;
  const trimester = weeks <= 13 ? 'First Trimester' : weeks <= 27 ? 'Second Trimester' : 'Third Trimester';
  doc.setFillColor(...SOFT_BG);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(margin, y, contentWidth, 28, 2.5, 2.5, 'FD');
  y += 6;
  const halfWidth = contentWidth / 2 - 4;
  drawKeyValueRow('Patient Name', profile.displayName || 'Expectant Mother', 4, halfWidth);
  drawKeyValueRow('Gestational Stage', `Week ${weeks} of 40 (${trimester})`, contentWidth / 2 + 2, halfWidth);
  y += 5.5;
  drawKeyValueRow('Email Address', profile.email || 'Local Workspace', 4, halfWidth);
  drawKeyValueRow('Estimated Due Date', profile.dueDate || 'Not set', contentWidth / 2 + 2, halfWidth);
  y += 5.5;
  drawKeyValueRow('Blood Type', profile.bloodType || 'Not specified', 4, halfWidth);
  drawKeyValueRow('Primary OB / Midwife', profile.primaryDoctorName || 'Unassigned', contentWidth / 2 + 2, halfWidth);
  y += 5.5;
  const emergencyText = profile.emergencyContactName
    ? `${profile.emergencyContactName}${profile.emergencyContactPhone ? ` (${profile.emergencyContactPhone})` : ''}`
    : profile.emergencyContactPhone || 'Not set';
  drawKeyValueRow('Emergency Contact', emergencyText, 4, contentWidth - 8);
  y += 9;

  // Section 1: Complete Health Summary
  const bpLogs = vitalLogs.filter((v) => v.kind === 'bp');
  const weightLogs = vitalLogs.filter((v) => v.kind === 'weight');
  const wristbandLogs = vitalLogs.filter((v) => v.kind === 'wristband');
  const calorieLogs = vitalLogs.filter((v) => v.kind === 'calories');
  const latestBp = bpLogs[0];
  const latestWeight = weightLogs[0];
  const latestWristband = wristbandLogs[0];
  const completedChecklist = checklistItems.filter((c) => c.completed).length;
  const upcomingApts = appointments.filter((a) => !a.completed).length;

  drawSectionHeading('1. Executive Health Summary');
  drawKeyValueRow(
    'Latest Blood Pressure',
    latestBp
      ? `${latestBp.systolic}/${latestBp.diastolic} mmHg${latestBp.pulse ? ` (${latestBp.pulse} bpm)` : ''} — ${classifyBpText(latestBp.systolic, latestBp.diastolic)}`
      : 'No BP reading logged yet'
  );
  y += 5.2;
  drawKeyValueRow(
    'Latest Maternal Weight',
    latestWeight?.weightKg ? `${latestWeight.weightKg} kg (logged ${latestWeight.recordedAt})` : 'No weight log yet'
  );
  y += 5.2;
  drawKeyValueRow(
    'Latest Wristband Biometrics',
    latestWristband
      ? `Glucose ${latestWristband.glucoseMgDl ?? '—'} mg/dL · SpO2 ${latestWristband.spo2Pct ?? '—'}% · Iron: ${latestWristband.ironStatus || '—'}`
      : 'No wristband snapshot synced yet'
  );
  y += 5.2;
  drawKeyValueRow(
    'Fetal Kick Tracking',
    kickSessions.length > 0
      ? `${kickSessions.length} sessions recorded (Latest: ${kickSessions[0].kickCount} kicks in ${formatDuration(kickSessions[0].durationSeconds)})`
      : 'No kick sessions recorded yet'
  );
  y += 5.2;
  drawKeyValueRow(
    'Birth Checklist & Care Activity',
    `${completedChecklist} of ${checklistItems.length} bag/document items completed · ${upcomingApts} upcoming appointments · ${symptomLogs.length} symptom/check-in logs`
  );
  y += 6;

  // Section 2: Appointment Schedule
  drawSectionHeading('2. Prenatal Appointment Schedule', `${appointments.length} total`);
  if (appointments.length === 0) {
    drawWrappedText('No prenatal appointments or milestones have been scheduled yet.', 9, MUTED);
  } else {
    for (const apt of appointments) {
      ensureSpace(11);
      const statusLabel = apt.completed ? '[Completed]' : '[Upcoming]';
      const line1 = `${apt.dateISO}${apt.timeLabel ? ` at ${apt.timeLabel}` : ''} · ${apt.category} — ${apt.title} ${statusLabel}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...DARK);
      const titleLines = doc.splitTextToSize(line1, contentWidth) as string[];
      for (const l of titleLines) {
        ensureSpace(5);
        doc.text(l, margin, y);
        y += 4.5;
      }
      const metaParts = [
        apt.doctorName ? `Provider: ${apt.doctorName}` : '',
        apt.location ? `Facility: ${apt.location}` : '',
        apt.notes ? `Notes: ${apt.notes}` : '',
      ].filter(Boolean);
      if (metaParts.length > 0) {
        drawWrappedText(metaParts.join(' · '), 8.5, MUTED, 3);
      }
      y += 1.2;
    }
  }

  // Section 3: Vital Logs (BP, Weight, Wristband, Calories)
  drawSectionHeading('3. Recorded Vital & Nutrition Logs', `${vitalLogs.length} entries`);
  if (vitalLogs.length === 0) {
    drawWrappedText('No blood pressure, weight, wristband, or calorie scan entries recorded yet.', 9, MUTED);
  } else {
    if (bpLogs.length > 0) {
      drawWrappedText('Blood Pressure Readings:', 9.5, ROSE);
      for (const b of bpLogs.slice(0, 15)) {
        drawWrappedText(
          `• ${b.recordedAt}: ${b.systolic}/${b.diastolic} mmHg${b.pulse ? ` · Pulse ${b.pulse} bpm` : ''} (${classifyBpText(b.systolic, b.diastolic)})`,
          8.8,
          DARK,
          3
        );
      }
      y += 1.5;
    }
    if (weightLogs.length > 0) {
      drawWrappedText('Maternal Weight Logs:', 9.5, ROSE);
      for (const w of weightLogs.slice(0, 15)) {
        drawWrappedText(`• ${w.recordedAt}: ${w.weightKg} kg`, 8.8, DARK, 3);
      }
      y += 1.5;
    }
    if (wristbandLogs.length > 0) {
      drawWrappedText('Wristband Blood Sugar & Nutrient Snapshots:', 9.5, ROSE);
      for (const wb of wristbandLogs.slice(0, 12)) {
        drawWrappedText(
          `• ${wb.recordedAt}: Glucose ${wb.glucoseMgDl ?? '—'} mg/dL · SpO2 ${wb.spo2Pct ?? '—'}% · Iron: ${wb.ironStatus || '—'} · Calcium ${wb.calciumMg ?? '—'} mg · Folate ${wb.folateMcg ?? '—'} mcg`,
          8.8,
          DARK,
          3
        );
      }
      y += 1.5;
    }
    if (calorieLogs.length > 0) {
      drawWrappedText('Calorie & Nutrient Scans:', 9.5, ROSE);
      for (const c of calorieLogs.slice(0, 12)) {
        drawWrappedText(
          `• ${c.recordedAt}: ${c.mealLabel || 'Meal'} — ${c.caloriesKcal ?? 0} kcal${c.notes ? ` (${c.notes})` : ''}`,
          8.8,
          DARK,
          3
        );
      }
    }
  }

  // Section 4: Fetal Kick Sessions & Symptom Check-ins
  drawSectionHeading(
    '4. Fetal Movement & Symptom Check-Ins',
    `${kickSessions.length} kick sessions · ${symptomLogs.length} symptom/check-in logs`
  );
  if (kickSessions.length > 0) {
    drawWrappedText('Fetal Kick Sessions:', 9.5, ROSE);
    for (const k of kickSessions.slice(0, 12)) {
      drawWrappedText(
        `• ${k.recordedAt}: ${k.kickCount} movements in ${formatDuration(k.durationSeconds)}${k.notes ? ` — ${k.notes}` : ''}`,
        8.8,
        DARK,
        3
      );
    }
    y += 1.5;
  }
  if (symptomLogs.length > 0) {
    drawWrappedText('Symptom Logs & Daily Check-Ins:', 9.5, ROSE);
    for (const s of symptomLogs.slice(0, 15)) {
      const heading =
        s.kind === 'checkin'
          ? `Check-In (${s.mood || 'Logged'})`
          : `Symptoms: ${s.symptoms?.join(', ') || 'Note'} [${s.severity || 'Logged'}]`;
      drawWrappedText(
        `• ${s.recordedAt}: ${heading}${s.triageLevel ? ` · ${s.triageLevel}` : ''}${s.notes ? ` — ${s.notes}` : ''}`,
        8.8,
        DARK,
        3
      );
    }
  }
  if (kickSessions.length === 0 && symptomLogs.length === 0) {
    drawWrappedText('No kick counts or symptom check-ins logged yet.', 9, MUTED);
  }

  // Section 5: Care Team & Clinical Documents
  drawSectionHeading('5. Care Team & Clinical Documents Index');
  if (doctors.length > 0) {
    drawWrappedText('Saved Healthcare Providers:', 9.5, ROSE);
    for (const d of doctors) {
      drawWrappedText(
        `• ${d.name} (${d.specialty})${d.facility ? ` · ${d.facility}` : ''} · Tel: ${d.phone}${d.emergencyPhone ? ` · Emergency: ${d.emergencyPhone}` : ''} · Visits: ${d.visitCount}${d.lastVisitDate ? ` (Last: ${d.lastVisitDate})` : ''}`,
        8.8,
        DARK,
        3
      );
    }
    y += 1.5;
  } else {
    drawWrappedText('No care team providers added yet.', 9, MUTED);
  }

  if (documents.length > 0) {
    drawWrappedText('Uploaded Visit PDFs & Prenatal Test Files:', 9.5, ROSE);
    for (const docItem of documents) {
      drawWrappedText(
        `• [${docItem.docType === 'visit_pdf' ? 'Visit PDF' : 'Prenatal Test'}] ${docItem.title} (${docItem.fileName}) · Status: ${docItem.status}${docItem.visitDate ? ` · Date: ${docItem.visitDate}` : ''}${docItem.clinicName ? ` · Clinic: ${docItem.clinicName}` : ''}`,
        8.8,
        DARK,
        3
      );
    }
  }

  // Section 6: Birth Preparedness Checklist
  drawSectionHeading('6. Birth Preparedness Checklist', `${completedChecklist}/${checklistItems.length} ready`);
  for (const item of checklistItems) {
    drawWrappedText(
      `${item.completed ? '[x]' : '[ ]'} [${item.category}] ${item.title}`,
      8.8,
      item.completed ? MUTED : DARK,
      2
    );
  }

  // Add page footers to every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      'Matcare Maternal Health Record · Supportive tracking report — share with your licensed obstetric clinician.',
      margin,
      pageHeight - 8.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, { align: 'right' });
  }

  const fileDate = new Date().toISOString().slice(0, 10);
  const fileName = `Matcare-Health-Report-${fileDate}.pdf`;
  doc.save(fileName);
  return fileName;
}
