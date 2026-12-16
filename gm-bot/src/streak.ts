export interface GmRecord {
  streak: number;
  best: number;
  /** UTC day (YYYY-MM-DD) of the most recent counted gm */
  last: string;
  total: number;
}

const GM_RE = /^(gm+|good\s+morning)\b/i;

export function isGm(content: string): boolean {
  return GM_RE.test(content.trim());
}

export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function previousDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return utcDay(date.getTime());
}

/** Returns null when the user already said gm on `today`. */
export function applyGm(prev: GmRecord | null, today: string): GmRecord | null {
  if (!prev) return { streak: 1, best: 1, last: today, total: 1 };
  if (prev.last === today) return null;
  const streak = prev.last === previousDay(today) ? prev.streak + 1 : 1;
  return {
    streak,
    best: Math.max(prev.best, streak),
    last: today,
    total: prev.total + 1,
  };
}
