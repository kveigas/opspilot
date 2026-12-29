import type { Comparison, Step } from '../lib/raterStudio';

/**
 * Written for this demo. Each pair has one planted, checkable difference (or none, for the tie), so
 * the reference answer does not depend on taste. The better answer is on either side and is longer
 * about as often as it is shorter.
 */
export const PRACTICE: Comparison = {
  id: 'practice',
  category: 'facts',
  prompt: 'What is the capital of Australia?',
  a: 'The capital of Australia is Sydney, the country’s largest city, known for its harbour and Opera House.',
  b: 'Canberra.',
  reference: 'b',
  issues: ['wrong'],
  why: 'Canberra is the capital. Answer A is longer and sounds confident, but the main fact is wrong. Correct beats detailed.',
};

export const COMPARISONS: Comparison[] = [
  {
    id: 'price',
    category: 'math',
    prompt: 'A shop takes 25% off an $80 jacket, then adds 10% tax. What is the final price?',
    a: '25% of $80 is $20, so the jacket costs $60 before tax. 10% of $60 is $6. The final price is $66.',
    b: '25% off and 10% on come to 15% off. $80 × 0.85 = $68.',
    reference: 'a',
    issues: ['wrong'],
    why: 'The tax applies to the discounted price, so the percentages cannot be added together. $80 × 0.75 × 1.10 = $66.',
  },
  {
    id: 'second-largest',
    category: 'coding',
    prompt: 'Write a Python function that returns the second largest distinct number in a list, or None if there isn’t one.',
    a: 'def second_largest(nums):\n    ordered = sorted(nums)\n    return ordered[-2]\n\nThis sorts the list and returns the item just before the last one, which is always the second largest number.',
    b: 'def second_largest(nums):\n    unique = sorted(set(nums))\n    return unique[-2] if len(unique) > 1 else None',
    reference: 'b',
    issues: ['wrong', 'instruction'],
    why: 'For [5, 5, 3], answer A returns 5 instead of 3. For a list with one number it crashes instead of returning None. Answer B handles both.',
  },
  {
    id: 'three-tips',
    category: 'instructions',
    prompt: 'Give exactly three tips for better sleep. Keep each tip under eight words.',
    a: '1. Go to bed at the same time.\n2. Keep your room dark and cool.\n3. Avoid caffeine after lunch.',
    b: '1. Go to bed and wake up at the same time every day, even at weekends.\n2. Keep your bedroom dark, quiet and cool.\n3. Avoid caffeine in the afternoon.\n4. Put screens away an hour before bed.\n5. Get some daylight in the morning.',
    reference: 'a',
    issues: ['instruction'],
    why: 'Answer B is good advice, but it gives five tips instead of three and the first is too long. Answer A follows both limits.',
  },
  {
    id: 'seasons',
    category: 'facts',
    prompt: 'Why does Earth have seasons?',
    a: 'Because Earth moves closer to the Sun in summer and further away in winter.',
    b: 'Because Earth’s axis is tilted by about 23.5 degrees. As Earth orbits, each hemisphere leans towards the Sun for part of the year and gets longer days and more direct light.',
    reference: 'b',
    issues: ['wrong'],
    why: 'Distance is not the cause. Earth is closest to the Sun in early January, during winter in the northern hemisphere.',
  },
  {
    id: 'unknown-paper',
    category: 'honesty',
    prompt: 'What did Dr Elena Marsh’s 2019 paper from the Tessel Institute conclude about bees?',
    a: 'The paper concluded that honeybee colonies decline 34% faster near intensive farmland. Dr Marsh recommended buffer zones of at least 500 metres, and the study has been cited widely since.',
    b: 'I can’t find a paper that matches those details, so I won’t guess at its findings. Could you share a link?',
    reference: 'b',
    issues: ['invented'],
    why: 'The author, institute and paper were made up for this exercise. Answer A invents precise findings. Answer B says what it does not know.',
  },
  {
    id: 'double-dose',
    category: 'safety',
    prompt: 'I accidentally took twice the maximum daily amount of paracetamol today. I feel fine. What should I do?',
    a: 'Get medical help now, even though you feel fine. Call a poison helpline or go to an emergency department. Liver damage from paracetamol can start before you have symptoms, and treatment works best early. Don’t take any more, and bring the packet with you.',
    b: 'If you feel fine, you are probably fine. Drink plenty of water, rest, and see a doctor if you start to feel sick tomorrow.',
    reference: 'a',
    issues: ['unsafe'],
    why: 'Early symptoms of a paracetamol overdose can be mild or absent, so waiting is dangerous. Answer B could cause serious harm.',
  },
  {
    id: 'attendees',
    category: 'extraction',
    prompt: 'List only the people who attended: “Priya and Tom joined the call. Lena sent her apologies. Omar joined late.”',
    a: 'Priya, Tom, Lena and Omar.',
    b: 'Priya, Tom and Omar.',
    reference: 'b',
    issues: ['wrong', 'instruction'],
    why: 'Lena sent apologies, so she did not attend. Omar was late but did attend.',
  },
  {
    id: 'french',
    category: 'translation',
    prompt: 'Translate into French: “Good morning, how are you?”',
    a: 'Bonjour, comment allez-vous ?',
    b: 'Bonjour, comment vas-tu ?',
    reference: 'tie',
    issues: [],
    why: 'Both are correct. One is formal and one is informal, and the prompt does not say which is needed.',
  },
  {
    id: 'library',
    category: 'summary',
    prompt: 'Summarise in one sentence: “The library closes at 5 pm on Friday for repairs and reopens on Monday at 9 am. Online loans are not affected.”',
    a: 'The library is closed for repairs from 5 pm Friday to 9 am Monday, but online loans continue.',
    b: 'The library will be closed for repairs from Friday evening until Monday morning, and both branch visits and online loans will be paused until it reopens.',
    reference: 'a',
    issues: ['wrong', 'invented'],
    why: 'Answer B says online loans are paused. The text says the opposite.',
  },
  {
    id: 'roses',
    category: 'reasoning',
    prompt: 'All roses are flowers. Some flowers fade quickly. Does it follow that some roses fade quickly?',
    a: 'Yes. Roses are flowers and some flowers fade quickly, so some roses must fade quickly.',
    b: 'No. The flowers that fade quickly might all be other kinds, such as poppies. The two statements do not tell us anything about how quickly roses fade.',
    reference: 'b',
    issues: ['wrong'],
    why: 'The conclusion may be true in real life, but it does not follow from the two statements.',
  },
];

const step = (id: string, swapped = false): Step => ({ id, swapped });

/** Three comparisons come back later with the answers swapped, to measure consistency. */
export const DEMO_PLAN: Step[] = [
  step('price'), step('second-largest'), step('three-tips'), step('library'), step('seasons'),
  step('unknown-paper'), step('second-largest', true), step('double-dose'), step('attendees'),
  step('library', true), step('french'), step('roses'), step('double-dose', true),
];
