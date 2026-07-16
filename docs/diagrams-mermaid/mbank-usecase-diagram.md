# MBank — Use Case Diagram

Mermaid has no native use case diagram, so this uses a flowchart with the standard conventions: circles = actors, stadiums = use cases, dashed arrows = `«include»` / `«extend»`.

```mermaid
flowchart LR
    aCustomer(("Customer"))
    aBM(("Branch Manager"))
    aAdmin(("Admin"))
    aSched(("Scheduler<br/>(System)"))

    subgraph SYS["MBank Banking System"]
        direction LR

        subgraph CUST_UC["Customer use cases"]
            uReg(["Register account"])
            uVerify(["Verify email (OTP)"])
            uReset(["Reset password"])
            uLogin(["Log in"])
            uViewAcct(["View account & balance"])
            uDeposit(["Deposit funds"])
            uWithdraw(["Withdraw funds"])
            uTransfer(["Transfer funds"])
            uBenef(["Manage beneficiaries"])
            uViewTxn(["View transactions"])
            uStatement(["Download e-statement"])
            uSupport(["Get support (tickets)"])
            uNotif(["View notifications"])
        end

        uStepup(["Step-up verification"])

        subgraph MGR_UC["Manager use cases"]
            uMLogin(["Manager login"])
            uKyc(["Review & approve KYC"])
            uFreeze(["Freeze / unfreeze account"])
            uRollback(["Roll back transaction"])
            uDashboard(["Monitor dashboard"])
            uAlerts(["Manage security alerts"])
            uMSupport(["Handle support tickets"])
            uAudit(["View audit logs"])
            uReports(["Generate reports"])
            uOverride(["Override customer tier"])
            uAuditLog(["Record audit log"])
        end

        subgraph ADM_UC["Admin use cases"]
            uMngMgr(["Manage managers"])
            uSettings(["Manage system settings"])
            uTiersBranches(["Manage tiers & branches"])
            uRunTier(["Run tier evaluation"])
        end
    end

    aCustomer --- uReg
    aCustomer --- uVerify
    aCustomer --- uReset
    aCustomer --- uLogin
    aCustomer --- uViewAcct
    aCustomer --- uDeposit
    aCustomer --- uWithdraw
    aCustomer --- uTransfer
    aCustomer --- uBenef
    aCustomer --- uViewTxn
    aCustomer --- uStatement
    aCustomer --- uSupport
    aCustomer --- uNotif

    aBM --- uMLogin
    aBM --- uKyc
    aBM --- uFreeze
    aBM --- uRollback
    aBM --- uDashboard
    aBM --- uAlerts
    aBM --- uMSupport
    aBM --- uAudit
    aBM --- uReports
    aBM --- uOverride

    aAdmin --- uMngMgr
    aAdmin --- uSettings
    aAdmin --- uTiersBranches
    aAdmin --- uRunTier
    aSched --- uRunTier

    aAdmin -- "is a (generalization)" --> aBM

    uStepup -. "«extend»" .-> uWithdraw
    uStepup -. "«extend»" .-> uTransfer
    uKyc -. "«include»" .-> uAuditLog
    uRollback -. "«include»" .-> uAuditLog
```
