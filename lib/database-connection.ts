export function databaseConnection(connectionString: string, ca?: string) {
  if (!ca) {
    return { connectionString };
  }

  // pg replaces the entire ssl object when it parses TLS options in the URL.
  // Keep verify-full in the environment so other clients also require verification.
  const url = new URL(connectionString);

  for (const [key, value] of url.searchParams) {
    if (key.startsWith("ssl") && !(key === "sslmode" && value === "verify-full")) {
      throw new Error("DATABASE_SSL_CA only supports sslmode=verify-full in DATABASE_URL");
    }
  }

  url.searchParams.delete("sslmode");

  return { connectionString: url.href, ssl: { ca, rejectUnauthorized: true } };
}
