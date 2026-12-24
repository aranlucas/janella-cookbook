interface NamedIngredient {
  readonly id: string;
  readonly name: string;
  readonly group: string | null;
}

interface StepText {
  readonly text: string;
  readonly group: string | null;
}

interface KnownIngredient {
  readonly id: string;
  readonly group: string;
  readonly position: number;
  /** Every word of the name, for telling "olive oil" from "sesame oil". */
  readonly words: ReadonlySet<string>;
  /** Whole names: "olive oil", or both halves of "salt and black pepper". */
  readonly names: ReadonlySet<string>;
  /** Ways a step may shorten the name: "extra-virgin olive oil" is also "olive oil" and "oil". */
  readonly endings: ReadonlySet<string>;
  /** "chicken" for "chicken thighs", used only when no other ingredient claims the word. */
  readonly nicknames: ReadonlySet<string>;
}

/** How an ingredient is prepared or sold. Steps drop these, so they never decide a match. */
const DESCRIPTORS = new Set(
  (
    "a about additional all and any as baby bone boneless chopped coarse coarsely cold cooked crushed cubed diced " +
    "dried dry extra fine finely firmly flaky fresh freshly frozen full-fat garnish good grated grilled halved " +
    "homemade hot in jumbo kosher large lean lightly loosely low-fat low-sodium medium melted minced more needed of " +
    "old-fashioned on optional organic packed peeled pinch pitted plain plus pure raw rich ripe roasted roughly " +
    "serving shredded skin skin-on skinless sliced small smoked softened squeezed store-bought table taste the " +
    "thick thin thinly to toasted torn trimmed unsalted warm whole with"
  ).split(" "),
);

/** Amounts some imports leave in the name: "tablespoons/200 grams unsalted butter". */
const MEASURES = new Set(
  (
    "bag bottle box bunch can container cup dozen g gram handful inch jar kg kilogram lb liter milliliter ml ounce " +
    "oz package packet pint pound quart tablespoon tbsp teaspoon tsp"
  ).split(" "),
);

/** Parts and shapes. "thighs" alone says little, so the word before them names the ingredient. */
const PARTS = new Set(
  (
    "bean breast brisket bulb cheese chuck clove cutlet drumstick extract fillet filet floret head kernel leaf leg " +
    "loin mince noodle pasta piece rib roast root seed shoulder sirloin spear sprig stalk steak stick tenderloin " +
    "thigh wedge wing"
  ).split(" "),
);

/** Too vague to name an ingredient by itself: "half of the", "the sauce", "add the seasoning". */
const VAGUE = new Set(
  (
    "dough dressing filling half head ingredient juice leaf marinade mix paste piece powder sauce seasoning " +
    "tip topping"
  ).split(" "),
);

/**
 * Kinds that make a different ingredient. A step's "black pepper" is not the list's "bell pepper",
 * and "peanut butter" is not "butter".
 */
const KINDS = new Set(
  (
    "almond apple avocado balsamic beef bell black brown butter canola cashew chicken chile chili cider coconut corn " +
    "cottage cream fish garlic goat green heavy lemon lime maple mustard oat olive onion orange oyster peanut " +
    "potato powdered purple red rice sesame sour soy sweet tomato vegetable white wine yellow"
  ).split(" "),
);

/** After these, the ingredient was already added: "flour mixture". Or it is a tool: "rice cooker". */
const NOT_THE_INGREDIENT = new Set(
  (
    "batter bath boiler cooker cutter dish dough grinder knife masher mill mix mixture pan peeler pot press " +
    "reamer sauce sheet spray squeezer steamer syrup tin wash"
  ).split(" "),
);

/** How far from another ingredient of the step a repeated one may be listed to be the right one. */
const NEARBY = 2;

function singular(word: string): string {
  if (/(?:lea|hal|loa)ves$/.test(word)) {
    return word.replace(/ves$/, "f");
  }

  if (word.length < 4 || /(?:ss|us|is)$/.test(word)) {
    return word;
  }

  return word
    .replace(/ies$/, "y")
    .replace(/(sh|ch|x|ss|o)es$/, "$1")
    .replace(/s$/, "");
}

/** Lowercase words without accents. Punctuation is kept as its own entry, so names never span it. */
function readWords(text: string): readonly string[] {
  const plain = text
    .normalize("NFD")
    .replaceAll(/\p{Mark}/gu, "")
    .toLowerCase()
    .replaceAll(/[’']s?\b|[’']/g, "");

  return (plain.match(/[a-z]+(?:-[a-z]+)*|[^\sa-z]+/g) ?? []).map(singular);
}

/** Whole phrases, without the ones too vague to name anything. */
function readPhrases(list: readonly (readonly string[])[]): ReadonlySet<string> {
  return new Set(
    list.flatMap((words) => {
      const phrase = words.join(" ");

      return phrase === "" || VAGUE.has(phrase) ? [] : [phrase];
    }),
  );
}

