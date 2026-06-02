/**
 * Placeholder landing page so the project runs immediately.
 * Generate the real dashboard (/dashboard) and buyer page (/drop/[slug]) with v0
 * using V0_PROMPT.md — the API contract below is what those pages call.
 */
export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "64px 24px", lineHeight: 1.6 }}>
      <h1 style={{ fontSize: 40, letterSpacing: -1, margin: 0 }}>Dibs</h1>
      <p style={{ color: "#555", marginTop: 4 }}>Exactly-once allocation, globally.</p>
      <p>
        Backend is live on Aurora DSQL. Generate the UI with <code>V0_PROMPT.md</code>. API:
      </p>
      <pre
        style={{
          background: "#0b0b0c",
          color: "#e6e6e6",
          padding: 16,
          borderRadius: 8,
          overflowX: "auto",
          fontSize: 13,
        }}
      >
        {`POST   /api/drops                      create a drop
PATCH  /api/drops/:id                  { status: 'live' | 'closed' }
GET    /api/drops/:id                  live status (strongly consistent)
POST   /api/reservations               reserve 1 unit  (header: Idempotency-Key)
POST   /api/reservations/:id/confirm   confirm -> order
DELETE /api/reservations/:id           release a hold
GET    /api/cron/sweep-holds           release expired holds (cron)`}
      </pre>
    </main>
  );
}
