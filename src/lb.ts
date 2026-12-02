import dotenv from "dotenv";
dotenv.config();
import axios from "axios";

const prefix = "http://localhost:"
const BACKENDS = ["8080", "8081", "8082"];
const BE_PORT = process.env.PORT || 3000;

const StatusColl = new Map<string, boolean>();
BACKENDS.forEach((port)=>StatusColl.set(port, true));


const runCheck =  async ()=>{
    try{
            const promises = BACKENDS.map(async (port : string)=>{
                try{
                    const status = await axios.get(`${prefix}${port}`);
                    return {port : port, healthy : status.status===200};
                }
                catch(e){
                    return { port, healthy: false };
                }
            });        

        const result = await Promise.all(promises);
        result.forEach((val)=>{
            StatusColl.set(val?.port, val?.healthy);
        });
    }
    catch(e){
  console.error("Health check error:", e);
    }
};

const HealthCheck = async ()=>{
    await runCheck();
    setInterval(async ()=>{await runCheck()}, 10000);
};


const getNextHealthyServer = async ()=>{
    const start = current_Index;
    const total = BACKENDS.length;
    
    for(let i = start; i<total; i++){
        const port  = BACKENDS[(start+i)% total];
        if (port === undefined) continue;

        if(StatusColl.get(port)){
            current_Index = (start+1) % total;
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
        const backend = await getNextHealthyServer();

        if (!backend) {
            return new Response("No healthy backends available", { status: 502 });
        }

        const url = new URL(req.url);

        const target = `${prefix}${backend}${url.pathname}${url.search}`;

        return fetch(target, {
             body : req.body,
             method : req.method,
             headers : req.headers
        });

    }
});

console.log(`[LB] Running on port ${BE_PORT}`);