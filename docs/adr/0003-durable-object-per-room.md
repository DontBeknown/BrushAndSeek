# Run one Cloudflare Durable Object per room

Route each lobby and its successive matches to one SQLite-backed Durable Object through a Cloudflare Worker. This keeps decisions about simultaneous guesses and switches in one place, and the light workload fits the preliminary request and duration estimates. We accept Cloudflare-specific connection and storage code over a shared Node.js process on Render Free, which can take about a minute to wake after idle periods.
