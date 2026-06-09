/**
 * Aurora DSQL connection.
 *
 * DSQL authenticates with short-lived IAM tokens, not passwords. We mint a fresh
 * token per physical connection using @aws-sdk/dsql-signer. The AWS credentials
 * that sign the token come from Vercel's OIDC federation in production (no static
 * keys anywhere), and from the local AWS profile in dev.
 *
 * Two DSQL-specific connection rules we honour here:
 *   1. Sessions are capped at 1 hour -> we recycle connections well before that
 *      (maxLifetimeSeconds) so we never hit a hard server-side disconnect.
 *   2. Tokens are short-lived -> `password` is an async function, so every NEW
 *      connection gets a freshly-signed token instead of a cached one.
 */
import { Pool, type PoolClient } from "pg";
import { DsqlSigner } from "@aws-sdk/dsql-signer";

const endpoint = requireEnv("PGHOST"); // e.g. <cluster-id>.dsql.eu-central-1.on.aws
const region = process.env.AWS_REGION ?? "eu-central-1";
const roleArn = process.env.AWS_ROLE_ARN; // set in prod for Vercel OIDC

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

/** Credentials provider: Vercel OIDC in prod, default SDK chain (AWS profile) in dev. */
async function credentials() {
  if (roleArn && process.env.VERCEL) {
    // Lazy import so local dev / tests don't require the Vercel runtime package.
    const { awsCredentialsProvider } = await import("@vercel/functions/oidc");
    return awsCredentialsProvider({ roleArn });
  }
  return undefined; // -> AWS SDK default credential provider chain
}

/** Sign a fresh DSQL auth token. `admin` connects to db `postgres`. */
async function authToken(): Promise<string> {
  const creds = await credentials();
  const signer = new DsqlSigner({
    hostname: endpoint,
    region,
    ...(creds ? { credentials: creds } : {}),
  });
  // Use getDbConnectAuthToken() instead if you connect as a non-admin DB role.
  return signer.getDbConnectAdminAuthToken();
}

// Reuse one pool across warm serverless invocations.
declare global {
  // eslint-disable-next-line no-var
  var __dibsPool: Pool | undefined;
}

export const pool: Pool =
  global.__dibsPool ??
  new Pool({
    host: endpoint,
    port: 5432,
    database: "postgres",
    user: "admin",
    password: authToken, // async fn -> fresh IAM token on each new connection
    ssl: { rejectUnauthorized: true }, // DSQL requires TLS
    max: 5,
    idleTimeoutMillis: 20_000,
    maxLifetimeSeconds: 2_700, // recycle at 45 min, safely under DSQL's 60-min cap
    connectionTimeoutMillis: 8_000,
  });

if (process.env.NODE_ENV !== "production") global.__dibsPool = pool;

export type { PoolClient };
