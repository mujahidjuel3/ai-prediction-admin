"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { apiGet, apiRequest } from "@/lib/api";
import { RiskEmailPanel, riskEmailGateReasons, riskEmailResultMessage, type RiskEmailPreviewView } from "@/components/students/risk-email-panel";
import { CandidatePredictionPanel } from "@/components/predictions/candidate-prediction-panel";
import { MlStudentSection } from "@/components/predictions/ml-status-card";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

interface NamedTerm { code?: string; label: string }
interface Profile {
  id: string;
  userId: string | null;
  studentNumber: string;
  name: string;
  email: string | null;
  enrollmentYear: number;
  status: string;
  department: { code: string; name: string };
  enrollments: { id: string; status: string; offering: { section: string; course: { code: string; name: string }; term: NamedTerm } }[];
  summaries: { id: string; gpa: string | null; cgpa: string | null; cgpaBlockReason: string | null; attendancePercent: string | null; assessmentAverage: string | null; calculatedAt: string; calculationVersion: string; term?: NamedTerm | null }[];
  courseResults: { id: string; percentage: string | null; letterGrade: string | null; gradePoint: string | null; credits: string; status: string; incompleteReason: string | null; calculationVersion: string; course: { code: string; name: string }; term: NamedTerm }[];
  attendance: { id: string; sessionDate: string; status: string; offering: { course: { code: string; name: string }; term: NamedTerm } }[];
  scores: { id: string; score: string | null; assessment: { name: string; kind: string; maxScore: string; offering: { course: { code: string; name: string }; term: NamedTerm } } }[];
  predictions: { id: string; riskLevel: string; probability: string | null; generatedAt: string; modelVersion: { version: string; targetDefinition: string } }[];
  alerts: { id: string; category: string; severity: string; reason: string; recommendation: string | null; status: string; createdAt: string }[];
  academicFacts?: {
    attendance: { recordedSessions: number; presentOrLate: number | null; absent: number | null; excused: number | null; attendancePercent: number | null };
    assessment: { recordedScores: number; ungradedScores: number; meanPercent: number | null };
  };
}

function recorded(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "No records available";
  return String(value);
}

function isDemoVersion(version: string): boolean {
  return version.toUpperCase().includes("DEMO");
}

interface RiskPayload {
  analysis: {
    engine: string;
    classification: string | null;
    analyzedAt: string;
    thresholdApproval: string;
    attendanceDenominator: string;
    assessmentAverage: number | null;
    gpa: number | null;
    cgpa: number | null;
    reasons: { ruleId: string; classification: string; summary: string }[];
    notes: string[];
    courseWeaknesses: { courseCode: string; courseName: string; reason: string }[];
    completeness: Record<string, string>;
    attendance: { percent: number | null; present: number; late: number; absent: number; excused: number };
  };
  alerts: { id: string; category: string; status: string; createdAt: string; reason: string; termId?: string }[];
}

interface RiskEmailPreview extends RiskEmailPreviewView {
  attendance: RiskPayload["analysis"]["attendance"];
  previewHash: string | null;
  emailSent: boolean;
}

interface RiskEmailSendResult {
  notificationId: string;
  duplicate: boolean;
  emailSent: boolean;
  emailDelivery: { status: string; attemptCount: number; providerMessageId: string | null; lastErrorCode: string | null; acceptedAt: string | null } | null;
}

function isSyntheticPrediction(prediction: Profile["predictions"][number]): boolean {
  const label = `${prediction.modelVersion.version} ${prediction.modelVersion.targetDefinition}`;
  return /SYNTHETIC|DEMO/i.test(label);
}

