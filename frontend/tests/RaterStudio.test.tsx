import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { COMPARISONS, DEMO_PLAN, PRACTICE } from '../src/data/comparisons';
import {
  buildReport, ISSUES, longerAnswer, orient, parseComparisons, parseCsv, planFor, votesCsv, wilson,
  type Answer, type Choice,
} from '../src/lib/raterStudio';
import { RaterStudioPage } from '../src/pages/RaterStudioPage';

const byId = new Map(COMPARISONS.map((item) => [item.id, item]));
const answer = (choice: Choice, extra: Partial<Answer> = {}): Answer => ({ choice, confidence: 0.95, seconds: 10, ...extra });
const perfect = DEMO_PLAN.map((step) => answer(byId.get(step.id)!.reference!));

describe('demo set', () => {
  it('is complete, balanced and cannot be won with a shortcut', () => {
    for (const item of [PRACTICE, ...COMPARISONS]) {
      expect(item.reference).toBeDefined();
      expect(item.why).toBeTruthy();
      expect(item.issues!.every((issue) => ISSUES.some(({ id }) => id === issue))).toBe(true);
    }
    const count = (choice: Choice) => COMPARISONS.filter((item) => item.reference === choice).length;
    expect([count('a'), count('b'), count('tie')]).toEqual([4, 5, 1]);
    const rule = COMPARISONS.filter((item) => longerAnswer(item) === item.reference).length;
    expect(rule).toBe(5);
  });

  it('shows every comparison once and repeats three with the answers swapped', () => {
    const first = DEMO_PLAN.filter((step) => !step.swapped).map((step) => step.id);
    expect(new Set(first)).toEqual(new Set(byId.keys()));
    const repeats = DEMO_PLAN.flatMap((step, index) => (step.swapped ? [index - DEMO_PLAN.findIndex((s) => s.id === step.id)] : []));
    expect(repeats).toHaveLength(3);
    expect(Math.min(...repeats)).toBeGreaterThanOrEqual(5);
  });
});

describe('scoring', () => {
  it('scores a perfect rater', () => {
    const report = buildReport(COMPARISONS, DEMO_PLAN, perfect);
    expect(report.accuracy).toMatchObject({ hits: 10, total: 10, high: 1 });
    expect(report.accuracy!.low).toBeCloseTo(0.722, 2);
    expect(report.consistency).toEqual({ hits: 3, total: 3 });
    expect(report.qualified).toBe(true);
  });

  it('exposes someone who always picks the left answer', () => {
    const answers = DEMO_PLAN.map((step) => answer(orient('a', step.swapped)));
    const report = buildReport(COMPARISONS, DEMO_PLAN, answers);
    expect(report.firstSide).toEqual({ hits: 13, total: 13 });
    expect(report.consistency).toEqual({ hits: 0, total: 3 });
    expect(report.qualified).toBe(false);
  });

  it('exposes someone who always picks the longer answer', () => {
    const answers = DEMO_PLAN.map((step) => answer(longerAnswer(byId.get(step.id)!)));
    const report = buildReport(COMPARISONS, DEMO_PLAN, answers);
    expect(report.longer.hits).toBe(report.longer.total);
    expect(report.accuracy!.hits).toBe(report.ruleAccuracy!.hits);
    expect(report.qualified).toBe(false);
  });

  it('counts only the first answer, and the reasons given for right answers', () => {
    const answers = perfect.map((entry, index) => ({ ...entry, issue: index === 0 ? 'wrong' as const : undefined }));
    answers[6] = answer('a'); // The swapped repeat of the coding comparison, now answered wrongly.
    const report = buildReport(COMPARISONS, DEMO_PLAN, answers);
    expect(report.accuracy!.hits).toBe(10);
    expect(report.consistency).toEqual({ hits: 2, total: 3 });
    expect(report.issues).toEqual({ hits: 1, total: 1 });
    expect(report.qualified).toBe(true);
  });

  it('gives no accuracy without an answer key', () => {
    const items = parseComparisons('prompt,response_a,response_b\nq,one,two words\n');
    const report = buildReport(items, planFor(items), [answer('b', { seconds: 4 })]);
    expect(report).toMatchObject({ accuracy: null, consistency: null, qualified: null, medianSeconds: 4 });
  });

  it('has a Wilson interval that matches published values', () => {
    const { low, high } = wilson({ hits: 8, total: 10 });
    expect(low).toBeCloseTo(0.4902, 3);
    expect(high).toBeCloseTo(0.9433, 3);
    expect(wilson({ hits: 0, total: 0 })).toEqual({ low: 0, high: 1 });
  });
});

