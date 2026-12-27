// @vitest-environment node

import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { persistRecipeEmbedding } from "@/lib/embedding-index";
import { hybridSearch } from "@/lib/search";
import { clearQueryEmbeddingCache } from "@/lib/query-embedding";
import { reindexRecipeEmbeddings } from "@/lib/reindex-embeddings";

interface BackendPid {
  readonly pid: number;
}

interface BlockedWriter {
  readonly blocked: boolean;
}

interface StoredEmbedding {
  readonly searchText: string;
  readonly vector: string;
}

interface VectorDimensions {
  readonly dimensions: number;
}

describe("versioned embedding database", () => {
  const cuisine = `embedding-test-${randomUUID()}`;
  const vector = Array.from({ length: 1024 }, () => 0.25);
  const legacy = Array.from({ length: 768 }, () => 0.25);
  let recipeId: string;

  beforeEach(async () => {
    const recipe = await prisma.recipe.create({
      data: {
        title: "Tomato toast",
        slug: randomUUID(),
        cuisine,
        sourceType: "MANUAL",
        searchText: "tomato toast",
      },
    });

    recipeId = recipe.id;
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockImplementation(() =>
        Promise.resolve(
          Response.json({
            model: "bge-m3",
            data: [{ index: 0, embedding: vector }],
          }),
        ),
      ),
    );
  });

  afterEach(async () => {
    await prisma.recipe.deleteMany({ where: { cuisine } });
    // Several tests search for "tomato" and count provider calls.
    clearQueryEmbeddingCache();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // Neither recipe contains "stew". A matching vector control makes a
  // silent keyword fallback or failure to evaluate the other row observable.
  async function addIndexedControl() {
    const control = await prisma.recipe.create({
      data: {
        title: "Rice",
        slug: randomUUID(),
        cuisine,
        sourceType: "MANUAL",
        searchText: "rice",
      },
    });

    await persistRecipeEmbedding(control.id, vector, "rice");

    return control.id;
  }

  async function vectorMatchIds() {
    const page = (await hybridSearch("stew", { cuisine: [cuisine] }))._unsafeUnwrap();
    expect(page.total).toBe(page.results.length);

    return page.results.map(({ recipe }) => recipe.id).toSorted();
  }

  test("never searches unversioned legacy vectors or another model's 768-dimensional vectors", async () => {
    await prisma.$executeRaw`UPDATE "Recipe" SET embedding = ${`[${legacy.join(",")}]`}::vector WHERE id = ${recipeId}`;
    await prisma.$executeRaw`
      INSERT INTO "RecipeEmbedding" ("recipeId", space, "searchText", embedding)
      VALUES (${recipeId}, 'embeddinggemma-300m:v1', 'tomato toast', ${`[${legacy.join(",")}]`}::vector)
    `;
    const controlId = await addIndexedControl();
    expect(await vectorMatchIds()).toEqual([controlId]);
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    expect(await vectorMatchIds()).toEqual([controlId, recipeId].toSorted());

    const oldRows = await prisma.$queryRaw<VectorDimensions[]>`
      SELECT vector_dims(embedding) AS dimensions FROM "Recipe" WHERE id = ${recipeId}
    `;

    expect(oldRows[0].dimensions).toBe(768);
  });

  test("ignores stale indexed text after an old or new app instance edits the recipe", async () => {
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    await prisma.recipe.update({ where: { id: recipeId }, data: { searchText: "potato soup" } });
    expect(await persistRecipeEmbedding(recipeId, vector, "tomato toast")).toBe(0);
    const controlId = await addIndexedControl();
    expect(await vectorMatchIds()).toEqual([controlId]);
    await persistRecipeEmbedding(recipeId, vector, "potato soup");
    expect(await vectorMatchIds()).toEqual([controlId, recipeId].toSorted());
  });

  test("an old writer blocked by a concurrent edit cannot overwrite the newer embedding", async () => {
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    const editor = new Client({ connectionString: process.env.DATABASE_URL });
    const observer = new Client({ connectionString: process.env.DATABASE_URL });
    await editor.connect();
    await observer.connect();
    let oldWriter = Promise.resolve(0);

    try {
      const { rows } = await editor.query<BackendPid>("SELECT pg_backend_pid() AS pid");
      await editor.query("BEGIN");
      await editor.query('UPDATE "Recipe" SET "searchText" = $1 WHERE id = $2', [
        "new toast",
        recipeId,
      ]);
      await editor.query(
        'UPDATE "RecipeEmbedding" SET "searchText" = $1, embedding = $2::vector WHERE "recipeId" = $3 AND space = $4',
        ["new toast", JSON.stringify(vector.map(() => 0.5)), recipeId, "bge-m3:v1"],
      );
      oldWriter = Promise.resolve(persistRecipeEmbedding(recipeId, vector, "tomato toast"));

      // Observe the actual lock wait rather than assuming a fixed delay schedules the writer.
      await vi.waitFor(
        async () => {
          const status = await observer.query<BlockedWriter>(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid)) AND query LIKE '%RecipeEmbedding%' AND pid <> pg_backend_pid()) AS blocked",
            [rows[0].pid],
          );

          expect(status.rows[0].blocked).toBe(true);
        },
        { timeout: 5000, interval: 25 },
      );
      await editor.query("COMMIT");
      expect(await oldWriter).toBe(0);

      const stored = await observer.query<StoredEmbedding>(
        'SELECT "searchText", embedding::text AS vector FROM "RecipeEmbedding" WHERE "recipeId" = $1 AND space = $2',
        [recipeId, "bge-m3:v1"],
      );

      expect(stored.rows[0].searchText).toBe("new toast");
      expect(JSON.parse(stored.rows[0].vector)).toEqual(vector.map(() => 0.5));
    } finally {
      await editor.query("ROLLBACK");
      await Promise.allSettled([oldWriter]);
      await editor.end();
      await observer.end();
    }
  });

  test("keyword pages keep their full count without contacting a provider before indexing", async () => {
    // Three matches put the last recipe beyond the two candidates used for ranking.
    await prisma.recipe.createMany({
      data: [1, 2].map((day) => ({
        title: `Tomato soup ${day}`,
        slug: randomUUID(),
        cuisine,
        sourceType: "MANUAL" as const,
        updatedAt: new Date(Date.UTC(2021, 0, day)),
      })),
    });
    const result = (await hybridSearch("tomato", { cuisine: [cuisine] }, 1, 2))._unsafeUnwrap();
    expect(result.total).toBe(3);
    expect(result.results.map(({ recipe }) => recipe.title)).toEqual(["Tomato soup 1"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("merged vector and keyword pages reach every match once and report the full count", async () => {
    // Three recipes match only by meaning, three only by keyword, and "Tomato toast" matches last
    // both ways. Being in both lists ranks it first, although it is beyond either list's first page.
    const similar = (zeros: number) => vector.map((value, index) => (index < zeros ? 0 : value));
    const unrelated = vector.map((value, index) => (index % 2 ? value : -value));

    await prisma.recipe.update({
      where: { id: recipeId },
      data: { updatedAt: new Date(Date.UTC(2020, 0, 1)) },
    });
    await persistRecipeEmbedding(recipeId, similar(400), "tomato toast");

    const others = await Promise.all(
      [1, 2, 3].flatMap((rank) =>
        [
          { searchText: `stew ${rank}`, embedding: similar(rank * 100) },
          { searchText: `tomato soup ${rank}`, embedding: unrelated },
        ].map(async ({ searchText, embedding }) => {
          const { id } = await prisma.recipe.create({
            data: {
              title: searchText,
              slug: randomUUID(),
              cuisine,
              sourceType: "MANUAL",
              searchText,
            },
          });

          await persistRecipeEmbedding(id, embedding, searchText);

          return id;
        }),
      ),
    );

    const pages = await Promise.all(
      [0, 1, 2, 3, 4, 5, 6, 7].map(async (offset) =>
        (await hybridSearch("tomato", { cuisine: [cuisine] }, 1, offset))._unsafeUnwrap(),
      ),
    );

    const ids = pages.flatMap(({ results }) => results.map(({ recipe }) => recipe.id));

    expect(pages.map(({ total }) => total)).toEqual(pages.map(() => 7));
    expect(pages.at(-1)?.results).toEqual([]);
    expect(ids[0]).toBe(recipeId);
    expect(ids.toSorted()).toEqual([recipeId, ...others].toSorted());
  });

  test("hybrid search skips stale vectors and uses a matching index as soon as it is ready", async () => {
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    await prisma.recipe.update({ where: { id: recipeId }, data: { searchText: "potato soup" } });
    const filters = { cuisine: [cuisine] };
    const stale = (await hybridSearch("potato", filters))._unsafeUnwrap();
    expect(stale.results.map(({ recipe }) => recipe.id)).toEqual([recipeId]);
    expect(fetch).not.toHaveBeenCalled();

    await persistRecipeEmbedding(recipeId, vector, "potato soup");
    // No keywords match. Only the freshly indexed vector can return this recipe.
    const indexed = (await hybridSearch("stew", filters))._unsafeUnwrap();
    expect(indexed.results.map(({ recipe }) => recipe.id)).toEqual([recipeId]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("a vector from another space or of the wrong width cannot enable hybrid ranking", async () => {
    await prisma.$executeRaw`
      INSERT INTO "RecipeEmbedding" ("recipeId", space, "searchText", embedding)
      VALUES
        (${recipeId}, 'embeddinggemma-300m:v1', 'tomato toast', ${`[${legacy.join(",")}]`}::vector),
        (${recipeId}, 'bge-m3:v1', 'tomato toast', ${`[${legacy.join(",")}]`}::vector)
    `;
    const match = (await hybridSearch("toast", { cuisine: [cuisine] }))._unsafeUnwrap();
    expect(match.results.map(({ recipe }) => recipe.id)).toEqual([recipeId]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("an accented cuisine filter excludes a vector from a different cuisine", async () => {
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    const filters = { cuisine: [`Créole-${cuisine}`] };
    const result = (await hybridSearch("toast", filters))._unsafeUnwrap();
    expect(result).toEqual({ results: [], total: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  test("vector-only pages keep the full count even past the last match", async () => {
    const controlId = await addIndexedControl();
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    const filters = { cuisine: [cuisine] };
    const first = (await hybridSearch("stew", filters, 1, 0))._unsafeUnwrap();
    const second = (await hybridSearch("stew", filters, 1, 1))._unsafeUnwrap();
    expect(first.results).toHaveLength(1);
    expect(second.results).toHaveLength(1);
    expect(first.total).toBe(2);
    expect(second.total).toBe(2);
    expect([first.results[0].recipe.id, second.results[0].recipe.id].toSorted()).toEqual(
      [recipeId, controlId].toSorted(),
    );
    const pastEnd = (await hybridSearch("stew", filters, 1, 2))._unsafeUnwrap();
    expect(pastEnd).toEqual({ results: [], total: 2 });
  });

  test("provider failure retains keyword search", async () => {
    await persistRecipeEmbedding(recipeId, vector, "tomato toast");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ error: { message: "Unavailable" } }, { status: 503 })),
    );
    const result = (await hybridSearch("tomato", { cuisine: [cuisine] }))._unsafeUnwrap();
    expect(result.results.map(({ recipe }) => recipe.id)).toContain(recipeId);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("backfill is dry by default and resumes without re-embedding completed recipes", async () => {
    // This database is isolated; other suites do not create recipes while this test runs.
    const dry = await reindexRecipeEmbeddings(10000);
    expect(dry).toMatchObject({ dryRun: true, indexed: 0 });
    expect(dry.candidates).toBeGreaterThan(0);
    expect(fetch).not.toHaveBeenCalled();
    const written = await reindexRecipeEmbeddings(10000, true);
    expect(written.indexed).toBeGreaterThan(0);
    const calls = vi.mocked(fetch).mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    await reindexRecipeEmbeddings(10000, true);
    expect(fetch).toHaveBeenCalledTimes(calls);
    expect(await vectorMatchIds()).toEqual([recipeId]);
  });
});
