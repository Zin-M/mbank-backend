# MBank — Class Diagram

```mermaid
classDiagram
    direction LR

    class Branch {
        +id uuid
        +name string
        +address string?
        +createdAt datetime
    }
    class AccountTier {
        +id uuid
        +name string
        +maxDailyAmount decimal
        +maxDailyCount int
        +requiresStepUpAuth boolean
        +qualifyingDepositVolume decimal
        +qualifyingAccountDays int
        +qualifyingTxCount int
    }
    class Manager {
        +id uuid
        +branchId uuid
        +role ManagerRole
        +fullName string
        +email string
        +passwordHash string
        +isActive boolean
        +createdAt datetime
    }
    class SystemSetting {
        +id int
        +maintenanceMode boolean
        +defaultDailyCountLimit int
        +defaultDailyAmountLimit decimal
        +maxAmountPerTransaction decimal
        +highValueAlertThreshold decimal
        +workingHoursStart time
        +workingHoursEnd time
        +noticeAnnouncement string?
        +updatedBy uuid?
        +updatedAt datetime
    }
    class Customer {
        +id uuid
        +branchId uuid
        +tierId uuid
        +fullName string
        +email string
        +passwordHash string
        +status CustomerStatus
        +approvedBy uuid?
        +createdAt datetime
    }
    class Account {
        +id uuid
        +customerId uuid
        +accountNumber string
        +balance decimal
        +updatedAt datetime
    }
    class Transaction {
        +id uuid
        +accountId uuid
        +type TransactionType
        +amount decimal
        +status TransactionStatus
        +referenceId uuid?
        +idempotencyKey string?
        +createdAt datetime
    }
    class Otp {
        +id uuid
        +customerId uuid
        +code string
        +purpose OtpPurpose
        +expiresAt datetime
        +isUsed boolean
        +createdAt datetime
    }
    class Beneficiary {
        +id uuid
        +customerId uuid
        +accountId uuid
        +nickname string
        +createdAt datetime
    }
    class AuditLog {
        +id uuid
        +actorType AuditActorType
        +managerId uuid?
        +customerId uuid?
        +branchId uuid?
        +actionType string
        +targetType string
        +targetId string
        +metadata json?
        +ipAddress string?
        +createdAt datetime
    }
    class SupportTicket {
        +id uuid
        +customerId uuid
        +managerId uuid?
        +category TicketCategory
        +subject string
        +status TicketStatus
        +createdAt datetime
        +updatedAt datetime
    }
    class TicketMessage {
        +id uuid
        +ticketId uuid
        +senderType TicketSenderType
        +customerId uuid?
        +managerId uuid?
        +messageText string
        +createdAt datetime
    }
    class SecurityAlert {
        +id uuid
        +transactionId uuid?
        +customerId uuid?
        +branchId uuid?
        +alertType AlertType
        +severity AlertSeverity
        +reason string
        +resolutionStatus AlertResolutionStatus
        +resolvedBy uuid?
        +resolutionNote string?
        +resolvedAt datetime?
        +createdAt datetime
    }
    class Notification {
        +id uuid
        +recipientType NotificationRecipientType
        +managerId uuid?
        +customerId uuid?
        +branchId uuid?
        +eventType string
        +title string
        +body string?
        +metadata json?
        +isRead boolean
        +readAt datetime?
        +createdAt datetime
    }

    class CustomerStatus {
        <<enumeration>>
        Unverified
        Pending_Approval
        Active
        Rejected
        Frozen
    }
    class ManagerRole {
        <<enumeration>>
        Admin
        Branch_Manager
    }
    class TransactionType {
        <<enumeration>>
        Deposit
        Withdrawal
        Transfer_In
        Transfer_Out
        Reversal_Credit
        Reversal_Debit
    }
    class TransactionStatus {
        <<enumeration>>
        Pending
        Completed
        Failed
        RolledBack
    }
    class OtpPurpose {
        <<enumeration>>
        Registration
        StepUp
        PasswordReset
    }

    Customer "*" --> "1" Branch : branch
    Manager "*" --> "1" Branch : branch
    Customer "*" --> "1" AccountTier : tier
    Customer "*" --> "0..1" Manager : approvedBy
    Account "*" --> "1" Customer : customer
    Transaction "*" --> "1" Account : account
    Transaction "*" --> "0..1" Transaction : reference
    Otp "*" --> "1" Customer : customer
    Beneficiary "*" --> "1" Customer : owner
    Beneficiary "*" --> "1" Account : targetAccount
    AuditLog "*" --> "0..1" Manager : manager
    AuditLog "*" --> "0..1" Customer : customer
    SupportTicket "*" --> "1" Customer : customer
    SupportTicket "*" --> "0..1" Manager : assignee
    TicketMessage "*" --> "1" SupportTicket : ticket
    TicketMessage "*" --> "0..1" Customer : sender
    TicketMessage "*" --> "0..1" Manager : sender
    SecurityAlert "*" --> "0..1" Transaction : transaction
    SecurityAlert "*" --> "0..1" Customer : customer
    SecurityAlert "*" --> "0..1" Manager : resolver
    Notification "*" --> "0..1" Manager : recipient
    Notification "*" --> "0..1" Customer : recipient
    SystemSetting "*" --> "0..1" Manager : updatedBy
```

> Enum types referenced by fields but not drawn as classes (to keep the diagram readable): `AuditActorType` (Manager, Customer, System), `TicketCategory` (General, Transaction, Account, Card, Complaint, Other), `TicketStatus` (Open, In_Progress, Resolved, Closed), `TicketSenderType` (Customer, Manager), `AlertType` (High_Value_Transaction, Suspicious_Activity), `AlertSeverity` (High, Critical), `AlertResolutionStatus` (Open, Resolved, Dismissed), `NotificationRecipientType` (Manager, Customer).
