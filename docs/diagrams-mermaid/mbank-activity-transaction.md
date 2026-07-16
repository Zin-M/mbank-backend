# MBank — Activity: Outbound Transaction (Withdraw / Transfer)

```mermaid
flowchart TD
    START((start))
    A1["Validate request<br/>(JWT · Zod · Idempotency-Key)"]
    A2["Load customer account"]
    D1{"Account active?"}
    E1["Respond 403 / 404 —<br/>frozen · not active · not found"]
    D2{"Idempotency key<br/>already seen?"}
    E2["Return existing transaction<br/>(idempotent replay)"]
    D3{"Amount ≤ per-transaction cap?"}
    E3["Respond 400 —<br/>exceeds max per transaction"]
    A4["Compute daily usage +<br/>effective limits"]
    D4{"Within daily limit?"}
    D5{"Tier requires<br/>step-up auth?"}
    E5["Respond 403 —<br/>daily limit exceeded"]
    D6{"stepUpOtp provided?"}
    E6["Issue OTP + email ·<br/>Respond 428 (client retries)"]
    A7["Verify step-up OTP"]
    D7{"OTP valid & not expired?"}
    E7["Respond 401 —<br/>invalid step-up OTP"]
    M1{"merge"}
    AEX["Execute transaction<br/>(atomic: debit + credit recipient, insert tx)"]
    D8{"Sufficient funds?"}
    E8["Respond 400 —<br/>insufficient funds"]
    A9["Emit transaction:new +<br/>notification fan-out"]
    D9{"Amount ≥ high-value threshold?"}
    A10["Raise SecurityAlert +<br/>emit alert:new"]
    M2{"merge"}
    A11["Respond 201 Created<br/>(transaction + balance)"]
    FINAL((end))
    END1((end))
    END2((end))
    END3((end))
    END5((end))
    END6((end))
    END7((end))
    END8((end))

    START --> A1 --> A2 --> D1
    D1 -- "No" --> E1 --> END1
    D1 -- "Yes" --> D2
    D2 -- "Yes" --> E2 --> END2
    D2 -- "No" --> D3
    D3 -- "No" --> E3 --> END3
    D3 -- "Yes" --> A4 --> D4
    D4 -- "Yes" --> M1
    D4 -- "No" --> D5
    D5 -- "No" --> E5 --> END5
    D5 -- "Yes" --> D6
    D6 -- "No" --> E6 --> END6
    D6 -- "Yes" --> A7 --> D7
    D7 -- "No" --> E7 --> END7
    D7 -- "Yes" --> M1
    M1 --> AEX --> D8
    D8 -- "No" --> E8 --> END8
    D8 -- "Yes" --> A9 --> D9
    D9 -- "Yes" --> A10 --> M2
    D9 -- "No" --> M2
    M2 --> A11 --> FINAL
```
