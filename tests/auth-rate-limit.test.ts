// @vitest-environment node
import { Pool } from "pg";
import { afterEach, expect, test, vi } from "vitest";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const { adapter } = await auth.$context;
const lookup = { model: "rateLimit", where: [{ field: "key", value: "example" }] };

// Exercise Better Auth and Prisma down to pg. Prisma maps a socket reset to P1017.
const reset = Object.assign(new Error("reset"), {
  code: "ECONNRESET",
  errno: -54,
  syscall: "read",
});

function mockDatabaseQuery() {
  const query = vi.fn().mockRejectedValue(reset);
  vi.spyOn(Pool.prototype, "query").mockImplementation(query);

  return query;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("a rate limit read recovers when the connection closes once", async () => {
  const query = mockDatabaseQuery();
  query.mockRejectedValueOnce(reset).mockResolvedValue({
    fields: [
      { name: "id", dataTypeID: 25 },
      { name: "key", dataTypeID: 25 },
      { name: "count", dataTypeID: 23 },
      { name: "lastRequest", dataTypeID: 20 },
    ],
    rows: [["id", "example", 3, "1000"]],
  });

  await expect(adapter.findMany(lookup)).resolves.toMatchObject([{ key: "example", count: 3 }]);
  expect(query).toHaveBeenCalledTimes(2);
});

test("a permanent rate limit read error fails immediately", async () => {
  const query = mockDatabaseQuery().mockRejectedValue(
    Object.assign(new Error("denied"), { code: "42501", severity: "ERROR" }),
  );

  await expect(adapter.findMany(lookup)).rejects.toMatchObject({ code: "P2039" });
  expect(query).toHaveBeenCalledTimes(1);
});

test("a persistent connection failure still rejects after four retries", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const query = mockDatabaseQuery();
  await Promise.all([
    expect(adapter.findMany(lookup)).rejects.toMatchObject({ code: "P1017" }),
    vi.runAllTimersAsync(),
  ]);
  expect(query).toHaveBeenCalledTimes(5);
});

test("an ambiguous counter increment is never replayed", async () => {
  const query = mockDatabaseQuery();
  await expect(
    adapter.incrementOne({
      model: "rateLimit",
      where: [{ field: "id", value: "example" }],
      increment: { count: 1 },
    }),
  ).rejects.toMatchObject({ code: "P1017" });
  expect(query).toHaveBeenCalledTimes(1);
});

test("other auth reads and the shared client keep their original behavior", async () => {
  const query = mockDatabaseQuery();
  await expect(adapter.findMany({ model: "session" })).rejects.toMatchObject({ code: "P1017" });
  await expect(prisma.rateLimit.findMany()).rejects.toMatchObject({ code: "P1017" });
  expect(query).toHaveBeenCalledTimes(2);
});
