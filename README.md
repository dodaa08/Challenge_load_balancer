# Load Balancer

A round-robin HTTP load balancer in TypeScript/Bun with health checks and automatic failover.

![Bun](https://img.shields.io/badge/runtime-Bun-black?logo=bun)
![TypeScript](https://img.shields.io/badge/language-TypeScript-3178c6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

It spreads requests across 50 backend servers and skips any that are down. If a backend dies mid-request, the request is retried on the next healthy one, so the client never notices.

---

## Features

- **Round-robin routing**: requests go to healthy backends in order.
- **Active health checks**: healthy servers are checked every 10s, dead ones every 2s, so recovered servers rejoin quickly.
- **Failover**: if a backend fails during a request, it is marked down and the next one is tried.
- **Body-safe proxying**: the request body is read once and reused on retries, so POST bodies are never lost.
- **Status endpoint**: `GET /__lb/status` shows which backends are up and which are down.
- **Clear errors**: returns `502` when no healthy backend is available.

---

## Architecture

```
                         +--> Backend :9000
                         |
Client --> Load Balancer +--> Backend :9001
           (:3000)       |
              ^          +--> Backend :9002
              |          |        ...
              |          +--> Backend :9049
              |
        Health checker
   (every 10s healthy / 2s dead)
```

**Request flow**

1. A request arrives at the load balancer.
2. If the path is `/__lb/status`, the LB answers it directly.
3. Otherwise the LB reads the body once and picks the next healthy backend.
4. The request is forwarded to that backend and the response goes back to the client.
5. If forwarding fails, the backend is marked down and step 3 repeats with the next one.
6. If every backend is down, the client gets a `502`.

---

## Getting started

### Prerequisites

- [Bun](https://bun.com) installed
- A `.env` file is optional. Without it, the LB runs on port `3000`.

### Run

```bash
bun install          # install dependencies
bun run dev          # start the load balancer (auto-restarts on changes)
bun run servers      # start 50 test backends, watching for changes (one dies every 3s)
bun run loadtest     # 30s mixed GET/POST load test (distribution + body integrity)
```

Start `servers` first, then `dev`, then `loadtest`.

---

## Configuration

| Setting | Default | Where | Description |
| --- | --- | --- | --- |
| `PORT` | `3000` | env var | Port the load balancer listens on |
| Backend ports | `9000-9049` | `BACKENDS` in source | Ports of the backend servers |
| `HEALTHY_EVERY` | `10000` ms | constant in source | How often a healthy backend is checked |
| `DEAD_SERVERS` | `2000` ms | constant in source | How often a dead backend is checked |
| Health check timeout | `2000` ms | source | Max wait for a health check response |

---

## Usage examples

### Send a request through the LB

```bash
curl http://localhost:3000/
```

### Check backend status

```bash
curl http://localhost:3000/__lb/status
```

Example response (shortened):

```json
{
  "healthy": ["9000", "9001", "9003", "9004"],
  "dead": ["9002"]
}
```

### Send a POST with a body

```bash
curl -X POST http://localhost:3000/echo -d '{"hello":"world"}'
```

The test backends echo the body back, which is how the load test checks that nothing is lost in proxying.

---

## Load test results

The load test runs for 30 seconds with mixed GET/POST traffic while backends keep dying (one every 3s). It checks two things:

- **Distribution**: requests are spread evenly across healthy backends.
- **Body integrity**: every POST body comes back unchanged.

<!-- Add your load test screenshot here -->

![Load test output](./docs/loadtest-output.png)

<!-- Optional: add a second screenshot of /__lb/status or the LB logs -->

<!-- ![LB logs showing UP/DOWN events](./docs/lb-logs.png) -->

### What the results show

<!-- Fill in after you run it. For example: -->
<!-- - Total requests: ... -->
<!-- - Failed requests: ... -->
<!-- - Body mismatches: 0 -->

---

## Design decisions

- **Body is read once.** A request body can only be consumed one time. I save it up front so a retry on another backend can send the same bytes.
- **Dead servers are checked more often than healthy ones.** A dead server is the one I want back quickly, and a healthy one rarely changes. Checking dead ones every 2s means a recovered server rejoins fast without adding load on healthy ones.
- **Failed proxy requests mark the backend down right away.** I don't wait for the next health check, so one dead server doesn't cause many failed requests.
- **Status lives at `/__lb/status`.** An unusual path so it can't clash with a real route on a backend.
- **Status is answered before anything else.** It doesn't read the body or move the round-robin index, and it still works when every backend is down.
- **Health checks run in parallel.** All due backends are checked at once, so 50 backends don't mean 50 sequential waits.

---