/**
 * Automatic alignment: works out when each segment starts and ends in a
 * recording, without sending the audio anywhere.
 *
 * It does not recognise words. It finds the pauses in the recording and fits
 * the segments, in order, between them: a segment should begin and end at a
 * pause and last about as long as expected. In a poem the metre makes every
 * segment nearly equally long; in prose the number of letters is the guide.
 * Speech that belongs to no segment (an opening, spoken section titles) can be
 * skipped. A section heading in the wording gets the speech skipped before its
 * section, or no time (null) when the reciter doesn't say it.
 *
 * That works well for steady recitation with a breath between segments. Every
 * segment the fit is unsure about is listed in `unsure`, for an editor to check.
 * It can't tell a repeated line or a spoken title from the next line, so after
 * one of those it may slip by a line. The editor then corrects one segment
 * ("pins" it) and fits again: the segments around it follow.
 */

/** Loudness is measured once per frame. */
export const FRAME_SECONDS = 0.01;
const SAMPLE_RATE = 8000; // plenty for finding pauses, and light on memory

export interface AlignSegment {
  text: string;
  /** The first segment of a section: the reciter may say a title before it. */
  sectionStart: boolean;
  /** A section heading. It may be left out by the reciter, and its length says little. */
  heading?: boolean;
}

/** Times an editor has set or confirmed, by segment index: [start, end], null where not set. */
export type Pins = Record<string, [number | null, number | null]>;

export interface Alignment {
  timings: ([number, number] | null)[];
  /** Indexes of segments whose times are doubtful. */
  unsure: number[];
}

/** A place where one segment may end and the next one start. */
interface Gap {
  from: number; // seconds
  to: number;
  /** How unlikely it is that a segment ends here. A long pause costs least. */
  boundaryCost: number;
}

/** Decodes a recording and returns its loudness in dB, one value per frame. */
export async function measureLoudness(file: Blob): Promise<number[]> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await context.decodeAudioData(await file.arrayBuffer());
  const samples = audio.getChannelData(0);
  const size = SAMPLE_RATE * FRAME_SECONDS;
  const out: number[] = [];
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j] * samples[j];
    out.push(10 * Math.log10(sum / size + 1e-10));
  }
  return out;
}

export function align(loudness: number[], all: AlignSegment[], allPins: Pins = {}): Alignment {
  // The headings are left out of the fit, and then get the speech found between the lines around them.
  const indexes = all.flatMap((s, i) => (s.heading ? [] : [i])); // of the lines, in `all`
  const segments = indexes.map((i) => all[i]);
  const pins: Pins = Object.fromEntries(indexes.flatMap((i, k) => (allPins[i] ? [[k, allPins[i]]] : [])));
  if (!segments.length) throw new Error('Upload the base wording first.');
  const gaps = findGaps(smooth(loudness, 3));
  // A hand-set time is always a place to cut, even where no pause was found.
  for (const [start, end] of Object.values(pins)) {
    if (start !== null) addCut(gaps, start, 'to');
    if (end !== null) addCut(gaps, end, 'from');
  }
  const mustStart = segments.map((_, i) => cutAt(gaps, pins[i]?.[0], 'to'));
  const mustEnd = segments.map((_, i) => cutAt(gaps, pins[i]?.[1], 'from'));
  // A heading timed by hand keeps the lines around it clear of it.
  const headingPin = (k: number) => (all[indexes[k] - 1]?.heading ? allPins[indexes[k] - 1] : undefined);
  const startsFrom = segments.map((_, k) => headingPin(k)?.[1] ?? headingPin(k)?.[0] ?? -Infinity);
  const endsBy = segments.map((_, k) => headingPin(k + 1)?.[0] ?? headingPin(k + 1)?.[1] ?? Infinity);
  const lengths = segments.map((s) => letters(s.text));
  const isPoem = spread(lengths) < 0.25;
  const weights = isPoem ? segments.map(() => 1) : lengths.map((n) => n + 6); // short segments are said slower
  const tolerance = isPoem ? 0.1 : 0.2;
  const spoken = gaps.slice(1).reduce((n, g, i) => n + g.from - gaps[i].to, 0);
  const perWeight = spoken / weights.reduce((a, b) => a + b, 0);

  // The pace isn't known (part of the recording may be skipped speech), so try
  // several and keep the best fit, then fit once more at the pace that gave.
  const fitAt = (pace: number) => {
    const expected = weights.map((w) => w * pace);
    // What a reciter says as a title varies, but it is usually shorter than a line.
    const title = 0.5 * median(expected);
    return fitSegments(gaps, expected, segments.map((s) => (s.sectionStart ? title : 0)), tolerance, mustStart, mustEnd, startsFrom, endsBy);
  };
  let best: Fit | null = null;
  for (const pace of [0.7, 0.76, 0.82, 0.88, 0.94, 1, 1.06]) {
    const fit = fitAt(perWeight * pace);
    if (fit && (!best || fit.cost < best.cost)) best = fit;
  }
  if (!best) throw new Error("Couldn't fit this text to the recording. Check that it is the right recording" + (Object.keys(allPins).length ? ', and the times you set by hand.' : '.'));
  const measured = median(best.spans.map(([a, b], i) => (gaps[b].from - gaps[a].to) / weights[i]));
  best = fitAt(measured) ?? best;

  const unsure: number[] = [];
  const lines = best.spans.map(([a, b], i): [number, number] => {
    const [start, end] = [gaps[a].to, gaps[b].from];
    const ratio = (end - start) / (weights[i] * measured);
    const pin = pins[i];
    if (pin) return [round(pin[0] ?? start), round(pin[1] ?? end)];
    const skipped = i > 0 && !segments[i].sectionStart && best!.spans[i - 1][1] !== a;
    // A section start is always worth a listen: that is where a slip begins or ends.
    if (segments[i].sectionStart || ratio < 1 - 2.5 * tolerance || ratio > 1 + 2.5 * tolerance || skipped || gaps[a].boundaryCost >= WEAK || gaps[b].boundaryCost >= WEAK) unsure.push(i);
    return [round(start), round(end)];
  });

  const timings: Alignment['timings'] = all.map(() => null);
  indexes.forEach((i, k) => (timings[i] = lines[k]));
  const unsureInAll = unsure.map((k) => indexes[k]);
  all.forEach((s, i) => {
    if (!s.heading) return;
    const k = indexes.indexOf(i + 1);
    const before = k > 0 ? best!.spans[k - 1][1] : 0;
    const after = best!.spans[k][0];
    const pin = allPins[i];
    const found = before < after;
    if (!found && !pin) return; // not said
    const start = pin?.[0] ?? (found ? gaps[before].to : pin![1]!);
    const end = pin?.[1] ?? (found ? gaps[after].from : start);
    timings[i] = [round(Math.min(start, end)), round(end < start ? start : end)];
    if (!pin) unsureInAll.push(i);
  });
  return { timings, unsure: unsureInAll.sort((a, b) => a - b) };
}

