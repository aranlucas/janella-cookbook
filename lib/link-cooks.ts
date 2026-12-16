import { z } from "zod";

const identifier = z
  .string()
  .min(1)
  .refine((value) => value === value.trim());

export const mappingSchema = z.array(z.strictObject({ userId: identifier, sub: identifier }));

type Mapping = z.infer<typeof mappingSchema>;

export function planLinks(mapping: Mapping, userIds: string[], existing: Mapping) {
  const byUser = new Map(mapping.map((row) => [row.userId, row.sub]));
  const subjects = new Set(mapping.map((row) => row.sub));

  if (byUser.size !== mapping.length || subjects.size !== mapping.length) {
    throw new Error("Duplicate user ID or subject.");
  }

  if (userIds.length !== mapping.length || userIds.some((id) => !byUser.has(id))) {
    throw new Error("Provide exactly one mapping for every local user.");
  }

  const linked = new Set(existing.map((row) => row.userId));

  if (
    linked.size !== existing.length ||
    existing.some((row) => byUser.get(row.userId) !== row.sub)
  ) {
    throw new Error("Existing shared account links conflict with the mapping.");
  }

  return mapping.filter((row) => !linked.has(row.userId));
}
