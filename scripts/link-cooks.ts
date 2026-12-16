// Prisma migrate cannot validate a private per-deployment ID mapping or preview missing links.
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { prisma } from "../lib/prisma";
import { mappingSchema, planLinks, MappingError, mappingDiagnostic } from "../lib/link-cooks";

const { values } = parseArgs({
  options: { file: { type: "string" }, write: { type: "boolean", default: false } },
});

if (!values.file) {
  throw new Error("Supply --file with the private mapping JSON path.");
}

try {
  const parsed = mappingSchema.safeParse(JSON.parse(await readFile(values.file, "utf8")));

  if (!parsed.success) {
    throw new MappingError("Expected an array of userId and sub pairs.");
  }

  const providerId = "sidequest";

  const count = await prisma.$transaction(
    async (tx) => {
      if (values.write) {
        await tx.$executeRaw`LOCK TABLE "user", "account" IN SHARE ROW EXCLUSIVE MODE`;
      }

      const users = await tx.user.findMany({ select: { id: true } });

      const existing = await tx.account.findMany({
        where: { providerId },
        select: { userId: true, accountId: true },
      });

      const pending = planLinks(
        parsed.data,
        users.map((user) => user.id),
        existing.map(({ userId, accountId }) => ({ userId, sub: accountId })),
      );

      if (values.write && pending.length) {
        await tx.account.createMany({
          data: pending.map(({ userId, sub }) => ({
            id: crypto.randomUUID(),
            userId,
            providerId,
            accountId: sub,
          })),
        });
      }

      return pending.length;
    },
    { isolationLevel: "Serializable" },
  );

  console.warn(values.write ? "Links inserted:" : "Dry run, links to insert:", count);
} catch (error) {
  console.error("Mapping failed.", mappingDiagnostic(error instanceof Error ? error : null));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
