import { inject } from "vitest";

// Database suites get the throwaway database from tests/support/database-setup.ts. Other suites
// get an address nothing listens on. The caller's own database is never used.
process.env.DATABASE_URL = inject("databaseUrl") ?? "postgresql://unit:unit@127.0.0.1:1/unit";

// Never discover the live provider when an operator runs tests with local credentials.
process.env.BETTER_AUTH_CLIENT_ID = "";

process.env.BETTER_AUTH_CLIENT_SECRET = "";
