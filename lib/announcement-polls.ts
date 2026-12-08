/**
 * Shared shape + validation for announcement poll questions.
 *
 * Deliberately isomorphic (no "server-only"), same doctrine as
 * event-signup-forms.ts: AnnouncementForm imports it for inline validation,
 * and the Server Action imports it to re-validate authoritatively, so there
 * is exactly one definition of what "valid" means.
 *
 * Storage:
 * - announcements.poll_questions   jsonb  SignupField[] (flat list)
 * - poll_submissions.responses     jsonb  StoredResponse[] — answers snapshot
 *   their question label at submit time.
 */

import { MAX_QUESTIONS, validateFieldItem } from "./event-signup-forms";

export const MIN_POLL_QUESTIONS = 1;

/**
 * Admin-save check of an untrusted poll question config. Runs on the RAW
 * value (before parseFieldList), because the parse silently drops exactly the
 * mistakes an admin needs to hear about. Returns a human-readable problem,
 * or null when clean.
 */
export function validatePollQuestionConfig(raw: unknown): string | null {
  if (!Array.isArray(raw) || raw.length < MIN_POLL_QUESTIONS) {
    return "Add at least one question.";
  }
  if (raw.length > MAX_QUESTIONS) {
    return `Keep it to ${MAX_QUESTIONS} questions or fewer.`;
  }
  for (const item of raw) {
    const problem = validateFieldItem(item);
    if (problem) return problem;
  }
  return null;
}
