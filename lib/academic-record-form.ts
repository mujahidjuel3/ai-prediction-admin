const DATABASE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface EnrollmentRecord {
  id: string;
  student: { id: string; studentNumber: string; name: string };
  offering: { section: string; course: { code: string; name: string }; term: { id: string; code: string; label?: string } };
}

export interface RecordChoice {
  value: string;
  label: string;
}

export function isDatabaseUuid(value: string): boolean {
  return DATABASE_UUID.test(value);
}

export function enrollmentChoices(rows: readonly EnrollmentRecord[]): RecordChoice[] {
  return rows.flatMap((row) => isDatabaseUuid(row.id)
    ? [{ value: row.id, label: `${row.student.studentNumber} · ${row.student.name} · ${row.offering.course.code} ${row.offering.section} · ${row.offering.term.code}` }]
    : []);
}

export function studentChoices(rows: readonly EnrollmentRecord[]): RecordChoice[] {
  const choices = new Map<string, string>();
  for (const row of rows) {
    if (isDatabaseUuid(row.student.id) && !choices.has(row.student.id)) {
      choices.set(row.student.id, `${row.student.studentNumber} · ${row.student.name}`);
    }
  }
  return [...choices].map(([value, label]) => ({ value, label }));
}

export function termChoices(rows: readonly EnrollmentRecord[]): RecordChoice[] {
  const choices = new Map<string, string>();
  for (const row of rows) {
    if (isDatabaseUuid(row.offering.term.id) && !choices.has(row.offering.term.id)) {
      choices.set(row.offering.term.id, row.offering.term.label ? `${row.offering.term.code} · ${row.offering.term.label}` : row.offering.term.code);
    }
  }
  return [...choices].map(([value, label]) => ({ value, label }));
}

export function courseResultRequest(input: { enrollmentId: string; letterGrade: string; gradePoint: string; percentage: string; confirmReplace: boolean }) {
  if (!isDatabaseUuid(input.enrollmentId)) {
    return { ok: false as const, error: "Select an enrollment. A student number or label cannot be submitted as the enrollment id." };
  }
  return {
    ok: true as const,
    body: {
      enrollmentId: input.enrollmentId,
      letterGrade: input.letterGrade.trim() || undefined,
      gradePoint: input.gradePoint === "" ? undefined : Number(input.gradePoint),
      percentage: input.percentage === "" ? undefined : Number(input.percentage),
      confirmReplace: input.confirmReplace,
    },
  };
}

export function summaryRequest(input: { studentId: string; termId: string; gpa: string; cgpa: string; confirmReplace: boolean }) {
  if (!isDatabaseUuid(input.studentId) || !isDatabaseUuid(input.termId)) {
    return { ok: false as const, error: "Select a student and a term. Their database ids are required." };
  }
  return {
    ok: true as const,
    body: {
      studentId: input.studentId,
      termId: input.termId,
      gpa: input.gpa === "" ? undefined : Number(input.gpa),
      cgpa: input.cgpa === "" ? undefined : Number(input.cgpa),
      confirmReplace: input.confirmReplace,
    },
  };
}
