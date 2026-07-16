# MBank — Deployment Diagram

UML notation mapped to Mermaid: subgraphs = `«device»` nodes / execution environments, inner nodes = `«artifact»` deployables, edge labels = protocol / port.

```mermaid
flowchart LR
    subgraph CD["«device» Client Device"]
        subgraph BR["«execution env» Web Browser"]
            SPA["«artifact» MBank SPA<br/>(React build: JS/CSS bundle)"]
            WSC["Socket.IO client"]
        end
    end

    subgraph SH["«device» Static Host / CDN"]
        NG["Static file server<br/>(nginx / Vercel / Netlify)"]
        DIST["«artifact» dist/<br/>(Vite production build)"]
        DIST --> NG
    end

    subgraph AS["«device» Application Server (Node.js runtime host)"]
        subgraph NP["«execution env» Node.js process — dist/index.js (Express 5 + HTTP server, port 3000)"]
            API["«artifact» REST API<br/>(Express router + modules)"]
            SIO["«artifact» Socket.IO server<br/>(realtime rooms)"]
            WORK["«artifact» BullMQ worker + scheduler<br/>(tier-evaluation cron)"]
            PRIS["«artifact» Prisma ORM client<br/>(pg pool, max 5)"]
            SWUI["«artifact» Swagger UI<br/>/api-docs"]
            BB["«artifact» Bull-Board<br/>/admin/queues"]
            MAILC["«artifact» Email client<br/>(Nodemailer)"]
            ENV["Config: .env<br/>JWT secrets · SMTP creds"]
        end
    end

    subgraph DBS["«device» Database Server"]
        PG[("PostgreSQL<br/>«database»")]
    end

    subgraph RS["«device» Cache & Queue Server"]
        RD[("Redis<br/>«BullMQ store»")]
    end

    SMTPX["«external» Gmail SMTP<br/>smtp.gmail.com"]

    NG -- "«HTTPS» load SPA assets" --> SPA
    SPA -- "«HTTPS / REST» JSON + Bearer JWT" --> API
    WSC -. "«WSS» WebSocket (Socket.IO)" .-> SIO
    API --> PRIS
    WORK --> PRIS
    PRIS -- "«TCP 5432» SQL" --> PG
    WORK -- "«TCP 6379» jobs" --> RD
    BB -- "«TCP 6379» queue stats" --> RD
    MAILC -- "«SMTP 587 / TLS»" --> SMTPX
```

> In development the Vite dev server proxies `/api` and the Socket.IO connection to the Node process on the same host; PostgreSQL and Redis run on `localhost` per `.env.example`. The static-host/CDN split and separate DB/Redis servers reflect a conventional production topology (no Dockerfile/IaC exists in the repo yet).
