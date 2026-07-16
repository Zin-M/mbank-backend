# MBank — Entity-Relationship Diagram

```mermaid
erDiagram
    BRANCH ||--o{ CUSTOMER : "has"
    BRANCH ||--o{ MANAGER : "employs"
    ACCOUNT_TIER ||--o{ CUSTOMER : "classifies"
    MANAGER |o--o{ SYSTEM_SETTING : "last updated by"
    MANAGER |o--o{ CUSTOMER : "approved by"
    CUSTOMER ||--o{ ACCOUNT : "owns"
    CUSTOMER ||--o{ OTP : "receives"
    CUSTOMER ||--o{ BENEFICIARY : "saves"
    ACCOUNT ||--o{ BENEFICIARY : "is target of"
    ACCOUNT ||--o{ TRANSACTION : "records"
    TRANSACTION |o--o{ TRANSACTION : "is reversed by"
    MANAGER |o--o{ AUDIT_LOG : "acts in"
    CUSTOMER |o--o{ AUDIT_LOG : "acts in"
    CUSTOMER ||--o{ SUPPORT_TICKET : "opens"
    MANAGER |o--o{ SUPPORT_TICKET : "is assigned"
    SUPPORT_TICKET ||--o{ TICKET_MESSAGE : "contains"
    CUSTOMER |o--o{ TICKET_MESSAGE : "writes"
    MANAGER |o--o{ TICKET_MESSAGE : "writes"
    TRANSACTION |o--o{ SECURITY_ALERT : "raises"
    CUSTOMER |o--o{ SECURITY_ALERT : "concerns"
    MANAGER |o--o{ SECURITY_ALERT : "resolves"
    MANAGER |o--o{ NOTIFICATION : "receives"
    CUSTOMER |o--o{ NOTIFICATION : "receives"

    BRANCH {
        uuid id PK
        string name
        string address "nullable"
        datetime createdAt
    }
    ACCOUNT_TIER {
        uuid id PK
        string name
        decimal maxDailyAmount
        int maxDailyCount
        boolean requiresStepUpAuth
        decimal qualifyingDepositVolume
        int qualifyingAccountDays
        int qualifyingTxCount
    }
    MANAGER {
        uuid id PK
        uuid branchId FK
        enum role "Admin, Branch_Manager"
        string fullName
        string email UK
        string passwordHash
        boolean isActive
        datetime createdAt
    }
    SYSTEM_SETTING {
        int id PK
        boolean maintenanceMode
        int defaultDailyCountLimit
        decimal defaultDailyAmountLimit
        decimal maxAmountPerTransaction
        decimal highValueAlertThreshold
        time workingHoursStart
        time workingHoursEnd
        string noticeAnnouncement "nullable"
        uuid updatedBy FK "nullable"
        datetime updatedAt
    }
    CUSTOMER {
        uuid id PK
        uuid branchId FK
        uuid tierId FK
        string fullName
        string email UK
        string passwordHash
        enum status "Unverified, Pending_Approval, Active, Rejected, Frozen"
        uuid approvedBy FK "nullable"
        datetime createdAt
    }
    ACCOUNT {
        uuid id PK
        uuid customerId FK
        string accountNumber UK
        decimal balance
        datetime updatedAt
    }
    TRANSACTION {
        uuid id PK
        uuid accountId FK
        enum type "Deposit, Withdrawal, Transfer_In, Transfer_Out, Reversal_Credit, Reversal_Debit"
        decimal amount
        enum status "Pending, Completed, Failed, RolledBack"
        uuid referenceId FK "nullable, self-reference"
        string idempotencyKey "nullable, unique per account"
        datetime createdAt
    }
    OTP {
        uuid id PK
        uuid customerId FK
        string code
        enum purpose "Registration, StepUp, PasswordReset"
        datetime expiresAt
        boolean isUsed
        datetime createdAt
    }
    BENEFICIARY {
        uuid id PK
        uuid customerId FK
        uuid accountId FK
        string nickname
        datetime createdAt
    }
    AUDIT_LOG {
        uuid id PK
        enum actorType "Manager, Customer, System"
        uuid managerId FK "nullable"
        uuid customerId FK "nullable"
        uuid branchId "nullable"
        string actionType
        string targetType
        string targetId
        json metadata "nullable"
        string ipAddress "nullable"
        datetime createdAt
    }
    SUPPORT_TICKET {
        uuid id PK
        uuid customerId FK
        uuid managerId FK "nullable"
        enum category "General, Transaction, Account, Card, Complaint, Other"
        string subject
        enum status "Open, In_Progress, Resolved, Closed"
        datetime createdAt
        datetime updatedAt
    }
    TICKET_MESSAGE {
        uuid id PK
        uuid ticketId FK
        enum senderType "Customer, Manager"
        uuid customerId FK "nullable"
        uuid managerId FK "nullable"
        string messageText
        datetime createdAt
    }
    SECURITY_ALERT {
        uuid id PK
        uuid transactionId FK "nullable"
        uuid customerId FK "nullable"
        uuid branchId "nullable"
        enum alertType "High_Value_Transaction, Suspicious_Activity"
        enum severity "High, Critical"
        string reason
        enum resolutionStatus "Open, Resolved, Dismissed"
        uuid resolvedBy FK "nullable"
        string resolutionNote "nullable"
        datetime resolvedAt "nullable"
        datetime createdAt
    }
    NOTIFICATION {
        uuid id PK
        enum recipientType "Manager, Customer"
        uuid managerId FK "nullable"
        uuid customerId FK "nullable"
        uuid branchId "nullable"
        string eventType
        string title
        string body "nullable"
        json metadata "nullable"
        boolean isRead
        datetime readAt "nullable"
        datetime createdAt
    }
```
