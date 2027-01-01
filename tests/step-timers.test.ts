// @vitest-environment node
import { describe, expect, test } from "vitest";
import { describeTime, findStepTimers } from "@/lib/cook-mode/step-timers";

const shown = (text: string, duration: number | null = null) =>
  findStepTimers(text, duration).map((timer) =>
    [describeTime(timer), timer.each, `(${timer.label})`].filter(Boolean).join(" "),
  );

// Expected values are read from each sentence the way a cook would set a kitchen timer.
describe("times written in a step", () => {
  test.each([
    ["Simmer 10 minutes.", ["10 min (Simmer)"]],
    ["Bake 25 to 30 minutes.", ["25–30 min (Bake)"]],
    ["Bake for 25-30 mins", ["25–30 min (Bake)"]],
    ["Boil 5 or 6 minutes.", ["5–6 min (Boil)"]],
    // Mixed numbers, not "1" and "1/2 hours", and not a range from 1 to 1/2.
    ["Braise for 1 1/2 hours.", ["1 hr 30 min (Braise)"]],
    ["Braise for 1-1/2 hours.", ["1 hr 30 min (Braise)"]],
    ["Braise for 1 ½ hours.", ["1 hr 30 min (Braise)"]],
    ["Braise 1 1/2 to 2 hours.", ["1 hr 30 min – 2 hr (Braise)"]],
    ["Roast for 1 hour and 15 minutes.", ["1 hr 15 min (Roast)"]],
    ["Roast 45 minutes to 1 hour.", ["45 min – 1 hr (Roast)"]],
    ["Chill for half an hour.", ["30 min (Chill)"]],
    ["Chill for an hour and a half.", ["1 hr 30 min (Chill)"]],
    ["Cook for another minute.", ["1 min (Cook)"]],
    ["Cook for 1 to 2 more minutes.", ["1–2 min (Cook)"]],
    ["Knead for ten minutes.", ["10 min (Knead)"]],
    ["Stir for 30 seconds.", ["30 sec (Stir)"]],
    ["Sear 2 minutes per side.", ["2 min per side (Sear)"]],
    ["Grill 4 to 5 minutes on each side.", ["4–5 min per side (Grill)"]],
  ])("%s", (text, expected) => {
    expect(shown(text)).toEqual(expected);
  });

  test("an oven temperature is not a time", () => {
    expect(shown("Bake at 350 degrees.")).toEqual([]);
    expect(shown("Bake at 350 degrees for 20 minutes.")).toEqual(["20 min (Bake)"]);
  });

  test.each([
    "Stir every 5 minutes.",
    "Keeps for up to 2 hours.",
    "Baste during the last 10 minutes.",
    "Take the steak out 30 minutes before cooking.",
    "Serve with the 30-minute marinara.",
    "Add 2 cups of 5 minute oats.",
    "Chill overnight or for 3 days.",
    "Cook for a few minutes.",
    "Add the second half.",
    "Simmer until thick.",
  ])("no timer for: %s", (text) => {
    expect(shown(text)).toEqual([]);
  });

  test("a rest before serving is still a timer", () => {
    expect(shown("Let the roast rest 10 minutes before slicing.")).toEqual(["10 min (Rest)"]);
  });

  test("each time says what it is for", () => {
    expect(
      shown(
        "Reduce the heat and cook the onions over medium heat until soft, 8 minutes. " +
          "Add stock, bring to a boil, then simmer, stirring often, for 20 minutes.",
      ),
    ).toEqual(["8 min (Cook the onions)", "20 min (Simmer)"]);
  });
});

describe("a step's saved duration", () => {
  test("gets a timer when the text gives no time", () => {
    expect(shown("Simmer the sauce until thick.", 15)).toEqual(["15 min (Simmer the sauce)"]);
  });

  test("is not repeated when the text already says it", () => {
    expect(shown("Simmer 15 minutes.", 15)).toEqual(["15 min (Simmer)"]);
    expect(shown("Bake 25 to 30 minutes.", 30)).toEqual(["25–30 min (Bake)"]);
  });

  test("times the whole step beside the shorter times inside it", () => {
    expect(shown("Boil 5 minutes, then simmer 20 minutes.", 25)).toEqual([
      "25 min (Whole step)",
      "5 min (Boil)",
      "20 min (Simmer)",
    ]);
  });

  test("a long step without spaces is cut to one label", () => {
    expect(
      shown("鍋に水を入れて火にかけ沸騰したら麺を入れて時々かき混ぜながら茹でて湯を切る", 10),
    ).toEqual(["10 min (鍋に水を入れて火にかけ沸騰したら麺を入れて時々かき混ぜながら茹で…)"]);
  });

  test("zero is not a timer", () => {
    expect(shown("Serve.", 0)).toEqual([]);
  });
});
