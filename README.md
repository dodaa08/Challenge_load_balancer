# Load Balancer

A round-robin HTTP load balancer built with Bun. It forwards requests to 50 backend servers and skips any that are down.

## How it works

- **Round-robin** — requests are spread across healthy backends in order.
- **Health checks** — healthy servers are checked every 10s, dead ones every 2s.
- **Failover** — if a backend fails mid-request, it is marked down and the next one is tried.
- **Status** — `GET /status` lists healthy and dead backends.
- Backends echo POST bodies, so the load test can verify bodies aren't lost in proxying.
- Returns **502** when no healthy backend is available.

## Key points

- Backends: ports `9000–9049`
- Load balancer: port `3000` (set with `PORT`)
- Health check timeouts: 2s

## Run

```bash
bun install          # install dependencies
bun run dev          # start the load balancer (auto-restarts on changes)
bun run servers      # start 50 test backends, watching for changes (one dies every 3s)
bun run loadtest     # 30s mixed GET/POST load test (distribution + body integrity)
```

Built with [Bun](https://bun.com).
