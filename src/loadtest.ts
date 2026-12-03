const total = 30000, concurrency = 50;
let sent = 0, ok = 0, fail = 0;
const hits = new Map<string, number>();

const worker = async () => {
    const end = Date.now() + total;
    while (Date.now() < end) {
        sent++;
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

let postOk = 0, postFail = 0, bodyLost = 0;

const postWorker = async (id: number) => {
    const end = Date.now() + total;
    let n = 0;
    while (Date.now() < end) {
        const payload = `w${id}-${n++}`;
        try {
            const r = await fetch("http://localhost:3000/", { method: "POST", body: payload });
            if (!r.ok) { postFail++; continue; }
            const t = await r.text();
            t.endsWith(payload) ? postOk++ : bodyLost++;
        } catch { postFail++; }
    }
};

await Promise.all([
    ...Array.from({ length: concurrency }, worker),
    ...Array.from({ length: 20 }, (_, i) => postWorker(i)),
]);
console.log({ sent, ok, fail, postOk, postFail, bodyLost });