/** "olive oil" and "oil" for ["olive", "oil"]. */
function readEndings(words: readonly string[]): readonly (readonly string[])[] {
  return words.map((_word, start) => words.slice(start));
}

function readIngredient(ingredient: NamedIngredient, position: number): KnownIngredient {
  const parts = ingredient.name
    .replaceAll(/\([^)]*\)|\bfor\b.*/gi, " ")
    .split(/,|\bor\b|\s&\s|(?<!\bhalf )\band\b/i)
    .map((part) => readWords(part).filter((word) => /^[a-z]/.test(word)))
    .map((words) => words.filter((word) => !DESCRIPTORS.has(word) && !MEASURES.has(word)))
    // "beef or chicken broth" is no beef, and "white or brown miso" is no "white".
    .filter(
      (words, index, all) =>
        words.length > 0 &&
        !(
          words.length === 1 &&
          KINDS.has(words[0]) &&
          words[0] !== "butter" &&
          all[index + 1]?.[1]
        ),
    );

  const endings = parts.flatMap(readEndings);

  const nicknames = parts.flatMap((words) =>
    words.length > 1 && PARTS.has(words.at(-1) ?? "") ? [words.slice(0, -1)] : [],
  );

  return {
    id: ingredient.id,
    group: ingredient.group?.trim().toLowerCase() ?? "",
    position,
    words: new Set(readWords(ingredient.name)),
    names: readPhrases(parts),
    endings: readPhrases(endings),
    nicknames: readPhrases(nicknames.flatMap(readEndings)),
  };
}

interface Mention {
  readonly candidates: readonly KnownIngredient[];
}

/** Each place the step names an ingredient, with every ingredient it could mean. */
function readMentions(text: string, known: readonly KnownIngredient[]): readonly Mention[] {
  const words = readWords(text);
  const longest = Math.max(1, ...known.flatMap((item) => [...item.endings].map(countWords)));
  const mentions: Mention[] = [];

  for (let start = 0; start < words.length; start += 1) {
    for (let length = Math.min(longest, words.length - start); length > 0; length -= 1) {
      const phrase = words.slice(start, start + length).join(" ");
      const candidates = findCandidates(phrase, words[start - 1], known);

      if (candidates.length > 0) {
        const next = words[start + length];
        const isVerb = phrase === "cream" && /^(?:the|together|butter)$/.test(next ?? "");

        if (!isVerb && !NOT_THE_INGREDIENT.has(next ?? "")) {
          mentions.push({ candidates });
        }

        start += length - 1;
        break;
      }
    }
  }

  return mentions;
}

function countWords(phrase: string): number {
  return phrase.split(" ").length;
}

function findCandidates(
  phrase: string,
  before: string | undefined,
  known: readonly KnownIngredient[],
): readonly KnownIngredient[] {
  const kind = before !== undefined && KINDS.has(before) ? before : null;
  const fits = (item: KnownIngredient) => kind === null || item.words.has(kind);
  const named = known.filter((item) => item.names.has(phrase) && fits(item));

  if (named.length > 0) {
    return named;
  }

  const ending = known.filter((item) => item.endings.has(phrase) && fits(item));

  return ending.length > 0
    ? ending
    : known.filter((item) => item.nicknames.has(phrase) && fits(item));
}

/** The one ingredient of the candidates that belongs to this step, or null when it is unclear. */
function chooseCandidate(
  candidates: readonly KnownIngredient[],
  group: string,
  certain: readonly KnownIngredient[],
): KnownIngredient | null {
  const sameGroup = candidates.filter((item) => group !== "" && item.group === group);
  const possible = sameGroup.length > 0 ? sameGroup : candidates;

  if (possible.length === 1) {
    return possible[0];
  }

  // Butter for the dough and butter for the icing: the one listed among this step's others.
  const [best, second] = possible
    .map((item) => ({
      item,
      neighbors: certain.filter((other) => Math.abs(other.position - item.position) <= NEARBY)
        .length,
    }))
    .toSorted((a, b) => b.neighbors - a.neighbors);

  return best.neighbors > second.neighbors * 2 ? best.item : null;
}

/**
 * The ingredients each step names, as ingredient IDs in list order. It compares words only: a name
 * that could mean two ingredients is left out, because a wrong amount is worse than none.
 */
export function matchStepIngredients(
  steps: readonly StepText[],
  ingredients: readonly NamedIngredient[],
): readonly (readonly string[])[] {
  const known = ingredients.map(readIngredient);

  return steps.map((step) => {
    const group = step.group?.trim().toLowerCase() ?? "";
    const mentions = readMentions(step.text, known);

    const certain = mentions.flatMap(
      ({ candidates }) => chooseCandidate(candidates, group, []) ?? [],
    );

    const used = new Set(
      mentions.flatMap(({ candidates }) => chooseCandidate(candidates, group, certain)?.id ?? []),
    );

    return ingredients.flatMap((ingredient) => (used.has(ingredient.id) ? [ingredient.id] : []));
  });
}
