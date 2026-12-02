"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { useEffect, useState, type FormEvent } from "react";

interface Completeness {
  totalStudents: number;
  studentsWithAcademicRecords: number;
  missingSemesterEnrollment: number;
  missingAttendance: number;
  missingAssessments: number;
  missingCourseResults: number;
  missingGpaOrCgpa: number;
  termsWithInstitutionalResults: number;
  demoCourseResultsExcluded: number;
  outcomeLabels: Record<string, string>;
  trainingBlocked: boolean;
  note: string;
}
interface EnrollmentRow {
  id: string;
  status: string;
  student: { studentNumber: string; name: string };
  offering: { section: string; course: { code: string; name: string }; term: { code: string } };
  courseResult: { letterGrade: string | null; calculationVersion: string } | null;
}
interface ImportJob { id: string; status: string; totalRows: number; validRows: number; errorCount: number; createdAt: string; committedAt: string | null }
interface AuditRow { id: string; action: string; entityType: string; createdAt: string }

const counts: Array<[keyof Completeness, string]> = [
  ["totalStudents", "Total students"],
  ["studentsWithAcademicRecords", "Students with course results"],
  ["missingSemesterEnrollment", "Missing semester enrollment"],
  ["missingAttendance", "Missing attendance"],
  ["missingAssessments", "Missing assessments"],
  ["missingCourseResults", "Missing course results"],
  ["missingGpaOrCgpa", "Missing GPA or CGPA"],
];

