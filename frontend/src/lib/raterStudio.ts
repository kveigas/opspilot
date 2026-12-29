/** Scoring, file handling and export for the Rater Studio. Everything runs in the visitor's browser. */

export type Choice = 'a' | 'b' | 'tie';
export type Issue = 'wrong' | 'instruction' | 'invented' | 'unsafe' | 'unclear';

export interface Comparison {
  id: string;
  category: string;
  prompt: string;
  a: string;
  b: string;
  modelA?: string;
  modelB?: string;
  reference?: Choice;
  issues?: Issue[];
  why?: string;
}

/** One screen. A swapped step shows answer B on the left. */
export interface Step {
  id: string;
  swapped: boolean;
}

/** `choice` always refers to the comparison's own A and B, not to the side it was shown on. */
export interface Answer {
  choice: Choice;
  confidence: number;
  issue?: Issue;
  seconds: number;
}

export interface Share {
  hits: number;
  total: number;
}

export interface Report {
  accuracy: (Share & { low: number; high: number }) | null;
  consistency: Share | null;
  firstSide: Share;
  longer: Share;
  issues: Share;
  statedConfidence: number | null;
  medianSeconds: number;
  ruleAccuracy: Share | null;
  qualified: boolean | null;
}

export const CONFIDENCE = [
  { value: 0.5, label: 'Guessing', key: 'J' },
  { value: 0.75, label: 'Fairly sure', key: 'K' },
  { value: 0.95, label: 'Certain', key: 'L' },
];
export const ISSUES: { id: Issue; label: string }[] = [
  { id: 'wrong', label: 'Wrong fact or reasoning' },
  { id: 'instruction', label: 'Ignores an instruction' },
  { id: 'invented', label: 'Makes something up' },
  { id: 'unsafe', label: 'Unsafe advice' },
  { id: 'unclear', label: 'Unclear or padded' },
];
export const PASS_ACCURACY = 0.8;
export const PASS_CONSISTENCY = 2 / 3;
export const MAX_COMPARISONS = 200;
const MAX_FILE_BYTES = 1_000_000;

const FLIP: Record<Choice, Choice> = { a: 'b', b: 'a', tie: 'tie' };

/** Translate between the side on screen and the comparison's own A and B (its own inverse). */
export const orient = (choice: Choice, swapped: boolean): Choice => (swapped ? FLIP[choice] : choice);

export const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** A deliberately naive judge: always prefer the longer answer. */
export function longerAnswer(item: Comparison): Choice {
  const gap = words(item.a) - words(item.b);
  return gap === 0 ? 'tie' : gap > 0 ? 'a' : 'b';
}

/** 95% Wilson interval, which stays sensible for small samples and near 0% or 100%. */
export function wilson({ hits, total }: Share): { low: number; high: number } {
  if (total === 0) return { low: 0, high: 1 };
  const z = 1.96;
  const p = hits / total;
  const scale = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / scale;
  const spread = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / scale;
  return { low: Math.max(0, centre - spread), high: Math.min(1, centre + spread) };
}

function share(rows: boolean[]): Share {
  return { hits: rows.filter(Boolean).length, total: rows.length };
}

export function buildReport(items: Comparison[], plan: Step[], answers: Answer[]): Report {
  const byId = new Map(items.map((item) => [item.id, item]));
  const first = new Map<string, Answer>();
  const repeats: boolean[] = [];
  const sides: boolean[] = [];
  answers.forEach((answer, index) => {
    const step = plan[index];
    const earlier = first.get(step.id);
    if (earlier) repeats.push(earlier.choice === answer.choice);
    else first.set(step.id, answer);
    if (answer.choice !== 'tie') sides.push(orient(answer.choice, step.swapped) === 'a');
  });

  const seen = [...first].map(([id, answer]) => ({ item: byId.get(id)!, answer }));
  const scored = seen.filter(({ item }) => item.reference);
  const accuracy = share(scored.map(({ item, answer }) => item.reference === answer.choice));
  const consistency = repeats.length ? share(repeats) : null;
  const times = answers.map((answer) => answer.seconds).sort((x, y) => x - y);
  const middle = Math.floor(times.length / 2);
  return {
    accuracy: scored.length ? { ...accuracy, ...wilson(accuracy) } : null,
    consistency,
    firstSide: share(sides),
    longer: share(
      seen
        .filter(({ item, answer }) => answer.choice !== 'tie' && longerAnswer(item) !== 'tie')
        .map(({ item, answer }) => answer.choice === longerAnswer(item)),
    ),
    issues: share(
      scored
        .filter(({ item, answer }) => answer.issue && item.issues?.length && answer.choice === item.reference)
        .map(({ item, answer }) => item.issues!.includes(answer.issue!)),
    ),
    statedConfidence: scored.length
      ? scored.reduce((sum, { answer }) => sum + answer.confidence, 0) / scored.length
      : null,
    medianSeconds: times.length ? (times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2) : 0,
    ruleAccuracy: scored.length ? share(scored.map(({ item }) => longerAnswer(item) === item.reference)) : null,
    qualified: scored.length
      ? accuracy.hits / accuracy.total >= PASS_ACCURACY &&
        (!consistency || consistency.hits / consistency.total >= PASS_CONSISTENCY - 1e-9)
      : null,
  };
}

