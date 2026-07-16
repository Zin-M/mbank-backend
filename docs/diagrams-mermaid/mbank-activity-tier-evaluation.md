# MBank — Activity: Tier Evaluation Batch

```mermaid
flowchart TD
    START((start))
    A1["Triggered: nightly cron (BullMQ)<br/>— or manual Admin run"]
    A2["Load tiers, active customers, accounts"]
    A3["Aggregate deposit volume +<br/>tx count per account"]
    MLOOP{"next"}
    D1{"More customers<br/>to evaluate?"}
    ASUM["Return summary<br/>{ upgraded, evaluated, skipped }"]
    FINAL((end))
    A4["Compute best eligible tier<br/>(volume · tx count · age)"]
    D2{"Qualifies for higher tier?"}
    A5["applyUpgrade()<br/>[atomic: tier change + SYSTEM audit, guarded]"]
    D3{"Applied?<br/>(no concurrent change)"}
    ASKIP["skippedConcurrentChange++"]
    A6["Send tier-upgrade email (best-effort) ·<br/>upgraded++"]

    START --> A1 --> A2 --> A3 --> MLOOP
    MLOOP --> D1
    D1 -- "No" --> ASUM --> FINAL
    D1 -- "Yes" --> A4 --> D2
    D2 -- "No — next customer" --> MLOOP
    D2 -- "Yes" --> A5 --> D3
    D3 -- "No" --> ASKIP --> MLOOP
    D3 -- "Yes" --> A6 -- "next customer" --> MLOOP
```
