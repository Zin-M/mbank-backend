# MBank — Component Diagram

```mermaid
flowchart LR
    aCustomer(("Customer"))
    aManager(("Manager / Admin"))

    subgraph FE["Frontend SPA — React 19 + Vite + Ant Design"]
        direction TB
        Router["Router<br/>(TanStack Router)"]
        Layouts["Layouts<br/>Auth · Customer · Manager"]
        Pages["Pages<br/>auth · customer · manager"]
        Components["UI Components<br/>(cards, bells, modals, tables)"]
        Store["State Store<br/>(Zustand + React Query)"]
        Hooks["Realtime Hooks<br/>(socket.io-client)"]
        ApiLayer["API Service Layer — axios client<br/>interceptors: JWT attach · 401 refresh · 503 maintenance"]
        SocketClient["Socket.IO Client<br/>(WS handshake with access token)"]

        Router --> Layouts --> Pages
        Pages --> Components
        Pages --> Store
        Pages --> ApiLayer
        Hooks --> SocketClient
    end

    subgraph BE["Backend API — Node.js + Express 5 (modular monolith)"]
        direction TB
        MW["Middleware Pipeline<br/>securityHeaders (helmet) · CORS · json/urlencoded<br/>requestGuard (rate-limit) · maintenance gate · JWT auth · error handler"]

        subgraph MODS["Feature Modules — each: routes → controller → service → repository → schema"]
            direction TB
            G1["auth · manager-auth<br/>transactions · manager-transactions"]
            G2["beneficiaries · customer-management<br/>account-tiers · branches"]
            G3["system-settings · monitoring<br/>alerts · audit"]
            G4["notifications · support<br/>reports · jobs"]
        end

        RT["Realtime — Socket.IO server<br/>rooms: admins · branch · customer"]
        Q["Job Queue — BullMQ producer/worker<br/>tier-evaluation cron · Bull-Board dashboard"]
        SW["Swagger / OpenAPI docs<br/>/api-docs"]
        MAIL["Email Service<br/>(Nodemailer)"]
        PRISMA["Data Access — Prisma ORM<br/>(pg adapter + connection pool)"]
        UTILS["Utilities: JWT · api-response · http-error"]

        MW --> MODS
        MODS --> PRISMA
        MODS -. "emit events" .-> RT
        MODS --> Q
        MODS --> MAIL
    end

    DB[("PostgreSQL")]
    REDIS[("Redis<br/>(BullMQ backing store)")]
    SMTP["Gmail SMTP<br/>(email delivery)"]

    aCustomer --> FE
    aManager --> FE
    ApiLayer -- "REST / JSON (HTTPS)<br/>Bearer JWT" --> MW
    SocketClient -. "WebSocket (Socket.IO)" .-> RT
    PRISMA -- "SQL / TCP 5432" --> DB
    Q -- "TCP 6379" --> REDIS
    MAIL -- "SMTP 587" --> SMTP
```
