/**
 * Auto mode for the bubble counter: find a sound that repeats at a steady rate
 * and ignore everything else.
 *
 * 1. Detection (per audio frame, in the component): an adaptive noise floor;
 *    anything rising clearly above it becomes a candidate SoundEvent carrying
 *    its peak level and spectral shape.
 * 2. Classification (here, re-run on every new event):
 *    - estimate the period: the distance at which events are most often
 *      followed by another event,
 *    - walk the chain of events that land on that rhythm,
 *    - learn the chain's sound (spectral shape + level), drop events that
 *      don't sound like it, and walk again.
 *
 * Off-rhythm sounds (knocks, voices, a door) are rejected by the rhythm; on-rhythm
 * sounds that don't match the bubble's spectrum or level are rejected by the
 * signature. Missed bubbles leave a gap that is counted but kept out of averages.
 */

export interface SoundEvent {
  /** Onset time (ms, performance.now()). */
  t: number;
  /** Peak level on the meter scale (0–100). */
  peak: number;
  /** Unit-length, mean-centred log band spectrum (see bandSpectrum). */
  spectrum: number[];
}

export interface BubbleInterval {
  ms: number;
  /** Bubbles that should have happened inside this interval but weren't heard. 0 = clean. */
  missed: number;
}

export interface BubbleAnalysis {
  /** True once a steady rhythm with enough support was found. */
  locked: boolean;
  periodMs: number | null;
  accepted: SoundEvent[];
  intervals: BubbleInterval[];
  /** Candidate sounds that were not counted as bubbles. */
  rejected: number;
  /** Typical peak level of the accepted bubbles (meter scale). */
  peakLevel: number | null;
}

const MIN_PERIOD_MS = 300;
const MAX_PERIOD_MS = 60_000;
/** Matching tolerance (fraction of the period) when estimating the period. */
const ESTIMATE_TOL = 0.15;
/** Matching tolerance (fraction of the period) when walking the chain. */
const WALK_TOL = 0.25;
/** Bubbles that may be missed in a row before the chain is considered lost. */
const MAX_MISSED = 2;
/** Repeats needed before locking (5 events on the same rhythm). */
const MIN_SUPPORT = 4;
/** Cosine similarity to the learned spectrum required to count as a bubble. */
const MIN_SIMILARITY = 0.6;
/** Accepted peak range around the typical bubble level (×/÷). */
const PEAK_RANGE = 4;
/**
 * Max median change between consecutive clean intervals (fraction). A real
 * bubbler is regular; a chain stitched together from random sounds is not.
 */
const MAX_IRREGULARITY = 0.12;
/** Max share of intervals with missed bubbles; random chains are full of holes. */
const MAX_GAP_SHARE = 0.3;
/** Share of beats (over the whole time a sound was heard) that must have been hit. */
const MIN_COVERAGE = 0.6;
/** Max off-rhythm sounds of the same kind per beat (a bubble may "blub" twice). */
const MAX_EXTRA_PER_BEAT = 1.5;
/** How far above chance (standard deviations) the hits must be. */
const SIGNIFICANCE_Z = 3;
/** Max number of distinct sound families tracked. */
const MAX_CLUSTERS = 12;

const BAND_COUNT = 20;
const F_MIN = 100;
const F_MAX = 8000;

// --- Spectral signature ---

function normalizeShape(v: number[]): number[] {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const centred = v.map((x) => x - mean);
  const norm = Math.sqrt(centred.reduce((a, b) => a + b * b, 0));
  return norm > 0 ? centred.map((x) => x / norm) : centred.map(() => 0);
}

/**
 * Coarse spectral shape from AnalyserNode.getFloatFrequencyData (dB per bin):
 * log-spaced bands between 100 Hz and 8 kHz, in dB, mean-centred and unit length,
 * so it compares the *shape* of the sound regardless of loudness.
 */
export function bandSpectrum(db: Float32Array, sampleRate: number): number[] {
  const binHz = sampleRate / (2 * db.length);
  const bands: number[] = [];
  for (let b = 0; b < BAND_COUNT; b++) {
    const lo = F_MIN * Math.pow(F_MAX / F_MIN, b / BAND_COUNT);
    const hi = F_MIN * Math.pow(F_MAX / F_MIN, (b + 1) / BAND_COUNT);
    const i0 = Math.min(db.length - 1, Math.floor(lo / binHz));
    const i1 = Math.min(db.length - 1, Math.max(i0, Math.ceil(hi / binHz) - 1));
    let power = 0;
    for (let i = i0; i <= i1; i++) power += Math.pow(10, db[i] / 10);
    bands.push(10 * Math.log10(power / (i1 - i0 + 1) + 1e-12));
  }
  return normalizeShape(bands);
}

function similarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// --- Rhythm ---

/**
 * Most likely repetition period (ms) of the given onset times, or null if no
 * distance repeats at least MIN_SUPPORT times. Uses the most recent 40 events.
 */