export function AcademicDataManager() {
  const [report, setReport] = useState<Completeness | null>(null);
  const [rows, setRows] = useState<EnrollmentRow[]>([]);
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState({ enrollmentId: "", letterGrade: "", gradePoint: "", percentage: "", confirmReplace: false });
  const [summary, setSummary] = useState({ studentId: "", termId: "", gpa: "", cgpa: "", confirmReplace: false });

  async function load(search = query, enrollmentStatus = status) {
    setError("");
    const params = new URLSearchParams({ page: "1", pageSize: "20" });
    if (search.trim()) params.set("q", search.trim());
    if (enrollmentStatus) params.set("status", enrollmentStatus);
    const [completeness, enrollments, imports, history] = await Promise.all([
      apiGet<Completeness>("/academic-records/completeness"),
      apiGet<EnrollmentRow[]>(`/academic-records/enrollments?${params.toString()}`),
      apiGet<ImportJob[]>("/imports/jobs"),
      apiGet<AuditRow[]>("/academic-records/audit"),
    ]);
    setReport(completeness.data);
    setRows(enrollments.data);
    setJobs(imports.data);
    setAudit(history.data);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const studentId = new URLSearchParams(window.location.search).get("studentId") ?? "";
      if (studentId) setQuery(studentId);
      void load(studentId, "").catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Academic data could not be loaded."));
    }, 0);
    return () => window.clearTimeout(timer);
    // Initial read of the current URL and academic records.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function downloadTemplate() {
    const response = await apiGet<{ filename: string; csv: string }>("/imports/academic-records/template");
    const blob = new Blob([response.data.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = response.data.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function changeStatus(id: string, next: string) {
    setError("");
    try {
      await apiPatch(`/academic-records/enrollments/${id}`, { status: next });
      setMessage("Enrollment continuation status was saved.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enrollment was not changed.");
    }
  }

  async function saveResult(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await apiPost("/academic-records/course-results", {
        enrollmentId: result.enrollmentId,
        letterGrade: result.letterGrade || undefined,
        gradePoint: result.gradePoint === "" ? undefined : Number(result.gradePoint),
        percentage: result.percentage === "" ? undefined : Number(result.percentage),
        confirmReplace: result.confirmReplace,
      });
      setMessage("The recorded course result was saved. No missing value was invented.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Course result was not saved.");
    }
  }

  async function saveSummary(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await apiPost("/academic-records/summaries", {
        studentId: summary.studentId,
        termId: summary.termId,
        gpa: summary.gpa === "" ? undefined : Number(summary.gpa),
        cgpa: summary.cgpa === "" ? undefined : Number(summary.cgpa),
        confirmReplace: summary.confirmReplace,
      });
      setMessage("The recorded GPA or CGPA was saved under MANUAL-ENTRY-v1.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "GPA record was not saved.");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Data completeness</CardTitle>
          <CardDescription>{report?.note ?? "Missing historical values stay blank."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {counts.map(([key, label]) => (
              <div key={key} className="rounded-md border border-slate-200 p-3">
                <p className="text-sm text-slate-600">{label}</p>
                <p className="text-2xl font-semibold text-slate-900">{report ? String(report[key]) : "—"}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-700">Terms with institutional results: {report?.termsWithInstitutionalResults ?? "—"}. DEMO course results excluded: {report?.demoCourseResultsExcluded ?? "—"}.</p>
          {report ? <ul className="space-y-1 text-sm text-slate-700">{Object.entries(report.outcomeLabels).map(([target, label]) => <li key={target}>{target}: {label}</li>)}</ul> : null}
          <p className="text-sm font-medium text-slate-900">{report?.trainingBlocked ? "ML training stays blocked until validated later-term labels exist. No probability is generated." : ""}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Semester enrollment and continuation</CardTitle>
          <CardDescription>Search by student name or student number. Changing status does not delete marks.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void load().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Search failed.")); }}>
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Student name or number" aria-label="Search enrollments" />
            <select className="h-10 rounded-md border border-slate-300 px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Enrollment status">
              <option value="">All statuses</option>
              <option value="ENROLLED">ENROLLED</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="WITHDRAWN">WITHDRAWN</option>
            </select>
            <Button type="submit" variant="secondary">Search</Button>
          </form>
          {rows.length ? (
            <ul className="divide-y divide-slate-100">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span>{row.student.studentNumber} · {row.student.name} · {row.offering.course.code} {row.offering.section} · {row.offering.term.code} · {row.courseResult?.letterGrade ?? "No result"}</span>
                  <select className="h-9 rounded-md border border-slate-300 px-2" value={row.status} aria-label={`Continuation for ${row.student.studentNumber}`} onChange={(event) => void changeStatus(row.id, event.target.value)}>
                    <option value="ENROLLED">ENROLLED</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="WITHDRAWN">WITHDRAWN</option>
                  </select>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No enrollment records match this search.</p>}
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Record a course result</CardTitle><CardDescription>An existing result is kept unless replacement is confirmed.</CardDescription></CardHeader>
          <CardContent>
            <form className="space-y-2" onSubmit={(event) => void saveResult(event)}>
              <Input value={result.enrollmentId} onChange={(event) => setResult({ ...result, enrollmentId: event.target.value })} placeholder="Enrollment ID" aria-label="Enrollment ID" required />
              <Input value={result.letterGrade} onChange={(event) => setResult({ ...result, letterGrade: event.target.value })} placeholder="Letter grade" aria-label="Letter grade" />
              <Input value={result.gradePoint} onChange={(event) => setResult({ ...result, gradePoint: event.target.value })} placeholder="Grade point" aria-label="Grade point" />
              <Input value={result.percentage} onChange={(event) => setResult({ ...result, percentage: event.target.value })} placeholder="Percentage" aria-label="Percentage" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={result.confirmReplace} onChange={(event) => setResult({ ...result, confirmReplace: event.target.checked })} />Confirm replacement of an existing result</label>
              <Button type="submit">Save course result</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Record GPA or CGPA</CardTitle><CardDescription>Stored separately as MANUAL-ENTRY-v1. Calculated summaries are not overwritten.</CardDescription></CardHeader>
          <CardContent>
            <form className="space-y-2" onSubmit={(event) => void saveSummary(event)}>
              <Input value={summary.studentId} onChange={(event) => setSummary({ ...summary, studentId: event.target.value })} placeholder="Student ID" aria-label="Student ID" required />
              <Input value={summary.termId} onChange={(event) => setSummary({ ...summary, termId: event.target.value })} placeholder="Term ID" aria-label="Term ID" required />
              <Input value={summary.gpa} onChange={(event) => setSummary({ ...summary, gpa: event.target.value })} placeholder="GPA" aria-label="GPA" />
              <Input value={summary.cgpa} onChange={(event) => setSummary({ ...summary, cgpa: event.target.value })} placeholder="CGPA" aria-label="CGPA" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={summary.confirmReplace} onChange={(event) => setSummary({ ...summary, confirmReplace: event.target.checked })} />Confirm replacement of the manual GPA record</label>
              <Button type="submit">Save GPA record</Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Import history</CardTitle>
          <CardDescription>Preview does not write academic rows. Commit creates only new attendance and score rows.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button type="button" variant="secondary" onClick={() => void downloadTemplate()}>Download CSV template</Button>
          {jobs.length ? <ul className="divide-y divide-slate-100 text-sm">{jobs.map((job) => <li key={job.id} className="py-2">{job.status} · {job.validRows}/{job.totalRows} valid · {job.errorCount} invalid · {new Date(job.createdAt).toLocaleString()}</li>)}</ul> : <p className="text-sm text-slate-600">No import jobs for this administrator.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Verification history</CardTitle><CardDescription>Academic changes recorded in the existing audit log.</CardDescription></CardHeader>
        <CardContent>
          {audit.length ? <ul className="divide-y divide-slate-100 text-sm">{audit.map((row) => <li key={row.id} className="py-2">{row.action} · {row.entityType} · {new Date(row.createdAt).toLocaleString()}</li>)}</ul> : <p className="text-sm text-slate-600">No academic record changes are recorded yet.</p>}
        </CardContent>
      </Card>
      {message ? <p className="text-sm text-slate-800">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
