/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function normalizeStateId(raw?: string | null): string {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!clean) return '';
  if (
    clean === 'abuja' ||
    clean === 'fct' ||
    clean === 'fct_abuja' ||
    clean === 'abuja_fct' ||
    clean === 'federal_capital_territory'
  ) {
    return 'fct';
  }
  if (clean === 'can') return 'canada';
  return clean;
}

export function statesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeStateId(a);
  const nb = normalizeStateId(b);
  return Boolean(na && nb && na === nb);
}

// Non-overlapping residential coordinates for Canadian properties (away from Lake Ontario/river corridor and downtown POIs)
export const CANADA_PROPERTY_COORDS: Record<string, { x: number; y: number }> = {
  can_prop_toronto_bay: { x: 69, y: 54 },
  can_prop_vancouver_coal: { x: 28, y: 40 },
  can_prop_montreal_westmount: { x: 74, y: 21 },
  can_prop_calgary_foothills: { x: 40, y: 74 },
  can_prop_ottawa_rockcliffe: { x: 62, y: 20 },
  can_prop_banff_chalet: { x: 26, y: 21 },
};

export function getCanadaPropertyCoords(propId: string): { x: number; y: number } {
  return CANADA_PROPERTY_COORDS[propId] || { x: 69, y: 54 };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Fallback safe residential plots inside clear city blocks
const RESIDENTIAL_BLOCK_SLOTS: { x: number; y: number }[] = [
  { x: 28, y: 42 },
  { x: 72, y: 54 },
  { x: 42, y: 74 },
  { x: 74, y: 21 },
  { x: 58, y: 74 },
  { x: 28, y: 56 },
  { x: 75, y: 44 },
  { x: 44, y: 21 },
  { x: 61, y: 21 },
  { x: 26, y: 21 },
  { x: 75, y: 74 },
  { x: 38, y: 56 },
  { x: 60, y: 56 },
  { x: 44, y: 44 },
  { x: 62, y: 44 },
  { x: 31, y: 74 },
  { x: 80, y: 56 },
  { x: 22, y: 44 },
];

function isBlockedForHouse(x: number, y: number): boolean {
  // Keep within clean navigable city perimeter
  if (x < 20 || x > 82 || y < 18 || y > 79) return true;
  // Avoid River / Lagoon corridor around worldZ = -56 => y ≈ 28.5
  if (y >= 24 && y <= 33) return true;
  // Avoid Airport Runway in Southwest quadrant
  if (x <= 32 && y >= 70) return true;
  // Avoid major 4-lane expressways slightly (world z=-32 => y≈37.7, z=42 => y≈66.2, x=-52 => x≈35.6, x=56 => x≈65.6)
  if (Math.abs(y - 37.7) < 2.2 || Math.abs(y - 66.2) < 2.2) return true;
  if (Math.abs(x - 35.6) < 2.0 || Math.abs(x - 65.6) < 2.0) return true;
  return false;
}

/**
 * Resolves clear, non-overlapping residential plot percentages (x, y) for a player home
 * so it never hides inside a landmark POI, water channel, highway, airport runway, or another house.
 */
export function resolveClearResidentialCoords(
  rawX: number | undefined,
  rawY: number | undefined,
  occupiedPoints: { x: number; y: number }[],
  seedKey: string
): { x: number; y: number } {
  const minDistSq = 4.6 * 4.6;
  const isClear = (cx: number, cy: number): boolean => {
    if (isBlockedForHouse(cx, cy)) return false;
    for (const pt of occupiedPoints) {
      const dx = (pt.x - cx) * 1.15;
      const dy = pt.y - cy;
      if (dx * dx + dy * dy < minDistSq) return false;
    }
    return true;
  };

  const candX = typeof rawX === 'number' && Number.isFinite(rawX) ? rawX : 54;
  const candY = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : 74;
  if (isClear(candX, candY)) {
    return { x: candX, y: candY };
  }

  // Try deterministic spiral offsets around the desired plot first
  const spiralSteps = [
    [4, 0], [-4, 0], [0, 4], [0, -4],
    [5, 5], [-5, 5], [5, -5], [-5, -5],
    [7, 0], [-7, 0], [0, 7], [0, -7],
    [8, 6], [-8, 6], [8, -6], [-8, -6],
  ];
  for (const [ox, oy] of spiralSteps) {
    const nx = Number((candX + ox).toFixed(1));
    const ny = Number((candY + oy).toFixed(1));
    if (isClear(nx, ny)) return { x: nx, y: ny };
  }

  // Fall back to deterministic clear city residential blocks
  const start = hashSeed(seedKey) % RESIDENTIAL_BLOCK_SLOTS.length;
  for (let i = 0; i < RESIDENTIAL_BLOCK_SLOTS.length; i++) {
    const slot = RESIDENTIAL_BLOCK_SLOTS[(start + i) % RESIDENTIAL_BLOCK_SLOTS.length];
    if (isClear(slot.x, slot.y)) return slot;
  }

  // Deterministic grid scan across safe city blocks so dense maps (like 150-POI Canada) never stack two houses
  let bestCandidate: { x: number; y: number } | null = null;
  let bestMinDistSq = -1;
  const startOffset = hashSeed(seedKey) % 4;
  for (let gx = 16 + startOffset; gx <= 84; gx += 4) {
    for (let gy = 17 + startOffset; gy <= 79; gy += 4) {
      if (isBlockedForHouse(gx, gy)) continue;
      let nearestSq = Infinity;
      let exactCollision = false;
      for (const pt of occupiedPoints) {
        const dx = (pt.x - gx) * 1.15;
        const dy = pt.y - gy;
        const dSq = dx * dx + dy * dy;
        if (dSq < 4.0) {
          exactCollision = true;
          break;
        }
        if (dSq < nearestSq) nearestSq = dSq;
      }
      if (!exactCollision && nearestSq > bestMinDistSq) {
        bestMinDistSq = nearestSq;
        bestCandidate = { x: gx, y: gy };
      }
    }
  }
  if (bestCandidate) return bestCandidate;

  const fallback = RESIDENTIAL_BLOCK_SLOTS[start];
  return { x: fallback.x, y: fallback.y };
}
