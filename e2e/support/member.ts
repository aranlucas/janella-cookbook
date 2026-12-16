/** The cook who shares recipes in the isolated suite. */
export const MEMBER = { name: "Ana Tester", state: "playwright/.cache/member.json" } as const;

/** A second cook, for checking that one member cannot change another's recipe. */
export const OTHER_MEMBER = {
  name: "Marcus Tester",
  state: "playwright/.cache/other-member.json",
} as const;
