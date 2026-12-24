/**
 * Rules-based matching engine (M1) with explainable reasons (M3).
 * Pure function: runs identically in the Worker, in tests and (if needed) on
 * the client. Weights come from the industry config (C1) or defaults.
 *
 * @feature M1 M3 A9 S6
 */
import {
  DEFAULT_MATCH_WEIGHTS,
  runsOf,
  type ServiceRuns,
  INCOME_SERVICE_TYPES,
  LEVELS,
  type GoalType,
  type Level,
  type MatchWeights,
  type Mode,
  type ModePreference,
  type Schedule,
  type ServiceType,
  type Urgency,
} from './constants';

export interface MatchSeeker {
  goalType: GoalType;
  targetSkillIds: string[];
  level: Level;
  urgency: Urgency;
  preferredMode: ModePreference;
  availability: Schedule[];
}

export interface MatchService {
  id: string;
  serviceType: ServiceType;
  skillIds: string[];
  level: Level;
  mode: Mode;
  schedule: Schedule;
  seats: number | null;
  seatsTaken: number;
  providerRating: number | null;
  /** ADR-037: missing = the default for the type. */
  runs?: ServiceRuns | null;
}

export interface MatchResult {
  serviceId: string;
  /** 0-100 */
  score: number;
  reasons: string[];
}

/** How well each service type serves each goal (0-1). */
const GOAL_FIT: Record<GoalType, Partial<Record<ServiceType, number>>> = {
  job: { job_opening: 1, mock_interview: 0.9, career_coaching: 0.8, program: 0.8, training: 0.5, workshop: 0.4, mentoring: 0.6, freelance_project: 0.5, franchise: 0.2 },
  upskill: { training: 1, program: 0.9, workshop: 0.8, mentoring: 0.8, freelance_project: 0.3, mock_interview: 0.2, career_coaching: 0.3, job_opening: 0.2, franchise: 0.1 },
  switch: { program: 1, training: 0.9, mentoring: 0.8, workshop: 0.7, career_coaching: 0.7, freelance_project: 0.6, mock_interview: 0.5, job_opening: 0.5, franchise: 0.4 },
  freelance: { freelance_project: 1, mentoring: 0.5, training: 0.4, workshop: 0.4, program: 0.4, career_coaching: 0.3, mock_interview: 0.2, job_opening: 0.3, franchise: 0.5 },
  business: { franchise: 1, mentoring: 0.7, freelance_project: 0.6, program: 0.6, training: 0.5, workshop: 0.5, career_coaching: 0.4, job_opening: 0.1, mock_interview: 0.1 },
};

const SCHEDULE_WORDS: Record<Schedule, string> = {
  weekdays: 'Weekday',
  evenings: 'Evening',
  weekends: 'Weekend',
  flexible: 'Flexible',
};

/** Hard filters: a service that fails any of these is never suggested. */
export function passesHardFilters(seeker: MatchSeeker, s: MatchService): boolean {
  // ADR-036/037: only a one-time service fills up. A recurring service's seats are its batch size: it stays open and
  // the next people wait for the next batch.
  if (runsOf(s) === 'one_time' && s.seats !== null && s.seatsTaken >= s.seats) return false;
  if (seeker.preferredMode === 'online' && s.mode === 'in_person') return false;
  if (seeker.preferredMode === 'in_person' && s.mode === 'online') return false;
  return true;
}

export function scoreMatch(
  seeker: MatchSeeker,
  s: MatchService,
  skillNames: Record<string, string> = {},
  weightOverrides: Partial<MatchWeights> = {},
): MatchResult {
  const w = { ...DEFAULT_MATCH_WEIGHTS, ...weightOverrides };
  const reasons: string[] = [];

  const gaps = new Set(seeker.targetSkillIds);
  const covered = s.skillIds.filter((id) => gaps.has(id));
  const skillGap = gaps.size === 0 ? 0.5 : covered.length / gaps.size;
  if (covered.length > 0) {
    const names = covered.slice(0, 3).map((id) => skillNames[id] ?? id);
    reasons.push(
      `Covers ${joinWords(names)}${covered.length > 3 ? ` and ${covered.length - 3} more` : ''} from your skill gaps`,
    );
  }

  const goalFit = GOAL_FIT[seeker.goalType][s.serviceType] ?? 0.3;
  if (goalFit >= 0.9) reasons.push('Strong fit for your goal');

  const gapLevels = Math.abs(LEVELS.indexOf(seeker.level) - LEVELS.indexOf(s.level));
  const levelFit = gapLevels === 0 ? 1 : gapLevels === 1 ? 0.5 : 0;
  if (levelFit === 1) reasons.push(`Pitched at your level (${s.level})`);

  const income = INCOME_SERVICE_TYPES.includes(s.serviceType);
  const urgency = seeker.urgency === 'high' ? (income ? 1 : 0.3) : 0.6;
  if (seeker.urgency === 'high' && income) reasons.push('Brings income soon, matching your urgency');

  const scheduleFit =
    s.schedule === 'flexible' || seeker.availability.includes('flexible') || seeker.availability.includes(s.schedule)
      ? 1
      : 0.3;
  if (scheduleFit === 1 && s.schedule !== 'flexible') {
    reasons.push(`${SCHEDULE_WORDS[s.schedule]} schedule fits your availability`);
  }

  const providerQuality = s.providerRating === null ? 0.6 : Math.min(1, s.providerRating / 5);
  if (s.providerRating !== null && s.providerRating >= 4.7) {
    reasons.push(`Highly rated provider (${s.providerRating.toFixed(1)})`);
  }

  const total =
    w.skillGap * skillGap +
    w.goalFit * goalFit +
    w.levelFit * levelFit +
    w.urgency * urgency +
    w.scheduleFit * scheduleFit +
    w.providerQuality * providerQuality;
  const weightSum =
    w.skillGap + w.goalFit + w.levelFit + w.urgency + w.scheduleFit + w.providerQuality;

  return { serviceId: s.id, score: Math.round((total / weightSum) * 100), reasons };
}

/** Rank services for one seeker, best first. */
export function rankServices(
  seeker: MatchSeeker,
  services: MatchService[],
  skillNames: Record<string, string> = {},
  weights: Partial<MatchWeights> = {},
  limit = 10,
): MatchResult[] {
  return services
    .filter((s) => passesHardFilters(seeker, s))
    .map((s) => scoreMatch(seeker, s, skillNames, weights))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function joinWords(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
