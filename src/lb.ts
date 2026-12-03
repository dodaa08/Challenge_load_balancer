import dotenv from "dotenv";
dotenv.config();
import axios from "axios";

const prefix = "http://localhost:"
const BACKENDS = Array.from({ length: 50 }, (_, i) => String(9000 + i));
const BE_PORT = process.env.PORT || 3000;

const StatusColl = new Map<string, boolean>();

const HEALTHY_EVERY = 10000;
const DEAD_SERVERS = 2000;
const last_checked = new Map<string, number>();

BACKENDS.forEach((port)=>StatusColl.set(port, true));

const runCheck =  async ()=>{
    try{

            const now = Date.now();
            const due = BACKENDS.filter((port)=>{
                const interval = StatusColl.get(port) ? HEALTHY_EVERY : DEAD_SERVERS;
                return now - (last_checked.get(port) ?? 0) >= interval;
            });
            // console.log("due:", due);
            const promises = due.map(async (port : string)=>{
                try{
                    last_checked.set(port, Date.now());
                    const status = await axios.get(`${prefix}${port}`, {timeout : 2000});
                    return {port : port, healthy : status.status===200};
                }
                catch(e){
                    return { port, healthy: false };
                }
            });        

        const result = await Promise.all(promises);
        result.forEach(({port, healthy})=>{
            if(StatusColl.get(port) != healthy){
                console.log(`LB : ${port} ${healthy ? "UP" : "DOWN"}`);
            }
            StatusColl.set(port, healthy);
            // console.log(`LB : ${port} ${healthy ? "UP" : "DOWN"}`);
        });
    }
    catch(e){
        console.error("Health check error:", e);
    }
};

const markDown = (port: string) => {
    if (StatusColl.get(port) !== false) {
        console.log(`LB : ${port} DOWN`);
    }
    StatusColl.set(port, false);
    last_checked.set(port, Date.now());
};

const HealthCheck = async ()=>{
    await runCheck();
    setInterval(async ()=>{await runCheck()}, DEAD_SERVERS);
};


const getNextHealthyServer = async ()=>{
    const start = current_Index;
    const total = BACKENDS.length;
    
    for(let i = 0; i<total; i++){
        const idx = (start + i) % total;
        const port = BACKENDS[idx];
        if(port && StatusColl.get(port)){
            current_Index  = (idx+1)%total;
            return port;
        }
    }

    return null
};


let current_Index = 0;

HealthCheck();




Bun.serve({
    port : BE_PORT,
    websocket: undefined,
    async fetch(req){
        console.log("request ->", req.url);
        const body  = req.body ? await req.arrayBuffer() : undefined;
        const url = new URL(req.url);
        for(let attempts = 0; attempts<BACKENDS.length; attempts++){

            const backend = await getNextHealthyServer();
            
            if (!backend) {
                return new Response("No healthy backends available", { status: 502 });
            }

            if(url.pathname == "/status"){
                return Response.json({
                    healthy : BACKENDS.filter((p)=>StatusColl.get(p)),
                    dead  : BACKENDS.filter((p)=>!StatusColl.get(p)),
                })
            }
            
            
            const target = `${prefix}${backend}${url.pathname}${url.search}`;
            
            try{
                
                return await fetch(target, {
                    body,
                    method : req.method,
                    headers : req.headers,
                    timeout : 2000
                }
                
            );
            
        }catch(e){
            console.log("proxy error:", backend, e);
               markDown(backend);
        }
        
    }
    return new Response("No healthy servers available!", {status : 502});
}
});

console.log(`[LB] Running on port ${BE_PORT}`);