export function StudentDetailView({ studentId }: { studentId: string }) {
  const [student, setStudent] = useState<Profile | null>(null);
  const [risk, setRisk] = useState<RiskPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailApplying, setEmailApplying] = useState(false);
  const [emailPreview, setEmailPreview] = useState<RiskEmailPreview | null>(null);
  const [emailError, setEmailError] = useState("");
  const [emailResult, setEmailResult] = useState("");
  const emailKey = useRef<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiGet<Profile>(`/students/${encodeURIComponent(studentId)}`);
      setStudent(result.data);
      try {
        setRisk((await apiGet<RiskPayload>(`/academic-risk/students/${encodeURIComponent(studentId)}`)).data);
      } catch {
        setRisk(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load student.");
    } finally {
      setLoading(false);
    }
  }, [studentId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const actionableAlert = risk?.alerts.find((alert) => (alert.status === "OPEN" || alert.status === "ACKNOWLEDGED") && Boolean(alert.termId));
  const alertTermId = actionableAlert?.termId ?? "";
  const gateReasons = riskEmailGateReasons({
    thresholdApproval: risk?.analysis.thresholdApproval ?? null,
    classification: risk?.analysis.classification ?? null,
    hasActionableAlert: Boolean(actionableAlert),
    hasProfileEmail: Boolean(student?.email),
    hasLinkedAccount: Boolean(student?.userId),
  });
  const canOfferSend = gateReasons.length === 0;

  async function loadAlertEmail(termId: string, recipientEmail?: string) {
    emailKey.current = crypto.randomUUID();
    setEmailError("");
    setEmailResult("");
    setEmailLoading(true);
    try {
      const query = new URLSearchParams({ termId });
      if (recipientEmail) query.set("recipientEmail", recipientEmail);
      setEmailPreview((await apiGet<RiskEmailPreview>(`/academic-risk/students/${encodeURIComponent(studentId)}/email-preview?${query.toString()}`)).data);
    } catch (cause) {
      setEmailError(cause instanceof Error ? cause.message : "Unable to preview the risk alert email.");
    } finally {
      setEmailLoading(false);
    }
  }

  async function openAlertEmail(termId: string) {
    setEmailOpen(true);
    setEmailPreview(null);
    await loadAlertEmail(termId);
  }

  async function applyAlertRecipient(email: string) {
    if (!alertTermId) return;
    setEmailApplying(true);
    try {
      await loadAlertEmail(alertTermId, email);
    } finally {
      setEmailApplying(false);
    }
  }

  async function confirmAlertEmail() {
    if (!emailPreview?.canSend || !emailPreview.previewHash || !emailPreview.alertId || !alertTermId || emailSending) return;
    const idempotencyKey = emailKey.current ?? crypto.randomUUID();
    emailKey.current = idempotencyKey;
    setEmailSending(true);
    setEmailError("");
    setEmailResult("");
    try {
      const response = await apiRequest<RiskEmailSendResult>(`/academic-risk/students/${encodeURIComponent(studentId)}/send-alert-email`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ termId: alertTermId, alertId: emailPreview.alertId, confirm: true, previewHash: emailPreview.previewHash, recipientEmail: emailPreview.recipient }),
      });
      const delivery = response.data.emailDelivery;
      setEmailResult(riskEmailResultMessage({
        duplicate: response.data.duplicate,
        status: delivery?.status ?? null,
        lastErrorCode: delivery?.lastErrorCode ?? null,
      }));
    } catch (cause) {
      setEmailError(cause instanceof Error ? cause.message : "Unable to send the risk alert email.");
    } finally {
      setEmailSending(false);
    }
  }

  const predictions = (student?.predictions ?? []).filter((prediction) => !isSyntheticPrediction(prediction));
  const summaries = (student?.summaries ?? []).filter((summary) => !isDemoVersion(summary.calculationVersion));
  const courseResults = (student?.courseResults ?? []).filter((result) => !isDemoVersion(result.calculationVersion));
  const attendance = student?.academicFacts?.attendance;
  const assessment = student?.academicFacts?.assessment;

  return (
    <div className="space-y-5">
      <Link href="/students" className="text-sm font-medium text-primary">← Back to students</Link>
      {loading ? <LoadingState label="Loading database student profile" /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : !student ? <EmptyState title="Student not found" description="No matching student record was returned by the API." /> : (
        <>
          <PageHeader title={student.name} description={`${student.studentNumber} · ${student.department.code} ${student.department.name} · Enrolled ${student.enrollmentYear} · ${student.status.toLowerCase()}`} />
          <Card>
            <CardHeader>
              <CardTitle>Student information</CardTitle>
              <CardDescription>Stored profile fields. Missing contact details stay empty.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm leading-5 text-slate-700 sm:grid-cols-2">
              <p>Email: {student.email ?? "No records available"}</p>
              <p>Phone: No records available</p>
              <p>Department: {student.department.code} · {student.department.name}</p>
              <p>Student number: {student.studentNumber}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Enrollments</CardTitle>
              <CardDescription>Stored course enrollments.</CardDescription>
            </CardHeader>
            <CardContent>
              {student.enrollments.length ? (
                <ul className="divide-y divide-slate-100">
                  {student.enrollments.map((enrollment) => (
                    <li key={enrollment.id} className="flex flex-col gap-1 py-3 text-sm leading-5 sm:flex-row sm:justify-between">
                      <span>{enrollment.offering.course.code} · {enrollment.offering.course.name} · {enrollment.offering.term.label} · Section {enrollment.offering.section}</span>
                      <span className="text-slate-600">{enrollment.status.toLowerCase()}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="This student has no stored course enrollment records." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>GPA and CGPA</CardTitle>
              <CardDescription>Stored academic summaries only. Demo calculation versions are not shown as results.</CardDescription>
            </CardHeader>
            <CardContent>
              {summaries.length ? (
                <ul className="divide-y divide-slate-100">
                  {summaries.map((summary) => (
                    <li key={summary.id} className="py-3 text-sm leading-5 text-slate-700">
                      <p className="font-medium text-slate-900">{summary.term?.label ?? "Term not recorded"}</p>
                      <p>GPA {recorded(summary.gpa)}</p>
                      <p>CGPA {recorded(summary.cgpa)}{summary.cgpa == null && summary.cgpaBlockReason ? ` · ${summary.cgpaBlockReason}` : ""}</p>
                      <p>Stored attendance {summary.attendancePercent == null ? "No records available" : `${summary.attendancePercent}%`}</p>
                      <p>Stored assessment average {recorded(summary.assessmentAverage)}</p>
                      <p className="font-mono text-xs leading-4 text-slate-600">{summary.calculationVersion}</p>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No institutional GPA or CGPA summary is stored for this student." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Course results</CardTitle>
              <CardDescription>Stored course results. A blank grade is missing data, not a zero.</CardDescription>
            </CardHeader>
            <CardContent>
              {courseResults.length ? (
                <Table>
                  <THead><TR><TH>Course</TH><TH>Term</TH><TH>Percentage</TH><TH>Grade</TH><TH>Grade point</TH><TH>Credits</TH><TH>Status</TH></TR></THead>
                  <TBody>
                    {courseResults.map((result) => (
                      <TR key={result.id}>
                        <TD>{result.course.code} · {result.course.name}</TD>
                        <TD>{result.term.label}</TD>
                        <TD>{recorded(result.percentage)}</TD>
                        <TD>{recorded(result.letterGrade)}</TD>
                        <TD>{recorded(result.gradePoint)}</TD>
                        <TD>{recorded(result.credits)}</TD>
                        <TD>{result.status.toLowerCase()}{result.incompleteReason ? ` · ${result.incompleteReason}` : ""}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              ) : <EmptyState title="No records available" description="No institutional course result is stored for this student." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Attendance</CardTitle>
              <CardDescription>Counted from stored sessions. Present and late count as attended. This is not a prediction.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm leading-5 text-slate-700">
                Attendance percentage: {attendance && attendance.recordedSessions > 0 ? `${attendance.attendancePercent}%` : "No records available"}
                {attendance && attendance.recordedSessions > 0 ? ` · ${attendance.presentOrLate} present or late · ${attendance.absent} absent · ${attendance.excused} excused · ${attendance.recordedSessions} sessions` : ""}
              </p>
              {(student.attendance ?? []).length ? (
                <ul className="divide-y divide-slate-100">
                  {(student.attendance ?? []).map((session) => (
                    <li key={session.id} className="flex flex-col gap-1 py-2 text-sm leading-5 sm:flex-row sm:justify-between">
                      <span>{session.offering.course.code} · {session.offering.term.label} · {session.sessionDate.slice(0, 10)}</span>
                      <span className="text-slate-600">{session.status.toLowerCase()}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No attendance sessions are stored for this student." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Assessments</CardTitle>
              <CardDescription>Mean of recorded scores against each maximum. Ungraded scores are omitted and are not treated as zero.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm leading-5 text-slate-700">
                Assessment average: {assessment && assessment.recordedScores > 0 ? `${assessment.meanPercent}%` : "No records available"}
                {assessment && assessment.ungradedScores > 0 ? ` · ${assessment.ungradedScores} ungraded` : ""}
              </p>
              {(student.scores ?? []).length ? (
                <ul className="divide-y divide-slate-100">
                  {(student.scores ?? []).map((row) => (
                    <li key={row.id} className="flex flex-col gap-1 py-2 text-sm leading-5 sm:flex-row sm:justify-between">
                      <span>{row.assessment.offering.course.code} · {row.assessment.name} · {row.assessment.kind}</span>
                      <span className="text-slate-600">{row.score == null ? "No records available" : `${row.score} / ${row.assessment.maxScore}`}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No assessment scores are stored for this student." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Risk alerts</CardTitle>
              <CardDescription>Stored alerts and the reason recorded with each one. These are not a new model prediction.</CardDescription>
            </CardHeader>
            <CardContent>
              {(student.alerts ?? []).length ? (
                <ul className="divide-y divide-slate-100">
                  {(student.alerts ?? []).map((alert) => (
                    <li key={alert.id} className="py-3 text-sm leading-5 text-slate-700">
                      <p className="font-medium text-slate-900">{alert.category} · {alert.severity.toLowerCase()} · {alert.status.toLowerCase()}</p>
                      <p>{alert.reason}</p>
                      {alert.recommendation ? <p className="text-[13px] leading-5 text-slate-600">{alert.recommendation}</p> : null}
                      <p className="text-xs leading-4 text-slate-600">{new Date(alert.createdAt).toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No risk alerts are stored for this student." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Rule-Based Academic Risk Analysis</CardTitle>
              <CardDescription>Calculated from stored records. Proposed thresholds are pending admin approval. This is not an ML prediction.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-5 text-slate-700">
              {!risk ? <EmptyState title="No records available" description="Risk analysis could not be loaded for this student." /> : (
                <>
                  <p>Category: {risk.analysis.classification ?? "No records available"}</p>
                  <p>Attendance: {risk.analysis.attendance.percent == null ? "No records available" : `${risk.analysis.attendance.percent.toFixed(2)}% · present ${risk.analysis.attendance.present} · late ${risk.analysis.attendance.late} · absent ${risk.analysis.attendance.absent} · excused ${risk.analysis.attendance.excused}`}</p>
                  <p>Assessment average: {risk.analysis.assessmentAverage == null ? "No records available" : `${risk.analysis.assessmentAverage}%`}</p>
                  <p>GPA {recorded(risk.analysis.gpa)} · CGPA {recorded(risk.analysis.cgpa)}</p>
                  <p>Data completeness: {Object.entries(risk.analysis.completeness).map(([key, value]) => `${key} ${value}`).join(" · ")}</p>
                  <p className="text-xs leading-4 text-slate-600">Last analysis {new Date(risk.analysis.analyzedAt).toLocaleString()} · {risk.analysis.thresholdApproval.replaceAll("_", " ")}</p>
                  <p className="text-[13px] leading-5 text-slate-600">{risk.analysis.attendanceDenominator}</p>
                  {risk.analysis.reasons.length ? <ul className="list-disc space-y-1 pl-5">{risk.analysis.reasons.map((reason) => <li key={reason.ruleId}>{reason.classification} · {reason.ruleId}: {reason.summary}</li>)}</ul> : <p>No risk rule fired because the required records are missing or every available measure is in the proposed low band.</p>}
                  {risk.analysis.courseWeaknesses.length ? <div><p className="font-medium text-slate-900">Course-specific weaknesses</p><ul className="list-disc space-y-1 pl-5">{risk.analysis.courseWeaknesses.map((course) => <li key={`${course.courseCode}-${course.reason}`}>{course.courseCode} · {course.courseName}: {course.reason}</li>)}</ul></div> : null}
                  {risk.analysis.notes.map((note) => <p key={note}>{note}</p>)}
                  {risk.alerts.length ? <ul className="divide-y divide-slate-100">{risk.alerts.map((alert) => <li key={alert.id} className="py-2">{alert.category} · {alert.status} · {new Date(alert.createdAt).toLocaleString()}</li>)}</ul> : <p>No stored rule alert for the latest term.</p>}
                  <RiskEmailPanel
                    gateReasons={canOfferSend ? [] : gateReasons}
                    canOpenPreview={Boolean(actionableAlert) && risk.analysis.thresholdApproval === "approved"}
                    canOfferSend={canOfferSend}
                    open={emailOpen}
                    loading={emailLoading}
                    sending={emailSending}
                    error={emailError}
                    preview={emailPreview ? {
                      canSend: emailPreview.canSend,
                      blockReasons: emailPreview.blockReasons,
                      studentName: emailPreview.studentName,
                      recipient: emailPreview.recipient,
                      recipientStatus: emailPreview.recipientStatus,
                      termLabel: emailPreview.termLabel,
                      classification: emailPreview.classification,
                      attendancePercent: emailPreview.attendance.percent,
                      assessmentAverage: emailPreview.assessmentAverage,
                      gpa: emailPreview.gpa,
                      cgpa: emailPreview.cgpa,
                      reasons: emailPreview.reasons,
                      subject: emailPreview.subject,
                      text: emailPreview.text,
                      alertId: emailPreview.alertId,
                      calculationVersion: emailPreview.calculationVersion,
                    } : null}
                    result={emailResult}
                    onOpen={() => void openAlertEmail(alertTermId)}
                    onClose={() => { if (!emailSending) setEmailOpen(false); }}
                    onConfirm={() => void confirmAlertEmail()}
                    onApplyRecipient={(email) => void applyAlertRecipient(email)}
                    applyingRecipient={emailApplying}
                  />
                </>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>AI/ML Prediction</CardTitle>
              <CardDescription>An AI/ML estimate of past course failure. It is pending validation and is not shown to the student.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <CandidatePredictionPanel studentId={studentId} embedded />
              <MlStudentSection studentId={studentId} />
              <p className="mt-3 text-sm text-slate-700"><a className="underline" href={`/academic-records?studentId=${encodeURIComponent(student.studentNumber)}`}>Edit authorized academic records for this student</a></p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Stored model outputs</CardTitle>
              <CardDescription>Institutional prediction rows already in the database. Synthetic outputs are hidden. This page does not generate a prediction.</CardDescription>
            </CardHeader>
            <CardContent>
              {predictions.length ? (
                <ul className="divide-y divide-slate-100">
                  {predictions.map((prediction) => (
                    <li key={prediction.id} className="py-3 text-sm leading-5 text-slate-700">
                      {prediction.riskLevel} · {prediction.modelVersion.version} · {prediction.modelVersion.targetDefinition} · {prediction.probability == null ? "No records available" : prediction.probability} · {new Date(prediction.generatedAt).toLocaleString()}
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No validated prediction is stored for this student." />}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
