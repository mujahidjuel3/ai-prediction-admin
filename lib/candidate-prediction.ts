export interface CandidatePrediction {
  modelStatus: string;
  modelVersion?: string | null;
  studentId: string;
  studentNumber?: string;
  studentName?: string;
  predictionTarget?: string;
  predictedOutcome?: string | null;
  probability?: number | null;
  confidence?: number | null;
  features?: {
    attendance_pct?: number | null;
    assessment_pct?: number | null;
  };
  explanation?: string[];
  disclaimer?: string;
  studentFacing?: boolean;
  validated?: boolean;
  missingFeatures?: string[];
}

export function formatProbabilityPercent(probability: number | null | undefined): string {
  if (typeof probability !== "number" || !Number.isFinite(probability)) return "No records available";
  const percent = probability * 100;
  const magnitude = Math.abs(percent);
  const digits = magnitude === 0 ? 0 : magnitude < 0.01 ? 4 : magnitude < 1 ? 3 : 2;
  return `${percent.toFixed(digits)}%`;
}

export function formatFeaturePercent(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "No records available";
  return `${value.toFixed(2)}%`;
}

export function formatPredictedOutcome(outcome: string | null | undefined): string {
  if (outcome === "0") return "Not flagged for course failure";
  if (outcome === "1") return "Flagged for course failure";
  if (outcome == null || outcome === "") return "Not available";
  return outcome;
}

export function candidateStatusLabel(status: string, validated: boolean | undefined): string {
  if (validated === true && status === "validated") return "Validated";
  if (status === "candidate_unavailable" || status === "insufficient_data") return "Pending validation";
  return "Experimental model";
}

const TARGET_LABELS: Record<string, string> = {
  retrospective_course_failure: "Past course failure",
  next_semester_course_failure: "Next-semester course failure",
  academic_performance_decline: "Academic performance",
  student_dropout_risk: "Continued enrollment",
  future_gpa: "Future GPA",
};

export function friendlyPredictionTarget(target: string | null | undefined): string {
  if (!target) return "Academic outcome";
  return TARGET_LABELS[target] ?? target.replaceAll("_", " ");
}
