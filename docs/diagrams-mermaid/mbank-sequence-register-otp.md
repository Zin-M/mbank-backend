# MBank — Sequence: Register + OTP Verification

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant API as API (Express)
    participant S as AuthService
    participant DB as Database (Prisma / PG)
    participant E as Email (SMTP)

    C->>API: POST /auth/register (fullName, email, password, branchId)
    Note over API: otpLimiter · Zod validate
    API->>S: register(data)
    S->>DB: findByEmail(email)
    DB-->>S: existing?

    alt email already registered
        S-->>API: throw 400 — email already registered
        API-->>C: 400 Bad Request
    else new customer
        Note over S: bcrypt.hash(password)
        S->>DB: create Customer (Unverified) + Account + OTP (Registration)
        S->>E: sendOtpEmail(code)
        S-->>API: { customerId, email }
        API-->>C: 201 Created — OTP sent to email
    end

    Note over C: Customer reads the code from the email, then verifies
    C->>API: POST /auth/verify-otp (email, otp)
    Note over API: otpLimiter · Zod validate
    API->>S: verifyOtp(data)
    S->>DB: findByEmail + latest OTP (Registration, unused)
    DB-->>S: customer + otp
    Note over S,DB: invalid or expired OTP → 400 Bad Request
    S->>DB: mark OTP used · status → Pending_Approval
    Note over S: emitCustomerRegistered → notify branch staff (Socket.IO + inbox)
    S-->>API: verified
    API-->>C: 200 OK — verified, pending approval
```
