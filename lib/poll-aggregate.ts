import {
  scaleSpec,
  scaleValues,
  type SignupField,
  type SignupFieldType,
  type StoredResponse,
} from "./event-signup-forms";

/**
 * Per-question tallies for multi-question polls.
 *
 * Deliberately isomorphic (no "server-only"): the portal responses page, the
 * results email, and the public poll action all aggregate the same way — but
 * ONLY publicAggregates() output may be sent to the public. Text answers stay
 * in `texts` and never cross that boundary.
 */

export type QuestionAggregate = {
  id: string;
  label: string;
  type: SignupFieldType;
  /** How many submissions answered this question at all. */
  answered: number;
  /** select / checkboxes: schema options + any orphan labels found in stored
   *  responses (renamed/deleted options still count). scale: one bucket per
   *  value min..max. */
  options?: { label: string; count: number }[];
  /** scale only, 1 decimal. */
  average?: number;
  /** text / textarea answers, in submission order. NEVER sent to the public. */
  texts?: string[];
};

/**
 * Tallies every question against every submission's responses snapshot.
 * Questions drive the output (schema order); answers to questions that were
 * since renamed keep counting via their stored option labels.
 */
export function aggregateResponses(
  questions: SignupField[],
  submissions: StoredResponse[][],
): QuestionAggregate[] {
  return questions.map((q) => {
    const answers = submissions
      .map((rs) => rs.find((r) => r.id === q.id))
      .filter((r): r is StoredResponse => r !== undefined);

    if (q.type === "select" || q.type === "checkboxes") {
      const counts = new Map<string, number>();
      for (const label of q.options ?? []) counts.set(label, 0);
      for (const a of answers) {
        const values = Array.isArray(a.value) ? a.value : [a.value];
        for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      return {
        id: q.id,
        label: q.label,
        type: q.type,
        answered: answers.length,
        options: [...counts.entries()].map(([label, count]) => ({ label, count })),
      };
    }

    if (q.type === "scale") {
      const counts = new Map<number, number>();
      for (const n of scaleValues(q)) counts.set(n, 0);
      let sum = 0;
      let tallied = 0;
      const { min, max } = scaleSpec(q);
      for (const a of answers) {
        const n = Number(typeof a.value === "string" ? a.value : NaN);
        if (!Number.isInteger(n) || n < min || n > max) continue;
        counts.set(n, (counts.get(n) ?? 0) + 1);
        sum += n;
        tallied += 1;
      }
      return {
        id: q.id,
        label: q.label,
        type: q.type,
        answered: tallied,
        options: [...counts.entries()].map(([n, count]) => ({ label: String(n), count })),
        ...(tallied > 0 ? { average: Math.round((sum / tallied) * 10) / 10 } : {}),
      };
    }

    return {
      id: q.id,
      label: q.label,
      type: q.type,
      answered: answers.length,
      texts: answers
        .map((a) => (typeof a.value === "string" ? a.value : a.value.join(", ")))
        .filter((v) => v.length > 0),
    };
  });
}

/**
 * The public results payload: text questions are reduced to their answer
 * count (no content), choice/scale tallies pass through.
 */
export function publicAggregates(aggs: QuestionAggregate[]): QuestionAggregate[] {
  return aggs.map((a) => {
    if (a.texts) {
      const { texts: _texts, ...rest } = a;
      return rest;
    }
    return a;
  });
}