// ---- finding pauses ----

const WEAK = 2.5; // cost of ending a segment where the voice only dips

function findGaps(level: number[]): Gap[] {
  const loud = [...level].sort((a, b) => a - b)[Math.floor(level.length * 0.8)];
  const threshold = loud - 10;

  const gaps: Gap[] = [];
  let i = 0;
  while (i < level.length) {
    if (level[i] >= threshold) { i++; continue; }
    const from = i;
    // Long and deep pauses are the clearest. In a room with an echo a real
    // pause can be short, but it still goes deeper than the ones inside words.
    let depth = 0;
    while (i < level.length && level[i] < threshold) depth += Math.min(30, threshold - level[i++]) * FRAME_SECONDS;
    if (i - from >= 5) gaps.push({ from: from * FRAME_SECONDS, to: i * FRAME_SECONDS, boundaryCost: 2.4 * Math.exp(-depth / 0.8) });
  }

  // Some reciters run two segments together: also allow a cut where the voice dips.
  const reach = Math.round(0.2 / FRAME_SECONDS);
  const dips: Gap[] = [];
  for (let j = reach; j < level.length - reach; j++) {
    if (level[j] < threshold) continue;
    const around = level.slice(j - reach, j + reach + 1);
    if (level[j] > Math.min(...around)) continue;
    const depth = Math.min(Math.max(...around.slice(0, reach)), Math.max(...around.slice(reach + 1))) - level[j];
    if (depth >= 5) dips.push({ from: j * FRAME_SECONDS, to: j * FRAME_SECONDS, boundaryCost: WEAK + 6 / depth });
  }

  const all = [...gaps, ...dips].sort((a, b) => a.from - b.from);
  const end = level.length * FRAME_SECONDS;
  if (!all.length || all[0].from > 0) all.unshift({ from: 0, to: 0, boundaryCost: 0 });
  if (all[all.length - 1].to < end) all.push({ from: end, to: end, boundaryCost: 0 });
  return all;
}

const NEAR = 0.2; // a hand-set time this close to a pause means that pause

function addCut(gaps: Gap[], time: number, side: 'from' | 'to') {
  if (gaps.some((g) => Math.abs(g[side] - time) <= NEAR)) return;
  const at = gaps.findIndex((g) => g.from > time);
  gaps.splice(at < 0 ? gaps.length : at, 0, { from: time, to: time, boundaryCost: 0 });
}

function cutAt(gaps: Gap[], time: number | null | undefined, side: 'from' | 'to'): number | null {
  if (time === null || time === undefined) return null;
  return gaps.reduce((best, g, i) => (Math.abs(g[side] - time) < Math.abs(gaps[best][side] - time) ? i : best), 0);
}

