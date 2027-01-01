import { AMOUNT, GLYPH, readAmount } from "@/lib/scale-recipe";

/** A time a cook can start from a step. */
export interface StepTimer {
  /** What the time is for, in the recipe's words: "Simmer the sauce". */
  readonly label: string;
  readonly seconds: number;
  /** The later end of "25 to 30 minutes". The timer rings at the earlier one, to check. */
  readonly maxSeconds: number | null;
  /** "per side" when the time is repeated. */
  readonly each: string | null;
}

interface WrittenTime {
  readonly start: number;
  readonly end: number;
  readonly seconds: number;
  readonly maxSeconds: number | null;
}

interface UnitTime extends WrittenTime {
  readonly unit: string;
}

const NUMBER_WORDS = new Map([
  ["a", 1],
  ["an", 1],
  ["another", 1],
  ["an additional", 1],
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["twelve", 12],
  ["fifteen", 15],
  ["twenty", 20],
  ["thirty", 30],
  ["forty", 40],
  ["forty-five", 45],
  ["sixty", 60],
  ["ninety", 90],
  ["half", 0.5],
  ["half a", 0.5],
  ["half an", 0.5],
  ["a half", 0.5],
]);

const UNIT_SECONDS = new Map([
  ["h", 3600],
  ["m", 60],
  ["s", 1],
]);

// Longest first, so "forty-five" is not read as "forty".
const WORD_AMOUNT = [...NUMBER_WORDS.keys()].toSorted((a, b) => b.length - a.length).join("|");
const NUMBER = String.raw`(?:${AMOUNT}|(?:${WORD_AMOUNT})(?![\w-]))`;
const AND_A_HALF = String.raw`\s+and\s+(?:a|one)[\s-]half`;

/** Hyphenated times ("30-minute sauce") name a thing, so only spaced or joined units count. */
const TIME = new RegExp(
  String.raw`(?<![\w./⁄-])(?:(${NUMBER})\s*(?:-|–|—|\bto\b|\bor\b)\s*)?(${NUMBER})(${AND_A_HALF})?` +
    String.raw`\s*(?:more\s+|additional\s+)?(hours?|hrs?|h|minutes?|mins?|seconds?|secs?)\b(${AND_A_HALF})?`,
  "gi",
);

const LONGEST_SECONDS = 24 * 3600;

/** "every 10 minutes" repeats, "up to an hour" is a limit, and "the last 5 minutes" has no start. */
const NOT_A_START =
  /\b(?:every|each|within|under|up to|(?:less|more|longer) than|last|final|add|even)(?:\s+(?:about|around))?\s*$/i;

/** "Take out 30 minutes before cooking". A cooking verb first ("rest 5 minutes before") is a timer. */
const COUNTS_BACK = /^\s*(?:before|ahead|earlier|prior|ago|in advance)\b/i;

const REPEATED =
  /^\s*(?:more\s+|longer\s+)?(?:per|(?:on |for )?each|a)\s+(side|batch|piece|sheet|tray|pan)\b/i;

const COOKING_VERBS =
  String.raw`bake|beat|blanch|blend|boil|braise|broil|brown(?!\s+(?:sugar|rice|butter))|caramelize|char|chill|continue|cook|cool|cover|cream|deep-fry|finish|freeze|fry|grill|heat|infuse|knead|leave|marinate|melt|microwave|mix|poach|pressure cook|process|proof|reduce|refrigerate|rest|return|rise|roast|sauté|saute|sear|set|simmer|sit|smoke|soak|stand|steam|steep|stew|stir|stir-fry|sweat|toast|warm|whip|whisk|` +
  // "continue cooking", but not "boiling water" or "baking sheet".
  String.raw`(?:baking|boiling|cooking|roasting|simmering)(?!\s+(?:dish|liquid|mat|oil|pan|powder|rack|sheet|soda|spray|time|tray|water|wine))`;

