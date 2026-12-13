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
  friendlyPredictionTarget,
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
  "This experimental model estimates past course failure from attendance and assessment results. It is pending validation, is not a next-semester forecast, and is not a guarantee.";

function errorMessage(cause: unknown): string {
  if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
    return "An administrator session is required to view this prediction.";
  }
  return cause instanceof Error ? cause.message : "The prediction could not be loaded.";
}

function StatusBadge({ label, validated }: { label: string; validated: boolean }) {
  const tone = validated
    ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
    : "bg-amber-50 text-amber-900 ring-amber-200";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {label}
    </span>
  );
}

function Metric({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={emphasis ? "mt-1 text-lg font-semibold leading-6 text-slate-900" : "mt-1 text-sm font-semibold leading-5 text-slate-900"}>{value}</dd>
    </div>
  );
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
        id="prediction-student-search"
        label="Search students"
        placeholder="Name or student number"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {studentsLoading ? <LoadingState label="Loading students" /> : null}
      {studentsError ? <ErrorState title="Students could not be loaded" description={studentsError} /> : null}
      {!studentsLoading && !studentsError && items.length === 0 ? (
        <EmptyState title="No matching students" description="Try another name or student number." />
      ) : null}
      {items.length > 0 ? (
        <ul className="max-h-64 divide-y divide-slate-100 overflow-auto rounded-md border border-slate-200">
          {items.map((student) => (
            <li key={student.id}>
              <Button
                type="button"
                variant={student.id === selectedId ? "secondary" : "ghost"}
                className="h-auto w-full justify-start rounded-none px-3 py-2.5 text-left"
                onClick={() => onSelect(student.id)}
              >
                <span className="font-medium">{student.name}</span>
                <span className="text-slate-500"> · {student.studentNumber}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function CandidatePredictionPanel({ studentId, embedded = false }: { studentId?: string; embedded?: boolean }) {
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
            setError("The response did not match the selected student, so nothing is shown.");
            return;
          }
          setResult(response.data);
        })
        .catch((cause: unknown) => setError(errorMessage(cause)))
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedId, attempt]);

  const validated = result?.validated === true && result.modelStatus === "validated";
  const statusLabel = result ? candidateStatusLabel(result.modelStatus, result.validated) : "Experimental model";
  const recordsMissing = result?.modelStatus === "candidate_unavailable";
  const body = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {embedded ? null : <h2 className="text-lg font-semibold leading-6 text-slate-900">AI/ML Prediction</h2>}
          <p className="max-w-2xl text-sm leading-5 text-slate-600">
            An estimate of past course failure from attendance and assessment results. It is pending validation and is not shown to students.
          </p>
        </div>
        <StatusBadge label={statusLabel} validated={validated} />
      </div>

      {studentId ? null : <StudentSearch selectedId={selectedId} onSelect={setPickedId} />}

      {!selectedId ? (
        <EmptyState title="Select a student" description="Choose a student to view a prediction. No score is created until the service returns one." />
      ) : null}
      {loading ? <LoadingState label="Loading prediction" /> : null}
      {error ? <ErrorState title="Prediction unavailable" description={error} onRetry={() => setAttempt((value) => value + 1)} /> : null}

      {result && !loading && !error ? (
        <div className="space-y-4">
          <p className="text-sm leading-5 text-slate-600">{result.disclaimer || FALLBACK_DISCLAIMER}</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Metric label="Student" value={result.studentName ?? "Not available"} />
            <Metric label="Student ID" value={result.studentNumber ?? result.studentId} />
            <Metric label="Question" value={friendlyPredictionTarget(result.predictionTarget)} />
            <Metric
              label="Estimated course-failure chance"
              value={recordsMissing ? "Not available" : formatProbabilityPercent(result.probability)}
              emphasis
            />
            <Metric label="Outcome" value={recordsMissing ? "Not available" : formatPredictedOutcome(result.predictedOutcome)} />
            <Metric label="Attendance" value={formatFeaturePercent(result.features?.attendance_pct)} />
            <Metric label="Assessment" value={formatFeaturePercent(result.features?.assessment_pct)} />
            <Metric label="Model version" value={result.modelVersion ?? "Not assigned"} />
            <Metric label="Shared with student" value={result.studentFacing === true ? "Yes" : "No"} />
          </dl>
          {result.missingFeatures?.length ? (
            <p className="text-sm leading-5 text-slate-600">
              Still needed: {result.missingFeatures.map((feature) => feature.replaceAll("_", " ")).join(", ")}.
            </p>
          ) : null}
          {result.explanation?.length ? (
            <ul className="space-y-1.5 text-sm leading-5 text-slate-700">
              {result.explanation.map((line) => (
                <li key={line} className="rounded-md bg-slate-50 px-3 py-2">{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  if (embedded) return body;
  return <Card className="p-4 sm:p-5">{body}</Card>;
}
