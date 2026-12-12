// @vitest-environment node

import { Client } from "pg";
import { expect, test } from "vitest";
import { databaseConnection } from "@/lib/database-connection";

const url = "postgresql://app@db.example.org/cookbook?application_name=reader";

test("a custom trust certificate survives pg's connection string parsing", () => {
  const ca = "test certificate";
  const options = databaseConnection(`${url}&sslmode=verify-full`, ca);
  const client = new Client(options);

  expect(client.ssl).toMatchObject({ ca, rejectUnauthorized: true });
  expect(options.connectionString).toBe(url);
});

test.each([
  "sslmode=disable",
  "ssl=0",
  "sslrootcert=other.pem",
  "sslmode=verify-full&sslmode=no-verify",
])("refuses a conflicting %s option when a certificate is configured", (option) => {
  expect(() => databaseConnection(`${url}&${option}`, "test certificate")).toThrow(
    "DATABASE_SSL_CA",
  );
});

test("connections without a custom certificate retain the driver's own settings", () => {
  const connectionString = `${url}&sslmode=disable`;
  expect(databaseConnection(connectionString)).toEqual({ connectionString });
});