// ---- fitting the segments between the pauses ----

interface Fit {
  cost: number;
  /** For each segment: the gap it starts after and the gap it ends at. */
  spans: [number, number][];
}

/**
 * Dynamic programming: the cheapest way to place every segment, in order.
 * `expected` and `titles` are lengths in seconds (0 where no title is due);
 * `mustStart` and `mustEnd` are the gaps fixed by hand, if any; `startsFrom` and
 * `endsBy` are times in seconds that a segment may not cross.
 */
function fitSegments(gaps: Gap[], expected: number[], titles: number[], tolerance: number, mustStart: (number | null)[], mustEnd: (number | null)[], startsFrom: number[], endsBy: number[]): Fit | null {
  const G = gaps.length;
  // Running total of the cost of pausing inside a segment.
  const pausing = [0];
  for (const g of gaps) pausing.push(pausing[pausing.length - 1] + 2.5 * Math.max(0, g.to - g.from - 0.12));

  // done[g]: cheapest cost with the segments so far placed, the last ending at gap g.
  let done = new Float64Array(G).fill(Infinity);
  done[0] = 0;
  const startOf: Int32Array[] = []; // per segment: end gap → its start gap
  const cameFrom: Int32Array[] = []; // per segment: start gap → where the previous one ended

  expected.forEach((length, k) => {
    // Speech may be left out between segments: cheaply before the first one, at a price elsewhere.
    const [flat, perSecond] = k === 0 ? [0.5, 0.2] : [4, 1.5];
    const ready = new Float64Array(G);
    const from = new Int32Array(G);
    let skipCost = Infinity;
    let skipFrom = 0;
    for (let g = 0; g < G; g++) {
      if (g > 0) skipCost += perSecond * (gaps[g].from - gaps[g - 1].to);
      const skipping = skipCost + flat + gaps[g].boundaryCost;
      [ready[g], from[g]] = skipping < done[g] ? [skipping, skipFrom] : [done[g], g];
      if (done[g] < skipCost) [skipCost, skipFrom] = [done[g], g];
    }
    // A spoken section title is like one more segment, of a less certain length.
    if (titles[k]) {
      for (let g = 0; g < G; g++) {
        if (done[g] === Infinity) continue;
        for (let h = g + 1; h < G; h++) {
          const ratio = (gaps[h].from - gaps[g].to) / titles[k];
          if (ratio > 4) break;
          if (ratio < 0.2) continue;
          const cost = done[g] + 0.5 + Math.log(ratio) ** 2 + gaps[h].boundaryCost;
          if (cost < ready[h]) [ready[h], from[h]] = [cost, g];
        }
      }
    }

    const next = new Float64Array(G).fill(Infinity);
    const start = new Int32Array(G);
    for (let g = 0; g < G; g++) {
      if (ready[g] === Infinity || (mustStart[k] !== null && mustStart[k] !== g)) continue;
      if (gaps[g].to < startsFrom[k] - NEAR) continue;
      for (let h = g + 1; h < G; h++) {
        if (mustEnd[k] !== null && mustEnd[k] !== h) continue;
        if (gaps[h].from > endsBy[k] + NEAR) break;
        const ratio = (gaps[h].from - gaps[g].to) / length;
        if (ratio < 0.5) continue;
        if (ratio > 2) break;
        const off = Math.log(ratio) / tolerance;
        const cost = ready[g] + off * off + gaps[h].boundaryCost + pausing[h] - pausing[g + 1];
        if (cost < next[h]) [next[h], start[h]] = [cost, g];
      }
    }
    done = next;
    startOf.push(start);
    cameFrom.push(from);
  });

  // Whatever follows the last segment (a closing prayer) is left out cheaply.
  let end = -1;
  let cost = Infinity;
  for (let g = 0; g < G; g++) {
    const total = done[g] + 0.1 * (gaps[G - 1].from - gaps[g].from);
    if (total < cost) [cost, end] = [total, g];
  }
  if (end < 0) return null;

  const spans: [number, number][] = [];
  for (let k = expected.length - 1; k >= 0; k--) {
    const start = startOf[k][end];
    spans.unshift([start, end]);
    end = cameFrom[k][start];
  }
  return { cost, spans };
}

// ---- small helpers ----

const letters = (text: string) => Math.max(1, text.match(/[\u0621-\u064A\u0671]/g)?.length ?? 0);

/** Standard deviation relative to the mean. */
function spread(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((n, v) => n + (v - mean) ** 2, 0) / values.length) / mean;
}

function smooth(values: number[], reach: number) {
  return values.map((_, i) => {
    const near = values.slice(Math.max(0, i - reach), i + reach + 1);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
}

function median(values: number[]) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

const round = (n: number) => Math.round(n * 100) / 100;
