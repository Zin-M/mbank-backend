# MBank — Sequence: Automated Tier Evaluation

```mermaid
sequenceDiagram
    autonumber
    participant CR as Scheduler (cron)
    participant W as Worker (BullMQ)
    participant S as TierEvaluationService
    participant DB as Database (Prisma / PG)
    participant E as Email (SMTP)

    Note over CR,W: Daily cron via the BullMQ scheduler — or triggered manually by an Admin: POST /manager/jobs/tier-evaluation/run

    CR->>W: (cron) enqueue "evaluate-tiers"
    W->>S: run()
    S->>DB: list tiers, active customers, accounts
    S->>DB: aggregate deposit volume + tx count per account
    DB-->>S: aggregates

    loop each active customer
        Note over S: compute best eligible tier (deposit volume · tx count · account age)
        opt qualifies for higher tier
            S->>DB: applyUpgrade() [atomic] — update tier + SYSTEM audit (guarded)
            DB-->>S: applied?
            opt applied
                S->>E: sendTierChangeEmail (best-effort)
            end
        end
    end

    S-->>W: summary { upgraded, evaluated, skipped }
```
