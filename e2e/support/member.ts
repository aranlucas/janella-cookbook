/** Set only for playwright.deployment.config.ts, whose database the tests do not control. */
export const DEPLOYED = Boolean(process.env.PLAYWRIGHT_BASE_URL);

/** Signs sessions in the isolated suite. The app under test and the member setup must agree on it. */
export const AUTH_SECRET = "isolated-e2e-signing-secret-not-used-anywhere-else";

/** The cook who shares recipes in the isolated suite. */
export const MEMBER = { name: "Ana Tester", state: "playwright/.cache/member.json" } as const;

/** A cook whose name a test changes, so no other test may rely on it. */
export const RENAMED_MEMBER = {
  name: "Before Rename",
  state: "playwright/.cache/renamed-member.json",
} as const;

/** A second cook, for checking that one member cannot change another's recipe. */
export const OTHER_MEMBER = {
  name: "Marcus Tester",
  state: "playwright/.cache/other-member.json",
} as const;
