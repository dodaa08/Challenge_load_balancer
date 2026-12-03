const START = 9000, COUNT = 50;
const servers = new Map<number, ReturnType<typeof Bun.serve>>();

const start = (port: number) =>
    servers.set(port, Bun.serve({
        port,
        async fetch(req) {
            if (req.method === "POST") {
                const body = await req.text();
                return new Response(`port ${port} got: ${body}`);
            }
            return new Response(`Hello from port ${port}`);
        },
    }));

for (let i = 0; i < COUNT; i++) start(START + i);
console.log(`${COUNT} servers up`);


setInterval(() => {
    const port = START + Math.floor(Math.random() * COUNT);
    const s = servers.get(port);
    if (!s) return;
    s.stop(true);
    servers.delete(port);
    console.log("killed", port);
    setTimeout(() => { start(port); console.log("revived", port); }, 5000);
}, 3000);