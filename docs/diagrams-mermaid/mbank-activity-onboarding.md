# MBank — Activity: KYC Onboarding

Swimlanes are represented as subgraphs (Customer / System / Manager).

```mermaid
flowchart TD
    START((start))

    subgraph LANE_C["Customer"]
        A1["Submit registration<br/>(name, email, password, branch)"]
        A3["Enter OTP<br/>(POST /auth/verify-otp)"]
        A7["Account active —<br/>customer can log in"]
    end

    subgraph LANE_S["System (API / Services)"]
        D1{"Email address unique?"}
        E1["Respond 400 —<br/>email already registered"]
        A2["Create Customer (Unverified)<br/>+ Account + OTP · send OTP email"]
        D2{"OTP valid & not expired?"}
        E2["Respond 400 —<br/>invalid or expired OTP"]
        A4["Set status Pending_Approval ·<br/>notify branch staff"]
        A6["Set status Active +<br/>send approval email"]
        A8["Set status Rejected +<br/>send rejection email"]
    end

    subgraph LANE_M["Manager"]
        A5["Review pending application"]
        D3{"Approve?"}
    end

    END1((end))
    END2((end))
    ENDA((end))
    ENDR((end))

    START --> A1 --> D1
    D1 -- "No" --> E1 --> END1
    D1 -- "Yes" --> A2 --> A3 --> D2
    D2 -- "No" --> E2 --> END2
    D2 -- "Yes" --> A4 --> A5 --> D3
    D3 -- "Approve" --> A6 --> A7 --> ENDA
    D3 -- "Reject" --> A8 --> ENDR
```
