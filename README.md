# Load Balancer

A round-robin HTTP load balancer built with Bun. It forwards requests to 50 backend servers and skips any that are down.

## How it works

- **Round-robin** — requests are spread across healthy backends in order.
- **Health checks** — healthy servers are checked every 10s, dead ones every 2s.
- **Failover** — if a backend fails mid-request, it is marked down and the next one is tried.
- Returns **502** when no healthy backend is available.

## Key points

- Backends: ports `9000–9049`
- Load balancer: port `3000` (set with `PORT`)
- Health check timeouts: 2s

## Run

```bash
bun install          # install dependencies
bun run dev          # start the load balancer
bun src/server.ts    # start the 50 test backends (one randomly dies every 3s)
bun src/loadtest.ts  # send 5000 requests to check distribution
```

Built with [Bun](https://bun.com).
