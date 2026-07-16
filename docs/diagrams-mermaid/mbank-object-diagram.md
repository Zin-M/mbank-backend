# MBank — Object Diagram

A snapshot of live instances: an approved customer (`suCustomer`) at the Yangon Main branch on the Silver tier, with a completed transfer to `myaCustomer`.

```mermaid
classDiagram
    direction TB

    class mainBranch["mainBranch : Branch"] {
        <<object>>
        name = Yangon Main
        address = 01 Strand Rd
    }
    class silverTier["silverTier : AccountTier"] {
        <<object>>
        name = Silver
        maxDailyAmount = 5000.00
        maxDailyCount = 10
        requiresStepUpAuth = true
    }
    class aungMgr["aungMgr : Manager"] {
        <<object>>
        role = Branch_Manager
        fullName = Aung Aung
        email = aung@mbank
        isActive = true
    }
    class suCustomer["suCustomer : Customer"] {
        <<object>>
        fullName = Su Su
        email = su@ex.com
        status = Active
        approvedBy = aungMgr
    }
    class myaCustomer["myaCustomer : Customer"] {
        <<object>>
        fullName = Daw Mya
        status = Active
    }
    class suAccount["suAccount : Account"] {
        <<object>>
        accountNumber = 1076...431
        balance = 3200.00
    }
    class myaAccount["myaAccount : Account"] {
        <<object>>
        accountNumber = 1088...902
        balance = 12000.00
    }
    class tx1["tx1 : Transaction"] {
        <<object>>
        type = Deposit
        amount = 5000.00
        status = Completed
    }
    class tx2["tx2 : Transaction"] {
        <<object>>
        type = Transfer_Out
        amount = 1800.00
        status = Completed
    }
    class tx3["tx3 : Transaction"] {
        <<object>>
        type = Transfer_In
        amount = 1800.00
        status = Completed
        referenceId = tx2
    }
    class mum["mum : Beneficiary"] {
        <<object>>
        nickname = Mum
    }
    class approvalLog["approvalLog : AuditLog"] {
        <<object>>
        actorType = Manager
        actionType = CUSTOMER_APPROVED
        targetType = Customer
    }

    suCustomer --> mainBranch : branch
    suCustomer --> silverTier : tier
    suCustomer --> aungMgr : approvedBy
    aungMgr --> mainBranch : branch
    suAccount --> suCustomer : owner
    myaAccount --> myaCustomer : owner
    tx1 --> suAccount : account
    tx2 --> suAccount : account
    tx3 --> myaAccount : account
    tx3 ..> tx2 : reference
    mum --> suCustomer : owner
    mum --> myaAccount : account
    approvalLog --> aungMgr : manager
    approvalLog --> suCustomer : target
```