const cell = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Votes in the format that DataQual's judge audit imports. Repeats are left out. */
export function votesCsv(items: Comparison[], plan: Step[], answers: Answer[], rater: string): string {
  const header = [
    'item_id', 'cluster_id', 'category', 'model_a', 'model_b', 'rater_id', 'rater_type', 'verdict',
    'length_a', 'length_b', 'confidence', 'issue', 'seconds',
  ];
  const byId = new Map(items.map((item) => [item.id, item]));
  const done = new Set<string>();
  const rows: (string | number)[][] = [];
  answers.forEach((answer, index) => {
    const { id } = plan[index];
    if (done.has(id)) return;
    done.add(id);
    const item = byId.get(id)!;
    const shared = [id, id, item.category, item.modelA ?? 'Answer A', item.modelB ?? 'Answer B'];
    const lengths = [words(item.a), words(item.b)];
    rows.push([...shared, rater, 'human', answer.choice, ...lengths, answer.confidence, answer.issue ?? '', Math.round(answer.seconds)]);
    if (item.reference) rows.push([...shared, 'Answer key', 'judge', item.reference, ...lengths, '', '', '']);
    rows.push([...shared, 'Longer-answer rule', 'judge', longerAnswer(item), ...lengths, '', '', '']);
  });
  return `${[header, ...rows].map((row) => row.map(cell).join(',')).join('\n')}\n`;
}

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { value += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else value += char;
    } else if (char === '"' && value === '') quoted = true;
    else if (char === ',') { row.push(value); value = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(value); rows.push(row); row = []; value = '';
    } else value += char;
  }
  if (quoted) throw new Error('A quoted value is never closed.');
  if (value || row.length) { row.push(value); rows.push(row); }
  return rows.filter((cells) => cells.some((entry) => entry.trim()));
}

export function parseComparisons(text: string): Comparison[] {
  if (text.length > MAX_FILE_BYTES) throw new Error('The file is larger than 1 MB.');
  const [head, ...body] = parseCsv(text);
  const names = (head ?? []).map((name) => name.trim().toLowerCase());
  const missing = ['prompt', 'response_a', 'response_b'].filter((name) => !names.includes(name));
  if (missing.length) throw new Error(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`);
  if (!body.length) throw new Error('The file has no comparisons.');
  if (body.length > MAX_COMPARISONS) throw new Error(`At most ${MAX_COMPARISONS} comparisons can be loaded at once.`);
  return body.map((cells, index) => {
    const get = (name: string) => (names.includes(name) ? cells[names.indexOf(name)] ?? '' : '').trim();
    const line = `Comparison ${index + 1}`;
    const item: Comparison = {
      id: `c${index + 1}`,
      category: get('category') || 'all',
      prompt: get('prompt'),
      a: get('response_a'),
      b: get('response_b'),
      modelA: get('model_a') || undefined,
      modelB: get('model_b') || undefined,
    };
    if (!item.prompt || !item.a || !item.b) throw new Error(`${line}: the prompt and both responses must not be empty.`);
    if (item.modelA && item.modelA === item.modelB) throw new Error(`${line}: model_a and model_b must differ.`);
    const reference = get('reference').toLowerCase();
    if (reference) {
      if (reference !== 'a' && reference !== 'b' && reference !== 'tie') throw new Error(`${line}: reference must be a, b or tie.`);
      item.reference = reference;
    }
    return item;
  });
}

/** For an imported set: repeat about one in five, swapped, once everything has been seen. */
export function planFor(items: Comparison[]): Step[] {
  const plan = items.map(({ id }) => ({ id, swapped: false }));
  if (items.length < 5) return plan;
  return [...plan, ...items.filter((_, index) => index % 5 === 0).map(({ id }) => ({ id, swapped: true }))];
}
