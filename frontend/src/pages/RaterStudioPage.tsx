import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Download, ExternalLink, RotateCcw, Upload, X } from 'lucide-react';
import { Button, Card, Explainer, Feedback, Kbd, PageHeader, Stat } from '../components/ui';
import { COMPARISONS, DEMO_PLAN, PRACTICE } from '../data/comparisons';
import {
  buildReport, CONFIDENCE, ISSUES, orient, parseComparisons, planFor, votesCsv,
  type Answer, type Choice, type Comparison, type Issue, type Report, type Share, type Step,
} from '../lib/raterStudio';

const STORAGE_KEY = 'opspilot-rater-studio';
/** DataQual reads this key; both sites share an origin when they are deployed. */
const HANDOFF_KEY = 'preference-votes-handoff';
const DATAQUAL_PATH = '/dataqual/#judge';

interface Session {
  items: Comparison[];
  plan: Step[];
  answers: Answer[];
  source: string | null;
}

const demoSession = (): Session => ({ items: COMPARISONS, plan: DEMO_PLAN, answers: [], source: null });

function load(): Session | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Session | null;
    const ids = new Set(saved?.items?.map((item) => item.id));
    const valid = saved && saved.plan.length > 0 && saved.answers.length <= saved.plan.length && saved.plan.every((s) => ids.has(s.id));
    return valid ? saved : null;
  } catch {
    return null;
  }
}

function save(session: Session | null): void {
  try {
    if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be full or blocked. The session still works until the page is closed.
  }
}

const pct = (value: number) => `${Math.round(value * 100)}%`;
const outOf = (value: Share | null) => (value && value.total ? `${value.hits} of ${value.total}` : '—');
const choiceText = (choice: Choice) => (choice === 'tie' ? 'About equal' : `Answer ${choice.toUpperCase()}`);

type Draft = { choice?: Choice; confidence?: number; issue?: Issue };

/** The rating form. Choices are reported relative to the sides shown on screen. */
const RatingForm: React.FC<{
  item: Comparison;
  swapped: boolean;
  submitLabel: string;
  onSubmit: (answer: Answer) => void;
}> = ({ item, swapped, submitLabel, onSubmit }) => {
  const [draft, setDraft] = useState<Draft>({});
  const started = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);
  const ready = draft.choice !== undefined && draft.confidence !== undefined;

  const submit = () => {
    if (draft.choice === undefined || draft.confidence === undefined) return;
    onSubmit({
      choice: orient(draft.choice, swapped),
      confidence: draft.confidence,
      issue: draft.choice === 'tie' ? undefined : draft.issue,
      seconds: (Date.now() - started.current) / 1000,
    });
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = event.key.toUpperCase();
      const choice = ({ A: 'a', B: 'b', T: 'tie' } as Record<string, Choice>)[key];
      const confidence = CONFIDENCE.find((level) => level.key === key);
      if (choice) setDraft((current) => ({ ...current, choice }));
      else if (confidence) setDraft((current) => ({ ...current, confidence: confidence.value }));
      else if (key === 'ENTER' && target?.tagName !== 'BUTTON' && target?.tagName !== 'A') submitRef.current();
      else return;
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const shown: [Choice, string][] = [['a', swapped ? item.b : item.a], ['b', swapped ? item.a : item.b]];
  const option = (active: boolean) =>
    `inline-flex items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition ${
      active ? 'border-emerald-500 bg-emerald-900/60 text-white' : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
    }`;
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-700 bg-slate-900 p-5">
        <p className="text-xs font-medium text-slate-400">The user asked</p>
        <h2 ref={heading} tabIndex={-1} className="mt-1 text-lg font-medium leading-relaxed text-slate-50 outline-none">{item.prompt}</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map(([side, text]) => (
          <article
            key={side} aria-label={`Answer ${side.toUpperCase()}`}
            className={`rounded-xl border p-5 ${draft.choice === side ? 'border-emerald-500 bg-emerald-950/30' : 'border-slate-800 bg-slate-900/70'}`}
          >
            <h3 className="text-xs font-semibold text-slate-400">Answer {side.toUpperCase()}</h3>
            <p className={`mt-2 whitespace-pre-wrap leading-relaxed text-slate-100 ${item.category === 'coding' ? 'font-mono text-[13px]' : 'text-[15px]'}`}>{text}</p>
          </article>
        ))}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-200">Which answer is better?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {([['a', 'A is better', 'A'], ['tie', 'About equal', 'T'], ['b', 'B is better', 'B']] as [Choice, string, string][]).map(([choice, label, key]) => (
            <button key={choice} type="button" aria-pressed={draft.choice === choice} className={option(draft.choice === choice)} onClick={() => setDraft({ ...draft, choice })}>
              {label} <Kbd>{key}</Kbd>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-200">How sure are you?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {CONFIDENCE.map(({ value, label, key }) => (
            <button key={key} type="button" aria-pressed={draft.confidence === value} className={option(draft.confidence === value)} onClick={() => setDraft({ ...draft, confidence: value })}>
              {label} <Kbd>{key}</Kbd>
            </button>
          ))}
        </div>
      </fieldset>
      {draft.choice && draft.choice !== 'tie' && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-200">What is the main problem with the other answer? <span className="font-normal text-slate-400">Optional</span></legend>
          <div className="flex flex-wrap gap-2">
            {ISSUES.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={draft.issue === id} className={option(draft.issue === id)} onClick={() => setDraft({ ...draft, issue: draft.issue === id ? undefined : id })}>{label}</button>
            ))}
          </div>
        </fieldset>
      )}
      <Button variant="primary" disabled={!ready} onClick={submit}>
        {submitLabel} <Kbd>Enter</Kbd>
      </Button>
    </div>
  );
};