const VERB = new RegExp(String.raw`(?<![\w-])(?:${COOKING_VERBS})(?![\w-])`, "gi");

/** "medium heat", "a boil" and "the roast" are things, unless the word opens an instruction. */
const ALSO_NOUNS = new Set(["boil", "brown", "cream", "heat", "roast", "steam", "stew", "toast"]);

/** "a whisk", "the rest" */
const AFTER_ARTICLE = /\b(?:an?|the|your)\s+$/i;

/** "until set" and "until cool" say when to stop, not what the time is for. */
const CONDITION = /\buntil\b(?:(?!\bthen\b)[^,;.])*/gi;

const OPENS_INSTRUCTION = /(?:^|[,;:.(]|\b(?:and|then|or|let|to))\s*$/i;

/** Where the words that say what the time is for end: "Simmer the sauce | over low heat". */
const LABEL_END =
  /[,;:.(]|\s(?:until|over|on|in|into|at|with|for|from|by|about|around|another|and|or|then|uncovered|covered|without|undisturbed|while|approximately|roughly|an additional|at least|a? ?minimum)\b/i;

const LABEL_LENGTH = 32;

function readNumber(text: string): number {
  return NUMBER_WORDS.get(text.toLowerCase().replaceAll(/\s+/g, " ")) ?? readAmount(text);
}

function readTimes(text: string): readonly WrittenTime[] {
  const times: UnitTime[] = [];

  for (const match of text.matchAll(TIME)) {
    const [whole, low, high, halfBefore, unitName, halfAfter] = match;
    const amount = readNumber(high) + (halfBefore || halfAfter ? 0.5 : 0);
    const unit = unitName[0].toLowerCase();
    const size = UNIT_SECONDS.get(unit) ?? 0;

    // "5 minute rice" names a thing; "1 1/2 hour" is only sloppy.
    if (/^(?:hour|minute|second)$/i.test(unitName) && amount >= 2) {
      continue;
    }

    const from = low === undefined ? amount : readNumber(low);

    const time = {
      start: match.index,
      end: match.index + whole.length,
      seconds: Math.round(Math.min(from, amount) * size),
      maxSeconds: from < amount ? Math.round(amount * size) : null,
      unit,
    };

    const previous = times.at(-1);
    const gap = previous ? text.slice(previous.end, time.start) : "";

    // "1 hour and 15 minutes"
    if (
      previous?.maxSeconds === null &&
      time.maxSeconds === null &&
      size < (UNIT_SECONDS.get(previous.unit) ?? 0) &&
      /^,?\s*(?:and\s+)?$/i.test(gap)
    ) {
      times[times.length - 1] = {
        ...previous,
        end: time.end,
        seconds: previous.seconds + time.seconds,
      };
    } else {
      times.push(time);
    }
  }

  const joined: WrittenTime[] = [];

  // "45 minutes to 1 hour 15 minutes"
  for (const time of times) {
    const previous = joined.at(-1);

    if (
      previous?.maxSeconds === null &&
      time.maxSeconds === null &&
      time.seconds > previous.seconds &&
      /^\s*(?:-|–|—|to)\s*$/i.test(text.slice(previous.end, time.start))
    ) {
      joined[joined.length - 1] = { ...previous, end: time.end, maxSeconds: time.seconds };
    } else {
      joined.push(time);
    }
  }

  return joined;
}

function shorten(text: string): string {
  const words = text
    .replaceAll(/\s+/g, " ")
    .replace(/^[\s(]+/, "")
    .trim();

  if (words.length <= LABEL_LENGTH) {
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  // Japanese, a long link and similar text may have no space to cut at.
  const space = words.lastIndexOf(" ", LABEL_LENGTH);
  const end = space === -1 ? LABEL_LENGTH : space;

  return `${shorten(words.slice(0, end).replace(/[\s,;:.]+$/, ""))}…`;
}

/** The words from a cooking verb to the end of what it acts on. Null when there is no verb. */
function describeAction(text: string, which: "first" | "last"): string | null {
  const actions = text.replaceAll(CONDITION, (condition) => " ".repeat(condition.length));

  const verbs = [...actions.matchAll(VERB)].filter(({ 0: word, index }) => {
    const before = actions.slice(0, index);

    return ALSO_NOUNS.has(word.toLowerCase())
      ? OPENS_INSTRUCTION.test(before)
      : !AFTER_ARTICLE.test(before);
  });

  const verb = verbs.at(which === "first" ? 0 : -1);

  if (!verb) {
    return null;
  }

  const rest = text.slice(verb.index + verb[0].length);
  const end = rest.search(LABEL_END);

  return shorten(verb[0] + (end === -1 ? rest : rest.slice(0, end)));
}

function lastSentence(text: string): string {
  return text.slice(Math.max(...[". ", "! ", "? ", ": "].map((end) => text.lastIndexOf(end) + 1)));
}

/**
 * The times a step asks for: its saved duration, and the clear ones in its text. Unclear times are
 * left out, because a wrong timer is worse than none.
 */
export function findStepTimers(text: string, duration: number | null): readonly StepTimer[] {
  // "1-1/2 hours" is one and a half. Same length, so positions still fit the original text.
  const plain = text.replaceAll(
    new RegExp(String.raw`(?<![\d/⁄.,])(\d+)-(?=\d+[/⁄]\d|${GLYPH})`, "g"),
    "$1 ",
  );

  const written = readTimes(plain).flatMap<StepTimer>((time) => {
    const before = plain.slice(0, time.start);
    const after = plain.slice(time.end);
    const sentence = lastSentence(before);
    const action = describeAction(sentence, "last");

    if (
      time.seconds <= 0 ||
      time.seconds > LONGEST_SECONDS ||
      NOT_A_START.test(before) ||
      (action === null && COUNTS_BACK.test(after))
    ) {
      return [];
    }

    const each = REPEATED.exec(after)?.[1];

    return [
      {
        label: action ?? shorten(plain.slice(time.start - sentence.length)),
        seconds: time.seconds,
        maxSeconds: time.maxSeconds,
        each: each ? `per ${each.toLowerCase()}` : null,
      },
    ];
  });

  const timers = written.filter(
    (timer, index) =>
      written.findIndex(
        (other) =>
          other.label === timer.label &&
          other.seconds === timer.seconds &&
          other.maxSeconds === timer.maxSeconds,
      ) === index,
  );

  const whole = (duration ?? 0) * 60;

  if (
    whole <= 0 ||
    timers.some((timer) => timer.seconds <= whole && whole <= (timer.maxSeconds ?? timer.seconds))
  ) {
    return timers;
  }

  return [
    {
      label: timers.length > 0 ? "Whole step" : (describeAction(plain, "first") ?? shorten(plain)),
      seconds: whole,
      maxSeconds: null,
      each: null,
    },
    ...timers,
  ];
}

function describeSeconds(seconds: number): string {
  const parts = [
    [Math.floor(seconds / 3600), "hr"],
    [Math.floor((seconds % 3600) / 60), "min"],
    [seconds % 60, "sec"],
  ] as const;

  return parts.flatMap(([amount, unit]) => (amount > 0 ? [`${amount} ${unit}`] : [])).join(" ");
}

/** "25–30 min", "1 hr 30 min", "45 min – 1 hr". */
export function describeTime({ seconds, maxSeconds }: Omit<StepTimer, "label" | "each">): string {
  if (maxSeconds === null) {
    return describeSeconds(seconds);
  }

  const [low, high] = [describeSeconds(seconds), describeSeconds(maxSeconds)];
  const [lowAmount, lowUnit, ...lowRest] = low.split(" ");
  const [, highUnit, ...highRest] = high.split(" ");

  return lowUnit === highUnit && lowRest.length === 0 && highRest.length === 0
    ? `${lowAmount}–${high}`
    : `${low} – ${high}`;
}