export function estimatePeriod(times: number[]): number | null {
  const ts = times.slice(-40);
  const n = ts.length;

  if (n < 2) return null;
  const span = ts[n - 1] - ts[0];
  const rate = (n - 1) / span; // events per ms

  /** Diffs (one per event that has room for a follower) that match d within tolerance. */
  const matches = (d: number): { diffs: number[]; eligible: number } => {
    const diffs: number[] = [];
    let eligible = 0;
    for (let i = 0; i < n; i++) {
      if (ts[i] + d * (1 + ESTIMATE_TOL) > ts[n - 1]) break;
      eligible++;
      for (let j = i + 1; j < n; j++) {
        const diff = ts[j] - ts[i];
        if (diff > d * (1 + ESTIMATE_TOL)) break;
        if (diff >= d * (1 - ESTIMATE_TOL)) {
          diffs.push(diff);
          break;
        }
      }
    }
    return { diffs, eligible };
  };

  /**
   * Matches beyond what random timing would give: longer distances have wider
   * windows and catch more events by chance, which would otherwise favour them.
   */
  const score = (d: number) => {
    const { diffs, eligible } = matches(d);
    const chance = eligible * (1 - Math.exp(-rate * 2 * ESTIMATE_TOL * d));
    return { raw: diffs.length, excess: diffs.length - chance };
  };

  const hypotheses: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j <= Math.min(i + 4, n - 1); j++) {
      const d = ts[j] - ts[i];
      if (d >= MIN_PERIOD_MS && d <= MAX_PERIOD_MS) hypotheses.push(d);
    }
  }
  if (hypotheses.length === 0) return null;

  const scored = hypotheses.map((d) => ({ d, ...score(d) })).filter((x) => x.raw >= MIN_SUPPORT);
  if (scored.length === 0) return null;
  const best = Math.max(...scored.map((x) => x.excess));
  if (best < MIN_SUPPORT) return null;

  // Multiples of the true period score about as well (a bubble is also followed by
  // one 2 periods later), so take the shortest hypothesis that is nearly as strong.
  let period = scored.filter((x) => x.excess >= 0.8 * best).sort((a, b) => a.d - b.d)[0].d;

  // Refine: re-centre on the mean of the diffs it matches.
  for (let k = 0; k < 3; k++) {
    const m = matches(period).diffs;
    if (m.length === 0) break;
    period = m.reduce((a, b) => a + b, 0) / m.length;
  }
  return period;
}

interface Chain {
  events: SoundEvent[];
  intervals: BubbleInterval[];
  period: number;
}

/** Follows events that land on the rhythm, adapting the period as it drifts. */
function walk(events: SoundEvent[], startPeriod: number): Chain {
  const n = events.length;
  let period = startPeriod;

  const hasSuccessor = (i: number) => {
    for (let j = i + 1; j < n; j++) {
      const diff = events[j].t - events[i].t;
      if (diff > period * (1 + WALK_TOL)) return false;
      if (diff >= period * (1 - WALK_TOL)) return true;
    }
    return false;
  };
  const findSeed = (from: number) => {
    for (let i = from; i < n; i++) if (hasSuccessor(i)) return i;
    return -1;
  };

  let i = findSeed(0);
  if (i < 0) return { events: [], intervals: [], period };
  const chain: SoundEvent[] = [events[i]];
  const intervals: BubbleInterval[] = [];

  while (true) {
    const cur = events[i];
    let next = -1;
    let k = 1;
    for (; k <= MAX_MISSED + 1 && next < 0; k++) {
      const target = cur.t + k * period;
      let bestDist = Infinity;
      for (let j = i + 1; j < n; j++) {
        const dist = Math.abs(events[j].t - target);
        if (events[j].t > target + WALK_TOL * period) break;
        if (dist <= WALK_TOL * period && dist < bestDist) {
          bestDist = dist;
          next = j;
        }
      }
    }
    k -= 1; // loop increments once past the match

    if (next >= 0) {
      const ms = events[next].t - cur.t;
      intervals.push({ ms, missed: k - 1 });
      period = 0.8 * period + 0.2 * (ms / k);
      chain.push(events[next]);
      i = next;
      continue;
    }

    // Lost the rhythm: pick it up again at the next event that has a follower.
    const seed = findSeed(i + 1);
    if (seed < 0) break;
    const ms = events[seed].t - cur.t;
    intervals.push({ ms, missed: Math.max(1, Math.round(ms / period) - 1) });
    chain.push(events[seed]);
    i = seed;
  }

  return { events: chain, intervals, period };
}

const UNLOCKED: Omit<BubbleAnalysis, "rejected"> = {
  locked: false,
  periodMs: null,
  accepted: [],
  intervals: [],
  peakLevel: null,
};

