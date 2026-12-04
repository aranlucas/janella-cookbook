import type { FullConfig } from "@playwright/test";
import { MEMBER, OTHER_MEMBER, signUpMember } from "./member";

// Sharing needs an account. Two are created once per run so specs never race the sign-up
// rate limit. The deployment config replaces this setup: live checks never create accounts.
export default async function setup(config: FullConfig) {
  const { baseURL } = config.projects[0].use;

  if (!baseURL) {
    throw new TypeError("A base URL is required to create the test members.");
  }

  await signUpMember(baseURL, MEMBER.name, MEMBER.state);
  await signUpMember(baseURL, OTHER_MEMBER.name, OTHER_MEMBER.state);
}
