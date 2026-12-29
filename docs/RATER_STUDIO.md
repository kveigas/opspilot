# Rater Studio

The rest of OpsPilot manages rating work. The Rater Studio lets you do it: read a prompt and two
answers, choose the better one, say how sure you are, and optionally name the main problem.

Everything runs in the browser. Answers are kept in local storage and are never sent to the API, so
the page also works while the demo server is asleep.

## Demo set

Ten comparisons, plus one practice example, written for this project
([`comparisons.ts`](../frontend/src/data/comparisons.ts)). Each pair has one planted difference that can
be checked (a calculation, a bug, a broken limit, an invented source, unsafe advice) and one pair is a
real tie. The better answer is A in four, B in five. Always choosing the longer answer scores 5 of 10.

Three comparisons return at least five screens later with the answers swapped.

## Scores

| Score | Definition |
| --- | --- |
| Accuracy | First answer to each comparison against the answer key, with a 95% Wilson interval. |
| Consistency | Repeats where the same answer was chosen after the sides were swapped. |
| Confidence | Mean stated confidence (50%, 75%, 95%) beside accuracy. A gap over 15 points is called out. |
| Habits | How often the first or the longer answer was chosen, leaving out ties. |
| Named the problem | Share of right answers with a reason where the reason matches the planted problem. |
| Would qualify | At least 80% accuracy and two thirds of repeats consistent. |

The set is short and hand-written. It demonstrates rater screening; it is not a validated test.

## Your own comparisons

CSV with `prompt`, `response_a`, `response_b`, and optionally `category`, `model_a`, `model_b` and
`reference` (`a`, `b` or `tie`). Up to 200 rows and 1 MB. One in five comparisons is repeated at the end.

## Export

The CSV uses the format of DataQual's judge audit. Each comparison has the person's first vote, the
answer key (if there is one) and a "longer-answer rule", so there is something to audit straight away.
Use a different rater code per person and join the files to measure how much people agree.

On the public sites, which share an origin, *Check these judges in DataQual* passes the same CSV through
local storage. DataQual removes it once read, then sends it to its API for analysis, where it is not
stored.