/** Median relative change between consecutive clean intervals (Infinity if too few). */
function irregularity(intervals: BubbleInterval[]): number {
  const clean = intervals.filter((i) => i.missed === 0).map((i) => i.ms);
  if (clean.length < MIN_SUPPORT) return Infinity;
  const changes: number[] = [];
  for (let k = 1; k < clean.length; k++) changes.push(Math.abs(clean[k] - clean[k - 1]) / clean[k - 1]);
  return median(changes);
}

/** Groups events whose spectral shape is alike (greedy, in time order). */
function clusterBySound(events: SoundEvent[]): SoundEvent[][] {
  const clusters: { sum: number[]; centroid: number[]; events: SoundEvent[] }[] = [];
  for (const e of events) {
    let best: (typeof clusters)[number] | null = null;
    let bestSim = MIN_SIMILARITY;
    for (const c of clusters) {
      const sim = similarity(e.spectrum, c.centroid);
      if (sim >= bestSim) {
        bestSim = sim;
        best = c;
      }
    }
    if (best) {
      best.events.push(e);
      e.spectrum.forEach((x, i) => (best.sum[i] += x));
      best.centroid = normalizeShape(best.sum);
    } else if (clusters.length < MAX_CLUSTERS) {
      clusters.push({ sum: [...e.spectrum], centroid: e.spectrum, events: [e] });
    }
  }
  return clusters.map((c) => c.events);
}

/**
 * Whether a chain looks like a real bubbler rather than random sounds that happen
 * to line up. Judged over the whole time the group was heard (a lucky stretch
 * doesn't count): the rhythm must hit most beats, and clearly more than sounds
 * arriving at random at the same rate would.
 */
function isPlausible(chain: Chain, group: SoundEvent[], lastT: number): boolean {
  const hits = chain.events.length;
  if (hits < MIN_SUPPORT + 1) return false;
  const gaps = chain.intervals.filter((i) => i.missed > 0).length;
  if (gaps > MAX_GAP_SHARE * chain.intervals.length) return false;
  if (irregularity(chain.intervals) > MAX_IRREGULARITY) return false;

  const span = Math.max(lastT - group[0].t, chain.period);
  const beats = span / chain.period + 1;
  if (hits / beats < MIN_COVERAGE) return false;
  // The same sound keeps happening between beats: it's a stream, not a rhythm.
  if ((group.length - hits) / beats > MAX_EXTRA_PER_BEAT) return false;

  // Chance that a random sound falls in a beat's acceptance window.
  const rate = group.length / span;
  const q = 1 - Math.exp(-rate * 2 * WALK_TOL * chain.period);
  return hits >= beats * q + SIGNIFICANCE_Z * Math.sqrt(beats * q * (1 - q));
}

/** Best plausible rhythm within a group of events, also trying with off-level sounds removed. */
function findRhythm(group: SoundEvent[], lastT: number): Chain | null {
  if (group.length < MIN_SUPPORT + 1) return null;
  const p = estimatePeriod(group.map((e) => e.t));
  if (p == null) return null;
  const chain = walk(group, p);
  if (chain.events.length < MIN_SUPPORT + 1) return null;

  // Drop sounds much louder/quieter than the rhythm's typical level and walk again.
  const level = median(chain.events.map((e) => e.peak));
  const leveled = group.filter((e) => e.peak >= level / PEAK_RANGE && e.peak <= level * PEAK_RANGE);
  if (leveled.length < group.length) {
    const again = walk(leveled, chain.period);
    if (isPlausible(again, group, lastT)) return again;
  }
  return isPlausible(chain, group, lastT) ? chain : null;
}

/** Classifies all candidate sounds heard so far (sorted by time). */
export function analyzeBubbles(events: SoundEvent[]): BubbleAnalysis {
  const unlocked: BubbleAnalysis = { ...UNLOCKED, rejected: events.length };
  if (events.length === 0) return unlocked;
  const lastT = events[events.length - 1].t;

  // Look for the rhythm within each family of similar sounds first; mixing in
  // other sounds only adds noise to the period estimate. Fall back to all sounds
  // in case the bubble itself doesn't sound consistent enough to cluster.
  let best: Chain | null = null;
  for (const group of clusterBySound(events)) {
    const chain = findRhythm(group, lastT);
    if (chain && (!best || chain.events.length > best.events.length)) best = chain;
  }
  best ??= findRhythm(events, lastT);
  if (!best) return unlocked;

  return {
    locked: true,
    periodMs: best.period,
    accepted: best.events,
    intervals: best.intervals,
    rejected: events.length - best.events.length,
    peakLevel: median(best.events.map((e) => e.peak)),
  };
}

/**
 * Detection threshold (meter scale) for auto mode: clearly above the noise floor,
 * and once the bubble level is known, a fraction of the way up to it.
 */
export function autoThreshold(noiseFloor: number, peakLevel: number | null): number {
  const base = Math.max(noiseFloor * 2, noiseFloor + 1);
  if (peakLevel == null) return base;
  return Math.max(base, noiseFloor + 0.3 * (peakLevel - noiseFloor));
}
