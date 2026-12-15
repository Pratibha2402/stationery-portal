import { GradeRank } from '@/models';
import { config } from './config';

let cache: { at: number; map: Map<string, number> } | null = null;

async function rankMap(): Promise<Map<string, number>> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.map;
  const rows = await GradeRank.findAll();
  const map = new Map(rows.map((r) => [r.gradeCode.trim().toUpperCase(), r.rankNo]));
  cache = { at: Date.now(), map };
  return map;
}

export async function rankOf(grade: string | null | undefined): Promise<number | null> {
  if (!grade) return null;
  return (await rankMap()).get(grade.trim().toUpperCase()) ?? null;
}

/** Requester below the auto-approve grade (default F) needs HOD approval. Unknown grade => needs HOD. */
export async function needsHodApproval(requesterGrade: string | null): Promise<boolean> {
  const [r, cut] = await Promise.all([rankOf(requesterGrade), rankOf(config.autoApproveFromGrade())]);
  if (cut === null) throw new Error('AUTO_APPROVE_FROM_GRADE is not in GRADE_RANK');
  return r === null || r < cut;
}

/** A valid HOD holds the minimum HOD grade (default G) or above. */
export async function isHodGrade(grade: string | null): Promise<boolean> {
  const [r, min] = await Promise.all([rankOf(grade), rankOf(config.hodMinGrade())]);
  if (min === null) throw new Error('HOD_MIN_GRADE is not in GRADE_RANK');
  return r !== null && r >= min;
}
