# MBank — Sequence: KYC Approval

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager
    participant API as API (Express)
    participant S as CustomerManagementService
    participant DB as Database (Prisma / PG)
    participant E as Email (SMTP)

    M->>API: PATCH /manager/customers/{id}/status { status: Active }
    Note over API: authenticateManager · authorizeRoles · Zod validate
    API->>S: updateCustomerStatus(managerId, id, data)
    S->>DB: getActiveManager + findCustomerById
    DB-->>S: manager + customer

    Note over API,DB: Guards (else throw) — customer exists → 404 · same branch as manager → 403 · valid KYC transition (Pending_Approval → Active/Rejected) → 409

    S->>DB: updateCustomer(status = Active, approvedBy) + writeAuditLog [atomic tx]
    DB-->>S: updated customer
    S->>E: sendAccountStatusEmail("approved") [best-effort]
    S-->>API: updated customer
    API-->>M: 200 OK

    Note over M,E: Rejection uses the same flow with status = Rejected and a "rejected" email. Email is best-effort — a send failure never aborts the committed status change.
```
