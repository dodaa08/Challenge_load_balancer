const total = 5000, concurrency = 50;
let sent = 0, ok = 0, fail = 0;
const hits = new Map<string, number>();

const worker = async () => {
    while (sent++ < total) {
        try {
            const r = await fetch("http://localhost:3000/");
            if (r.ok) {
                ok++;
                const t = await r.text();
                hits.set(t, (hits.get(t) ?? 0) + 1);
            } else fail++;
        } catch { fail++; }
    }
};

const t0 = Date.now();
await Promise.all(Array.from({ length: concurrency }, worker));
console.log({ ok, fail, seconds: (Date.now() - t0) / 1000, serversHit: hits.size });