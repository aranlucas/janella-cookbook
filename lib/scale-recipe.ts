// Quantity libraries return a number. This keeps what the cook wrote around it: ranges, trailing
// text, and fractions or decimals. The forms match the ones lib/imports/ingredient-line.ts saves.
/** The most servings the scaler accepts; amounts above it are left as written. */
export const MAX_SERVINGS = 1000;

const GLYPHS = new Map([
  ["⅛", 1 / 8],
  ["⅙", 1 / 6],
  ["¼", 1 / 4],
  ["⅓", 1 / 3],
  ["⅜", 3 / 8],
  ["½", 1 / 2],
  ["⅝", 5 / 8],
  ["⅔", 2 / 3],
  ["¾", 3 / 4],
  ["⅚", 5 / 6],
  ["⅞", 7 / 8],
]);

const WRITTEN = ["1/8", "1/6", "1/4", "1/3", "3/8", "1/2", "5/8", "2/3", "3/4", "5/6", "7/8"];
export const GLYPH = `[${[...GLYPHS.keys()].join("")}]`;

const FRACTION = String.raw`(?:\d+[/⁄]\d+|${GLYPH})`;

/** Match a mixed number like "1-1/2" or "1-½" before considering the hyphen a range. */
export const AMOUNT = String.raw`(?:(?:\d+\s+|[1-9]\d*-)?${FRACTION}|\d+(?:[.,]\d+)*(?:\s*${GLYPH})?)`;
const RANGE = String.raw`(${AMOUNT})(?:(\s*(?:-|–|—|\bto\b)\s*)(${AMOUNT}))?`;

/** Other numbers ("1 cup + 2 tbsp") or a size ("2-inch") mean the first number is not the amount. */
const QUANTITY = new RegExp(String.raw`^\s*${RANGE}(?!-|\s*${GLYPH})((?:[^\d(]|\([^)]*\))*)$`, "i");
const FIRST_AMOUNT = new RegExp(RANGE, "i");

/** What follows a size, like "9-inch", "9x13" or "12-ounce": the pan or the jar, not the yield. */
const AFTER_SIZE =
  /^(?:x\d|["”″]|\s*-?\s*(?:inch|cm\b)|-(?:oz|ounce|cup|pint|quart|pound|lb|gram|g\b|ml\b))/i;

/** Close enough to a kitchen fraction to write it as one. */
const TOLERANCE = 0.01;

export function readAmount(text: string): number {
  // "1,000" groups thousands; "1,5" is a decimal comma.
  const plain = text
    .replace("-", " ")
    .replaceAll(/,(?=\d{3}(?!\d))/g, "")
    .replace(",", ".");

  const glyph = GLYPHS.get(plain.slice(-1));
  const parts = (glyph === undefined ? plain : plain.slice(0, -1)).trim().split(/\s+/);

  return parts.reduce((total, part) => {
    const [top, bottom = "1"] = part.split(/[/⁄]/);

    return total + Number(top) / Number(bottom);
  }, glyph ?? 0);
}

/** Write a scaled amount the way the original was written, rounded to what a cook can measure. */
function writeAmount(value: number, original: string): string {
  if (value >= 100) {
    return String(Math.round(value));
  }

  const rounded = String(Number(value.toPrecision(3)));
  const separator = /\d([.,])\d/.exec(original)?.[1];

  if (separator) {
    return rounded.replace(".", separator);
  }

  const whole = Math.floor(value + TOLERANCE);
  const rest = value - whole;

  if (whole > 0 && Math.abs(rest) < TOLERANCE) {
    return String(whole);
  }

  const index = [...GLYPHS.values()].findIndex((size) => Math.abs(size - rest) < TOLERANCE);

  if (index === -1) {
    return rounded;
  }

  return new RegExp(GLYPH).test(original)
    ? `${whole || ""}${[...GLYPHS.keys()][index]}`
    : `${whole || ""} ${WRITTEN[index]}`.trim();
}

function readFirstAmount(text: string): number | null {
  const [, low, , high] = FIRST_AMOUNT.exec(text) ?? [];

  if (!low || (high && !Number.isFinite(readAmount(high)))) {
    return null;
  }

  const value = readAmount(low);

  return value > 0 && Number.isFinite(value) ? value : null;
}

function scaleFirstAmount(text: string, factor: number): string {
  if (readFirstAmount(text) === null) {
    return text;
  }

  return text.replace(FIRST_AMOUNT, (_match, low: string, separator?: string, high?: string) =>
    [low, high]
      .flatMap((amount) => (amount ? [writeAmount(readAmount(amount) * factor, amount)] : []))
      .join(separator),
  );
}

/** Scale "2", "1 1/2", "½" or "2-3". Text without a clear amount, like "to taste", is unchanged. */
export function scaleQuantity(quantity: string, factor: number): string {
  return factor !== 1 && QUANTITY.test(quantity) ? scaleFirstAmount(quantity, factor) : quantity;
}

/** "Makes one 9-inch pie" gives its yield as a word, and only its size as a number. */
function startsWithSize(servings: string): boolean {
  const match = FIRST_AMOUNT.exec(servings);

  return match !== null && AFTER_SIZE.test(servings.slice(match.index + match[0].length));
}

/** The number a recipe is written for: 4 for "4 servings" or "Serves 4-6". Null without one. */
export function readServings(servings: string | null | undefined): number | null {
  return servings && !startsWithSize(servings) ? readFirstAmount(servings) : null;
}

/** Scale the yield in its own words: "Serves 4-6" doubles to "Serves 8-12". */
export function scaleServings(servings: string, factor: number): string {
  return factor === 1 || startsWithSize(servings) ? servings : scaleFirstAmount(servings, factor);
}
