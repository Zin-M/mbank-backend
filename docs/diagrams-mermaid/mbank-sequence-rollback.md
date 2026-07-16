# MBank — Sequence: Transaction Rollback

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager
    participant API as API (Express)
    participant S as ManagerTransactionsService
    participant DB as Database (Prisma / PG)

    M->>API: POST /manager/transactions/{id}/rollback
    Note over API: authenticateManager · authorizeRoles
    API->>S: rollbackTransaction(managerId, id, ip)
    S->>DB: getActiveManager + findTransactionById
    DB-->>S: transaction (+ account, customer)

    Note over API,DB: Guards (else throw) — branch access → 403 · rollbackable type, not Transfer_In → 400 · status = Completed → 409

    S->>DB: rollback(original, audit) [atomic tx]
    Note over DB: Atomic — claim original (→ RolledBack, status-guarded) · write audit log · reverse balance(s) · insert Reversal_Credit / Reversal_Debit (transfers debit the recipient too)
    DB-->>S: result: ok, new balance

    Note over S: Already rolled back → 409 · funds already spent (cannot claw back) → 409
    Note over S: emitRollback → transaction:rolledback (Socket.IO + inbox)

    S-->>API: { status: RolledBack, accountBalance }
    API-->>M: 200 OK
```
