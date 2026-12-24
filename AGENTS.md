# Repository instructions

- Do not modify `components/ui/` unless the user explicitly asks in the current thread.
- Use a local development database for schema changes. Migrations to Preview and Production are [applied by hand](README.md#deploy).
- Before handing off work, run [`pnpm check`](README.md#checks) (about a minute; needs Docker and Playwright's Chromium). It does not cover live provider imports or the deployed-preview checks.
- Validate server inputs with Zod before database operations; reuse `lib/validations.ts`. Do not add `any`; if inference requires suppression, use `@ts-expect-error` with the reason.
- Use `lib/errors.ts` for application errors. Server Actions return `ActionResult`; API routes respond through `lib/api-response.ts`.
- UI primitives use Base UI. Check the local component contract before assuming Radix-style `asChild` support.
- **Access:** every Server Action reads the session itself and never accepts a member as an argument. Hiding a control is not protection. Refuse visitors before any provider call. Never expose a member's email.
- **Intake and saving:** imports produce an editable draft, never a saved recipe or invented measurements. Failed saves, source switches and expired sessions keep the draft. Updates use an expected version, and retries must never create an extra recipe. External fetches must exclude private destinations, validate every redirect and pin the validated DNS result.
- **Embeddings:** if preprocessing, pooling or the provider implementation changes, increment the space version and reindex. Never relabel, pad or mix vectors between models. Do not switch back to `embeddinggemma-300m`: its only provider is retiring it.
- **Scripts:** before adding a script, use an existing tool's flag or config, a maintained plugin, a one-line package script, or a Vitest/Playwright assertion. A custom script is only for repository-specific behavior; its first comment says why no native option worked, it has a test, and the PR quotes that comment.
- **Libraries:** prefer a maintained, typed library already in dependencies. Give a reason for a new dependency, or for custom code that overlaps a library.

## Tests

- Before adding a test, name the specific behavior, a credible mistake it catches, and an independently justified expected result.
- Prefer small, fast tests; use integration or E2E tests for interactions isolated tests cannot establish. Cover async Server Components in Playwright.
- Assert observable contracts, not structure or copied implementation logic. Never delete or weaken a failing test to make the suite pass.
