process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/janella?schema=public";

// Never discover the live provider when an operator runs tests with local credentials.
process.env.BETTER_AUTH_CLIENT_ID = "";

process.env.BETTER_AUTH_CLIENT_SECRET = "";
