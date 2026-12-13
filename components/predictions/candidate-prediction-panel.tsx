"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-state";
import { ApiError, apiGet } from "@/lib/api";
import {
  candidateStatusLabel,
  formatFeaturePercent,
  formatPredictedOutcome,
  formatProbabilityPercent,
  type CandidatePrediction,
} from "@/lib/candidate-prediction";
import { useApiList } from "@/lib/use-api-list";
import { useEffect, useState } from "react";

interface StudentOption {
  id: string;
  name: string;
  studentNumber: string;
}

const FALLBACK_DISCLAIMER =
  "This is an unvalidated retrospective course-failure classification. It is not a next-semester early-warning model, not production-ready, and not a guarantee.";

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
    return "Candidate predictions are limited to an administrator session. Sign in with an admin account and try again.";
  }
  return cause instanceof Error ? cause.message : "Unable to load the candidate prediction.";
}

function StudentSearch({ selectedId, onSelect }: { selectedId: string; onSelect: (studentId: string) => void }) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const { items, loading: studentsLoading, error: studentsError } = useApiList<StudentOption>(
    `/students?q=${encodeURIComponent(debouncedQuery)}&page=1&pageSize=20`,
    true,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="space-y-3">
      <Input
        id="candidate-student-search"
        label="Search students"
        placeholder="Name or student number"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {studentsLoading ? <LoadingState label="Loading students" /> : null}
      {studentsError ? <ErrorState description={studentsError} /> : null}
      {!studentsLoading && !studentsError && items.length === 0 ? (
        <EmptyState title="No matching students" description="Search by name or student number, then select a student." />
      ) : null}
      {items.length > 0 ? (
        <ul className="max-h-64 divide-y divide-slate-100 overflow-auto rounded-md border border-slate-200">
          {items.map((student) => (
            <li key={student.id}>
              <Button
                type="button"
                variant={student.id === selectedId ? "secondary" : "ghost"}
                className="h-auto w-full justify-start rounded-none px-3 py-2 text-left"
                onClick={() => onSelect(student.id)}
              >
                <span className="font-medium">{student.name}</span>
                <span className="text-slate-600"> · {student.studentNumber}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function CandidatePredictionPanel({ studentId }: { studentId?: string }) {
  const [pickedId, setPickedId] = useState("");
  const selectedId = studentId ?? pickedId;
  const [result, setResult] = useState<CandidatePrediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!selectedId) return;
    const requestedId = selectedId;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      setResult(null);
      void apiGet<CandidatePrediction>(`/academic-predictions/students/${encodeURIComponent(requestedId)}/candidate`)
        .then((response) => {
          if (response.data.studentId && response.data.studentId !== requestedId) {
            setError("The API returned a prediction for a different student. Nothing is displayed.");
            return;
          }
          setResult(response.data);
        })
        .catch((cause: unknown) => setError(errorMessage(cause)))
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedId, attempt]);

  const statusLabel = result ? candidateStatusLabel(result.modelStatus, result.validated) : "";
  const unvalidated = !result || result.validated !== true || result.modelStatus !== "validated";

  return (
    <Card className="space-y-4 p-4">
      <div className="space-y-2">
        <h2 className="text-lg font-semibold leading-6 text-slate-900">Candidate prediction</h2>
        <p className="text-sm leading-5 text-slate-700">
          Admin-only inference from the deployed candidate model. Results stay labeled unvalidated and are not shown to students.
        </p>
        <p className="inline-flex rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950">
          Candidate / Unvalidated — Demo Only
        </p>
      </div>

      {studentId ? null : <StudentSearch selectedId={selectedId} onSelect={setPickedId} />}

      {!selectedId ? (
        <EmptyState title="No student selected" description="Select a student to request the candidate prediction. No result is invented." />
      ) : null}
      {loading ? <LoadingState label="Loading candidate prediction" /> : null}
      {error ? <ErrorState description={error} onRetry={() => setAttempt((value) => value + 1)} /> : null}

      {result && !loading && !error ? (
        <div className="space-y-3 text-sm leading-5 text-slate-800">
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950" role="status">
            {statusLabel}. This retrospective course-failure model is not validated, not a next-semester early-warning model, and not a guarantee.
          </p>
          <p className="font-medium text-slate-900">{result.disclaimer || FALLBACK_DISCLAIMER}</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-600">Student</dt>
              <dd>{result.studentName ?? "No records available"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Student ID</dt>
              <dd className="break-all">{result.studentNumber ?? result.studentId}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Model status</dt>
              <dd>{result.modelStatus}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Model version</dt>
              <dd className="break-all">{result.modelVersion ?? "No validated model"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Prediction target</dt>
              <dd>{result.predictionTarget ?? "retrospective_course_failure"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Predicted outcome</dt>
              <dd>{formatPredictedOutcome(result.predictedOutcome)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Failure probability</dt>
              <dd>{unvalidated && result.modelStatus === "candidate_unavailable" ? "No records available" : formatProbabilityPercent(result.probability)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Attendance</dt>
              <dd>{formatFeaturePercent(result.features?.attendance_pct)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Assessment</dt>
              <dd>{formatFeaturePercent(result.features?.assessment_pct)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-600">Student-facing</dt>
              <dd>{result.studentFacing === true ? "enabled" : "disabled"}</dd>
            </div>
          </dl>
          {result.missingFeatures?.length ? (
            <p>Missing features: {result.missingFeatures.join(", ")}</p>
          ) : null}
          {result.explanation?.length ? (
            <ul className="list-disc space-y-1 pl-5 text-slate-700">
              {result.explanation.map((line) => <li key={line}>{line}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