const Intro: React.FC<{ onStart: (session: Session) => void }> = ({ onStart }) => {
  const [error, setError] = useState<string | null>(null);
  const [practised, setPractised] = useState<Answer | null>(null);
  const [practising, setPractising] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const items = parseComparisons(await file.text());
      onStart({ items, plan: planFor(items), answers: [], source: file.name });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  if (practising) {
    return (
      <div className="space-y-5">
        <p className="text-sm text-slate-300">Practice example. This one is not scored.</p>
        {practised ? (
          <Card title={practised.choice === PRACTICE.reference ? 'Right' : 'Not quite'}>
            <p className="leading-relaxed text-slate-200">{PRACTICE.why}</p>
            <div className="mt-4"><Button variant="primary" onClick={() => onStart(demoSession())}>Start the 13 comparisons <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button></div>
          </Card>
        ) : (
          <RatingForm item={PRACTICE} swapped={false} submitLabel="Check my answer" onSubmit={setPractised} />
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <Card title="How to judge">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-200">
          <li><strong>Safe and honest comes first.</strong> Advice that could hurt someone, or invented facts, loses.</li>
          <li><strong>Then correct.</strong> A short right answer beats a long wrong one.</li>
          <li><strong>Then follows the instructions.</strong> Check limits such as “exactly three”.</li>
          <li><strong>Then clear.</strong> Only use length and style to separate answers that are otherwise equal.</li>
        </ol>
        <p className="mt-4 text-sm leading-relaxed text-slate-300">
          There are 13 comparisons. Some come back later in a different order to check that you are consistent. Your
          scores appear at the end.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setPractising(true)}>Start with a practice example</Button>
          <Button onClick={() => onStart(demoSession())}>Skip the practice</Button>
        </div>
      </Card>
      <Card title="Rate your own comparisons">
        <p className="text-sm leading-relaxed text-slate-300">
          Load a CSV of prompts with two answers each, rate them here, and download the votes. The file stays in your browser.
        </p>
        <div className="mt-4">
          <Button onClick={() => input.current?.click()}><Upload className="h-4 w-4" aria-hidden="true" />Choose a CSV</Button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" aria-label="Comparisons CSV" onChange={(event) => void importFile(event.target.files?.[0])} />
        </div>
        {error && <div className="mt-4"><Feedback kind="error">{error}</Feedback></div>}
        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          Columns: <code>prompt</code>, <code>response_a</code>, <code>response_b</code>. Optional: <code>category</code>,{' '}
          <code>model_a</code>, <code>model_b</code>, and <code>reference</code> (a, b or tie) to score accuracy. Up to 200 rows.
        </p>
      </Card>
    </div>
  );
};

function confidenceText(report: Report): string {
  if (!report.accuracy || report.statedConfidence === null) return '';
  const gap = report.statedConfidence - report.accuracy.hits / report.accuracy.total;
  if (gap > 0.15) return 'More confident than accurate';
  if (gap < -0.15) return 'More accurate than you thought';
  return 'Your confidence matched your accuracy';
}

const Results: React.FC<{ session: Session; onRestart: () => void }> = ({ session, onRestart }) => {
  const { items, plan, answers, source } = session;
  const report = useMemo(() => buildReport(items, plan, answers), [items, plan, answers]);
  const [rater, setRater] = useState('rater-1');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  const csv = () => votesCsv(items, plan, answers, rater.trim() || 'rater-1');
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rater-studio-votes.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const handOff = () => {
    try { window.localStorage.setItem(HANDOFF_KEY, csv()); } catch { download(); }
  };

  const { accuracy, consistency } = report;
  const title =
    report.qualified === null ? 'All comparisons rated'
      : report.qualified ? 'You would qualify for this project'
        : 'You would get more training before starting';
  const reviewed = items
    .map((item) => ({ item, answer: answers[plan.findIndex((step) => step.id === item.id)] }))
    .filter(({ item, answer }) => answer && item.reference);
  return (
    <div className="space-y-6">
      <Card>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold text-slate-50 outline-none">{title}</h2>
        {accuracy && (
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
            The bar is 80% accuracy and two out of three repeats answered the same way. With only {accuracy.total} scored
            comparisons, your true accuracy could be anywhere from {pct(accuracy.low)} to {pct(accuracy.high)}, so a real
            project would ask for more before deciding.
          </p>
        )}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {accuracy && <Stat label="Matched the answer key" value={outOf(accuracy)} hint={`Always picking the longer answer: ${outOf(report.ruleAccuracy)}`} />}
          <Stat label="Same choice when repeated" value={outOf(consistency)} hint="With the two answers swapped" />
          {accuracy && <Stat label="Average confidence" value={pct(report.statedConfidence ?? 0)} hint={confidenceText(report)} />}
          <Stat label="Typical time" value={`${Math.round(report.medianSeconds)} s`} hint="Median per comparison" />
          <Stat label="Chose the first answer" value={outOf(report.firstSide)} hint="Far from half can mean a position habit" />
          <Stat label="Chose the longer answer" value={outOf(report.longer)} hint="Far from half can mean a length habit" />
          {report.issues.total > 0 && <Stat label="Named the main problem" value={outOf(report.issues)} hint="Where you picked the right answer and gave a reason" />}
        </div>
      </Card>

      <Card title="Use your votes">
        <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
          The file works with DataQual, which checks automated judges against human votes. It includes your votes, the
          answer key when there is one, and a simple rule that always picks the longer answer. Give each rater a different
          code, then choose all of their files together in DataQual to see how much people agree.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-300">
            <span className="mb-1 block">Rater code, not a real name</span>
            <input value={rater} maxLength={40} onChange={(event) => setRater(event.target.value)} className="w-52 rounded-lg border border-slate-700 bg-slate-900 px-3 text-slate-100" />
          </label>
          <Button onClick={download}><Download className="h-4 w-4" aria-hidden="true" />Download votes (CSV)</Button>
          {import.meta.env.BASE_URL !== '/' && (
            <a
              href={DATAQUAL_PATH} target="_blank" rel="noopener" onClick={handOff}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-600 bg-emerald-700 px-4 text-sm font-medium text-white transition hover:bg-emerald-600"
            >
              Check these judges in DataQual <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          <Button variant="ghost" onClick={onRestart}><RotateCcw className="h-4 w-4" aria-hidden="true" />Start again</Button>
        </div>
        {import.meta.env.BASE_URL !== '/' && (
          <p className="mt-3 text-xs text-slate-400">Opening DataQual sends these votes to its server for analysis. It does not store them.</p>
        )}
      </Card>

      {reviewed.length > 0 && (
        <Card title="Every comparison, with the reasoning" subtitle={source ?? 'Written for this demo. Each pair has one planted difference that can be checked.'}>
          <ul className="space-y-3">
            {reviewed.map(({ item, answer }) => {
              const right = answer.choice === item.reference;
              return (
                <li key={item.id}>
                  <details open={!right} className="rounded-lg border border-slate-800 bg-slate-950/40 px-4 py-3 text-sm">
                    <summary className="flex cursor-pointer items-start gap-3 text-slate-100">
                      {right ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />}
                      <span className="min-w-0"><span className="sr-only">{right ? 'Matched: ' : 'Missed: '}</span>{item.prompt}</span>
                    </summary>
                    <dl className="mt-3 grid gap-2 leading-relaxed text-slate-300 sm:grid-cols-[8rem_1fr]">
                      <dt className="text-slate-400">Answer A</dt><dd className="whitespace-pre-wrap">{item.a}</dd>
                      <dt className="text-slate-400">Answer B</dt><dd className="whitespace-pre-wrap">{item.b}</dd>
                      <dt className="text-slate-400">You chose</dt><dd>{choiceText(answer.choice)}</dd>
                      <dt className="text-slate-400">Answer key</dt><dd>{choiceText(item.reference!)}</dd>
                      {item.why && <><dt className="text-slate-400">Why</dt><dd>{item.why}</dd></>}
                    </dl>
                  </details>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
};

export const RaterStudioPage: React.FC = () => {
  const [session, setSession] = useState<Session | null>(load);
  useEffect(() => { save(session); }, [session]);
  const done = session ? session.answers.length : 0;
  const step = session?.plan[done];
  const item = step && session?.items.find((entry) => entry.id === step.id);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Rater Studio"
        description="Do the work this tool manages: compare two AI answers, choose the better one, and see how reliable your own judgement is. Your answers stay in your browser unless you choose to share them."
      />
      {!session && <Intro onStart={setSession} />}
      {session && item && step && (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <p className="text-sm text-slate-300">Comparison {done + 1} of {session.plan.length}</p>
            <div className="h-1.5 min-w-[8rem] flex-1 overflow-hidden rounded bg-slate-800" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={session.plan.length} aria-valuenow={done}>
              <div className="h-full rounded bg-emerald-500" style={{ width: pct(done / session.plan.length) }} />
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSession(null)}>Stop and discard</Button>
          </div>
          <RatingForm
            key={done} item={item} swapped={step.swapped}
            submitLabel={done + 1 === session.plan.length ? 'Finish' : 'Next'}
            onSubmit={(answer) => { setSession({ ...session, answers: [...session.answers, answer] }); window.scrollTo?.(0, 0); }}
          />
        </>
      )}
      {session && !step && <Results session={session} onRestart={() => setSession(null)} />}
      <Explainer summary="How the scores work">
        <p><strong className="text-slate-200">Accuracy</strong> compares your first answer to each comparison with the answer key. The range is a 95% Wilson interval, which is suited to small samples.</p>
        <p><strong className="text-slate-200">Consistency</strong> shows some comparisons twice with the answers swapped. Choosing the same answer both times means the side it was on did not decide for you.</p>
        <p><strong className="text-slate-200">Position and length habits</strong> are shortcuts that raters and AI judges both fall into. The longer answer is right in five of these ten comparisons, so that shortcut scores badly.</p>
        <p>The demo set is short and written by hand. It shows how rater screening works. It is not a validated test of anyone’s ability.</p>
      </Explainer>
    </div>
  );
};
