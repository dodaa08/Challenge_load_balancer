import {
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  setDefaultTimeout,
} from "bun:test";


const LB = "http://localhost:3000";
const PORTS = Array.from({ length: 50 }, (_, i) => 9000 + i);

setDefaultTimeout(30_000);


const servers = new Map<number, ReturnType<typeof Bun.serve>>();

const startBackend = (port: number) => {
  if (servers.has(port)) return;
  servers.set(
    port,
    Bun.serve({
      port,
      async fetch(req) {
        if (req.method === "POST") {
          return new Response(`port ${port} got: ${await req.text()}`);
        }
        return new Response(`port ${port}`);
      },
    })
  );
};

const stopBackend = (port: number) => {
  servers.get(port)?.stop(true);
  servers.delete(port);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Status = { healthy: string[]; dead: string[] };

const getStatus = async (): Promise<Status> => {
  const res = await fetch(`${LB}/__lb/status`);
  return (await res.json()) as Status;
};

const waitFor = async (check: () => Promise<boolean>, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return true;
    await sleep(250);
  }
  return false;
};

// Sends n GET requests one after another and counts which backend answered.
const sendGets = async (n: number) => {
  const hits = new Map<string, number>();
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) {
    const res = await fetch(`${LB}/`);
    statuses.push(res.status);
    const text = await res.text();
    const match = text.match(/^port (\d+)/);
    if (match && match[1]) {
      hits.set(match[1], (hits.get(match[1]) ?? 0) + 1);
    }
  }
  return { hits, statuses };
};

const allHealthy = async () => (await getStatus()).healthy.length === 50;

// ---------- setup / cleanup ----------

beforeAll(async () => {
  PORTS.forEach(startBackend);
  const ok = await waitFor(allHealthy);
  if (!ok) {
    throw new Error(
      "The load balancer did not report 50 healthy backends. Is it running on port 3000 (bun run dev)?"
    );
  }
});


beforeEach(async () => {
  PORTS.forEach(startBackend);
  const ok = await waitFor(allHealthy);
  expect(ok).toBe(true);
});

afterAll(() => {
  PORTS.forEach(stopBackend);
});



test("round robin: with 50 healthy backends, 100 requests hit each backend exactly twice", async () => {
  const { hits, statuses } = await sendGets(100);

  expect(statuses.every((s) => s === 200)).toBe(true);
  expect(hits.size).toBe(50);
  for (const count of hits.values()) {
    expect(count).toBe(2);
  }
});

test("failover: requests right after a backend dies still succeed", async () => {
  stopBackend(9000);

  const { statuses } = await sendGets(50);

  expect(statuses.every((s) => s === 200)).toBe(true);
});

test("skip dead: a dead backend receives no traffic", async () => {
  stopBackend(9000);

  await sendGets(50);
  const { hits, statuses } = await sendGets(100);

  expect(statuses.every((s) => s === 200)).toBe(true);
  expect(hits.has("9000")).toBe(false);
});

test("recovery: a revived backend rejoins rotation", async () => {
  stopBackend(9000);
  await sendGets(50);
  expect((await getStatus()).dead).toContain("9000");

  startBackend(9000);

  // Dead servers are re-checked every 2s, so it should be back soon.
  const back = await waitFor(
    async () => (await getStatus()).healthy.includes("9000"),
    10_000
  );
  expect(back).toBe(true);

  const { hits } = await sendGets(100);
  expect(hits.get("9000") ?? 0).toBeGreaterThan(0);
});

test("status: /__lb/status lists a killed backend as dead", async () => {
  stopBackend(9001);
  await sendGets(60); // enough requests for the LB to hit 9001 and mark it down

  const status = await getStatus();
  expect(status.dead).toContain("9001");
  expect(status.healthy).not.toContain("9001");
});

test("POST body: the body survives a retry on another backend", async () => {
  stopBackend(9002);

  for (let i = 0; i < 60; i++) {
    const payload = `payload-${i}`;
    const res = await fetch(`${LB}/`, { method: "POST", body: payload });
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(text.endsWith(`got: ${payload}`)).toBe(true);
  }
});

test("all down: returns 502, and status still works", async () => {
  PORTS.forEach(stopBackend);

  const res = await fetch(`${LB}/`);
  expect(res.status).toBe(502);

  const status = await getStatus();
  expect(status.healthy.length).toBe(0);
  expect(status.dead.length).toBe(50);
});