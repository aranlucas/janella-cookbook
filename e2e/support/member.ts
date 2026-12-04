import { request } from "@playwright/test";

/** The cook who shares recipes in the isolated suite. */
export const MEMBER = { name: "Ana Tester", state: "playwright/.cache/member.json" } as const;

/** A second cook, for checking that one member cannot change another's recipe. */
export const OTHER_MEMBER = {
  name: "Marcus Tester",
  state: "playwright/.cache/other-member.json",
} as const;

export const MEMBER_PASSWORD = "kitchen-password-1";

export function uniqueEmail(label: string): string {
  return `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Creates an account through the public sign-up endpoint and saves its session. */
export async function signUpMember(baseURL: string, name: string, statePath: string) {
  const client = await request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL } });

  try {
    const response = await client.post("/api/auth/sign-up/email", {
      data: { name, email: uniqueEmail("member"), password: MEMBER_PASSWORD },
    });

    if (!response.ok()) {
      throw new Error(`Could not create the test member: ${response.status()}`);
    }

    await client.storageState({ path: statePath });
  } finally {
    await client.dispose();
  }
}
