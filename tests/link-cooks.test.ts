// @vitest-environment node
import { test, expect } from "vitest";
import { planLinks } from "@/lib/link-cooks";

const mapping = [
  { userId: "a", sub: "one" },
  { userId: "b", sub: "two" },
];

const users = ["a", "b"];

test("only missing links are inserted on retry", () => {
  expect(planLinks(mapping, users, [])).toEqual(mapping);
  expect(planLinks(mapping, users, [mapping[0]])).toEqual([mapping[1]]);
  expect(planLinks(mapping, users, mapping)).toEqual([]);
});

test.each([
  [mapping.slice(1), []],
  [[mapping[0], mapping[0]], []],
  [[mapping[0], { userId: "b", sub: "one" }], []],
  [[mapping[0], { userId: "unknown", sub: "two" }], []],
  [mapping, [{ userId: "a", sub: "two" }]],
  [mapping, [{ userId: "a", sub: "another" }]],
])("rejects incomplete, duplicate or conflicting links %#", (input, existing) => {
  expect(() => planLinks(input, users, existing)).toThrow(/Duplicate|Provide exactly|conflict/);
});
