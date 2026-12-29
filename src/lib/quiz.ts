/**
 * SRO Whitewater safety quiz (v0.164). A trip requirement: every paddler on a whitewater trip passes
 * the quiz, or a trip leader waives it for them.
 *
 * There's one quiz, the one on the Split Rock site (an Apps Script web app with its own Sheet).
 * The planner just links to it, adding ?name= (so the name is filled in) and ?ref= (which trip and
 * paddler). When they finish, the quiz app writes their result straight into the planner's Sheet:
 *   - the trip's 'quiz' item for that paddler, and
 *   - a 'quizResult' item on their profile, so a pass counts on every trip they join.
 * Each holds { quizId, best, last, passed, tries }; "passed" uses the quiz's own pass mark.
 * Leaders waive it with a 'quizWaive' item for the paddler.
 */
import type { TripStore } from './store';
import { profileStore } from './profile';

export const QUIZ_APP = 'https://script.google.com/macros/s/AKfycbyLQDikM0WQsDGrtlCyN7jB3T9ik17fnLGPRUiYqSj3c0eWjWZXbcS3Qct35sY4vfce/exec';
export const QUIZ_ID = 'whitewater-safety';
export const QUIZ_PAGE = 'https://www.splitrockoutdoors.ca/handbook/the-quiz';
export const HANDBOOK = 'https://www.splitrockoutdoors.ca/handbook';

type Take = { score: number; possible: number; percent: number; passed: boolean; at: string };
export type QuizRecord = { quizId?: string; best?: Take; last?: Take; passed?: boolean; tries?: number };
export type QuizWaive = { by: string; at: string; note?: string };
export type QuizStatus = { state: 'passed' | 'waived' | 'tried' | 'none'; best?: Take; waive?: QuizWaive };

/** The quiz link for one paddler on one trip. */
export const quizLink = (tripId: string, person: { id: string; name: string; profileId?: string }) =>
  `${QUIZ_APP}?quiz=${QUIZ_ID}&name=${encodeURIComponent(person.name || '')}&ref=${encodeURIComponent([tripId, person.id, person.profileId || ''].filter(Boolean).join('.'))}`;

/** Where a paddler stands: a pass (on this trip or their profile), a leader's waiver, a try, or nothing yet. */
export function quizStatus(store: TripStore, personId: string, profileId?: string): QuizStatus {
  const here = store.get<QuizRecord>('quiz', personId);
  const prof = profileId ? profileStore().get<QuizRecord>('quizResult', profileId) : undefined;
  const recs = [here, prof].filter((r): r is QuizRecord => !!r && !!r.best);
  const best = recs.sort((a, b) => (b.best!.percent || 0) - (a.best!.percent || 0))[0]?.best;
  if (recs.some((r) => r.passed)) return { state: 'passed', best };
  const waive = store.get<QuizWaive>('quizWaive', personId);
  if (waive) return { state: 'waived', best, waive };
  return best ? { state: 'tried', best } : { state: 'none' };
}

/** Whether this trip needs the quiz: whitewater trips (not flatwater ones). */
export const quizNeeded = (meta: { paddling?: string } | undefined) => (meta?.paddling || '') !== 'Flat Water';
