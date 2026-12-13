export function canPreviewRiskEmail(input: {
  role: string | null | undefined;
  thresholdApproval: string | null | undefined;
  status: string;
  classification: string;
  termId?: string | null;
}): boolean {
  if (input.role !== "ADMIN") return false;
  if (input.thresholdApproval !== "approved") return false;
  if (input.status !== "OPEN" && input.status !== "ACKNOWLEDGED") return false;
  if (!input.termId) return false;
  return input.classification === "MEDIUM" || input.classification === "HIGH" || input.classification === "CRITICAL";
}