describe('files', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n')).toEqual([['a', 'b'], ['x, "y"\nz', '2']]);
    expect(() => parseCsv('a\n"open')).toThrow('never closed');
  });

  it('loads comparisons and explains bad files', () => {
    const head = 'prompt,response_a,response_b,category,model_a,model_b,reference';
    const items = parseComparisons(`${head}\nq1,x,y,math,m1,m2,TIE\nq2,x,y,,,,\n`);
    expect(items[0]).toMatchObject({ id: 'c1', category: 'math', modelA: 'm1', reference: 'tie' });
    expect(items[1]).toMatchObject({ id: 'c2', category: 'all' });
    expect(items[1].reference).toBeUndefined();
    expect(() => parseComparisons('prompt\nq')).toThrow('Missing columns: response_a, response_b.');
    expect(() => parseComparisons(head)).toThrow('no comparisons');
    expect(() => parseComparisons(`${head}\nq,,y,,,,`)).toThrow('Comparison 1');
    expect(() => parseComparisons(`${head}\nq,x,y,,m,m,`)).toThrow('must differ');
    expect(() => parseComparisons(`${head}\nq,x,y,,,,c`)).toThrow('reference must be');
    expect(() => parseComparisons(`${head}\n${'q,x,y,,,,\n'.repeat(201)}`)).toThrow('At most 200');
    expect(() => parseComparisons('x'.repeat(1_000_001))).toThrow('1 MB');
  });

  it('repeats one in five of an imported set', () => {
    const items = parseComparisons(`prompt,response_a,response_b\n${'q,x,y\n'.repeat(10)}`);
    expect(planFor(items).filter((step) => step.swapped).map((step) => step.id)).toEqual(['c1', 'c6']);
    expect(planFor(items.slice(0, 4))).toHaveLength(4);
  });

  it('exports one human vote and two judges per comparison, without repeats', () => {
    const rows = parseCsv(votesCsv(COMPARISONS, DEMO_PLAN, perfect, 'r,1'));
    expect(rows[0].slice(0, 10)).toEqual([
      'item_id', 'cluster_id', 'category', 'model_a', 'model_b', 'rater_id', 'rater_type', 'verdict', 'length_a', 'length_b',
    ]);
    const people = rows.filter((row) => row[6] === 'human');
    expect(people).toHaveLength(10);
    expect(people.every((row) => row[5] === 'r,1' && row[7] === byId.get(row[0])!.reference)).toBe(true);
    expect(new Set(rows.slice(1).filter((row) => row[6] === 'judge').map((row) => row[5]))).toEqual(new Set(['Answer key', 'Longer-answer rule']));
    expect(rows).toHaveLength(31);
  });
});

describe('RaterStudioPage', () => {
  beforeEach(() => window.localStorage.clear());

  const press = (key: string) => fireEvent.keyDown(document.body, { key });

  it('runs from practice to results by keyboard and keeps progress', () => {
    const view = render(<RaterStudioPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start with a practice example' }));
    press('Enter'); // Nothing is chosen yet, so this must not submit.
    expect(screen.getByRole('button', { name: /Check my answer/ })).toBeDisabled();
    press('b'); press('l'); press('Enter');
    expect(screen.getByText('Right')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Start the 13 comparisons/ }));

    DEMO_PLAN.forEach((step, index) => {
      if (index === 5) { // Leaving the page and coming back keeps the answers.
        view.unmount();
        render(<RaterStudioPage />);
      }
      expect(screen.getByText(`Comparison ${index + 1} of 13`)).toBeInTheDocument();
      const item = byId.get(step.id)!;
      const left = screen.getByRole('article', { name: 'Answer A' });
      expect(left.querySelector('p')!.textContent).toBe(step.swapped ? item.b : item.a);
      const shown = orient(item.reference!, step.swapped);
      press(shown === 'tie' ? 't' : shown); press('k'); press('Enter');
    });

    expect(screen.getByRole('heading', { name: 'You would qualify for this project' })).toBeInTheDocument();
    expect(screen.getByText('10 of 10')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByRole('button', { name: 'Skip the practice' })).toBeInTheDocument();
  });

  it('works with the mouse and opens the comparisons that were missed', () => {
    render(<RaterStudioPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip the practice' }));
    for (let index = 0; index < DEMO_PLAN.length; index += 1) {
      fireEvent.click(screen.getByRole('button', { name: /^A is better/ }));
      fireEvent.click(screen.getByRole('button', { name: /^Certain/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Unsafe advice' }));
      fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)/ }));
    }
    expect(screen.getByRole('heading', { name: 'You would get more training before starting' })).toBeInTheDocument();
    expect(screen.getByText('More confident than accurate')).toBeInTheDocument();
    const missed = screen.getAllByText('Missed:', { exact: false });
    expect(missed).toHaveLength(6);
    expect(missed[0].closest('details')).toHaveAttribute('open');
  });

  it('rates an imported file and reports a bad one', async () => {
    render(<RaterStudioPage />);
    const upload = (text: string) => {
      const file = new File([text], 'mine.csv', { type: 'text/csv' });
      Object.defineProperty(file, 'text', { value: async () => text });
      fireEvent.change(screen.getByLabelText('Comparisons CSV'), { target: { files: [file] } });
    };
    upload('prompt\nq');
    expect(await screen.findByRole('alert')).toHaveTextContent('Missing columns');
    upload('prompt,response_a,response_b\nWhich is right?,first,second\n');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Which is right?' })).toBeInTheDocument());
    press('t'); press('j'); press('Enter');
    const heading = screen.getByRole('heading', { name: 'All comparisons rated' });
    expect(within(heading.closest('section')!).queryByText('Matched the answer key')).toBeNull();
  });

  it('starts fresh when saved progress is damaged', () => {
    window.localStorage.setItem('opspilot-rater-studio', '{"items":[],"plan":[{"id":"gone"}],"answers":[]}');
    render(<RaterStudioPage />);
    expect(screen.getByRole('button', { name: 'Skip the practice' })).toBeInTheDocument();
  });
});
