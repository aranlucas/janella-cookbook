// @vitest-environment node
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, test } from "vitest";
import { z } from "zod";
import { GET } from "@/app/api/recipes/route";
import { prisma } from "@/lib/prisma";

const title = `Api listing ${randomUUID()}`;
const pageSchema = z.object({ data: z.array(z.object({ id: z.string() })) });

const list = (params: Readonly<Record<string, string>>) =>
  GET(
    new NextRequest(
      `http://localhost/api/recipes?${new URLSearchParams({ query: title, ...params }).toString()}`,
    ),
  );

beforeAll(async () => {
  await prisma.recipe.createMany({
    data: Array.from({ length: 30 }, (_, index) => ({
      title,
      slug: `${title}-${index}`,
      sourceType: "MANUAL" as const,
      searchText: title,
    })),
  });
});

afterAll(async () => {
  await prisma.recipe.deleteMany({ where: { title } });
});

// None of these recipes was ever cooked, so the requested sort alone cannot order them.
test("paging through recipes with equal sort values returns each one once", async () => {
  const pages = await Promise.all(
    Array.from({ length: 10 }, async (_, page) => {
      const response = await list({ sort: "cookCount", limit: "3", offset: String(page * 3) });

      return pageSchema.parse(await response.json()).data;
    }),
  );

  expect(new Set(pages.flat().map(({ id }) => id)).size).toBe(30);
});
