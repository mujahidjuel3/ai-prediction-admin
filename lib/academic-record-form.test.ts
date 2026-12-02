import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { courseResultRequest, enrollmentChoices, studentChoices, summaryRequest, termChoices, type EnrollmentRecord } from "./academic-record-form.ts";

const enrollmentId = "6f1e8c2a-7b34-4d5e-8f90-1a2b3c4d5e6f";
const studentId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const termId = "11111111-2222-4333-8444-555555555555";

const row: EnrollmentRecord = {
  id: enrollmentId,
  student: { id: studentId, studentNumber: "IST-2020-001", name: "Amina Rahman" },
  offering: { section: "A", course: { code: "CSE110", name: "Programming" }, term: { id: termId, code: "2020-1", label: "Spring 2020" } },
};

describe("academic record form mapping", () => {
  it("submits the enrollment UUID rather than the student number or list position", () => {
    const [choice] = enrollmentChoices([row]);
    assert.equal(choice.value, enrollmentId);
    assert.notEqual(choice.value, row.student.studentNumber);
    assert.notEqual(choice.value, "0");
    const request = courseResultRequest({ enrollmentId: choice.value, letterGrade: "B", gradePoint: "3", percentage: "", confirmReplace: false });
    assert.equal(request.ok, true);
    if (request.ok) assert.equal(request.body.enrollmentId, enrollmentId);
  });

  it("maps student and term selects to their database UUIDs", () => {
    assert.deepEqual(studentChoices([row]), [{ value: studentId, label: "IST-2020-001 · Amina Rahman" }]);
    assert.deepEqual(termChoices([row]), [{ value: termId, label: "2020-1 · Spring 2020" }]);
    const request = summaryRequest({ studentId, termId, gpa: "3.25", cgpa: "", confirmReplace: false });
    assert.equal(request.ok, true);
    if (request.ok) {
      assert.equal(request.body.studentId, studentId);
      assert.equal(request.body.termId, termId);
    }
  });

  it("keeps the selected UUID when the same enrollment is chosen again", () => {
    const choices = enrollmentChoices([row, { ...row, id: "99999999-8888-4777-8666-555555555555", offering: { ...row.offering, section: "B" } }]);
    const selected = choices[1].value;
    const again = enrollmentChoices([row, { ...row, id: selected, offering: { ...row.offering, section: "B" } }]).find((choice) => choice.value === selected);
    assert.equal(again?.value, selected);
  });

  it("rejects a missing, numeric, or student-number enrollment id before a request body is accepted", () => {
    for (const enrollmentId of ["", "1", "IST-2020-001", "not-a-uuid"]) {
      const request = courseResultRequest({ enrollmentId, letterGrade: "F", gradePoint: "0", percentage: "40", confirmReplace: false });
      assert.equal(request.ok, false);
    }
  });

  it("builds a course result body from a valid enrollment UUID", () => {
    const request = courseResultRequest({ enrollmentId, letterGrade: " A ", gradePoint: "3.5", percentage: "80", confirmReplace: true });
    assert.deepEqual(request, {
      ok: true,
      body: { enrollmentId, letterGrade: "A", gradePoint: 3.5, percentage: 80, confirmReplace: true },
    });
  });

  it("does not replace a calculated summary id with a label", () => {
    const request = summaryRequest({ studentId: "Amina Rahman", termId, gpa: "3", cgpa: "3", confirmReplace: false });
    assert.equal(request.ok, false);
  });
});
