# MBank — Sequence: Step-up Transfer

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant API as API (Express)
    participant T as TransactionsService
    participant SU as StepUpAuthService
    participant DB as Database (Prisma / PG)
    participant E as Email (SMTP)

    C->>API: POST /transactions/transfer (amount, Idempotency-Key)
    Note over API: authenticate · rate-limit · Zod validate
    API->>T: transfer(customerId, body, key)
    T->>DB: load account, recipient, tier limits, daily usage
    DB-->>T: account + usage

    alt within daily limit
        T->>DB: transfer() — debit sender, credit recipient, insert tx
        DB-->>T: new balance
    else over limit AND tier.requiresStepUpAuth
        T->>SU: challenge(customer)
        SU->>DB: store OTP (purpose = StepUp)
        SU->>E: sendOtpEmail(code)
        SU-->>T: throw 428
        T-->>API: 428 Precondition Required
        API-->>C: 428 — enter OTP, retry with stepUpOtp
    end

    Note over C,E: On retry the client re-sends the same request with stepUpOtp. TransactionsService calls StepUpAuthService.verify() to consume the code, then completes the transfer exactly as in the first branch.

    opt amount ≥ high-value threshold
        Note over T: raiseHighValueAlert() → persist SecurityAlert + emit alert:new
    end

    Note over T: emit transaction:new + notification fan-out (Socket.IO)
    T-->>API: { transaction, balance }
    API-->>C: 201 Created
```
