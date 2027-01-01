export interface LabelCandidate {
  id: string;
  x: number;
  y: number;
}

const WIDTH = 66;
const HEIGHT = 38;

/**
 * Chooses which price tags to draw in full so none overlap; the others become dots.
 * Candidates come in priority order, so the best prices always get their tag.
 */
export function pickLabels(candidates: LabelCandidate[]): Set<string> {
  const placed: LabelCandidate[] = [];
  for (const c of candidates) {
    if (!placed.some((p) => Math.abs(p.x - c.x) < WIDTH && Math.abs(p.y - c.y) < HEIGHT)) placed.push(c);
  }
  return new Set(placed.map((p) => p.id));
}
