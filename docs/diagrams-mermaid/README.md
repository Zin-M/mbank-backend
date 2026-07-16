# MBank — Mermaid Diagrams

Mermaid versions of every diagram in [`../diagrams/`](../diagrams/) (draw.io). Each file contains a single ```` ```mermaid ```` code block — copy the block's contents into [mermaid.live](https://mermaid.live) to edit/export, or just view the `.md` files directly on GitHub / VS Code, which render Mermaid natively.

## Structure & data

| Diagram | File |
| --- | --- |
| Component diagram | [mbank-component-diagram.md](mbank-component-diagram.md) |
| Deployment diagram | [mbank-deployment-diagram.md](mbank-deployment-diagram.md) |
| Class diagram | [mbank-class-diagram.md](mbank-class-diagram.md) |
| Entity-relationship diagram (ERD) | [mbank-erd.md](mbank-erd.md) |
| Object diagram | [mbank-object-diagram.md](mbank-object-diagram.md) |
| Use case diagram | [mbank-usecase-diagram.md](mbank-usecase-diagram.md) |

## Behaviour — sequence diagrams

| Flow | File |
| --- | --- |
| Register + OTP verification | [mbank-sequence-register-otp.md](mbank-sequence-register-otp.md) |
| KYC approval | [mbank-sequence-kyc-approval.md](mbank-sequence-kyc-approval.md) |
| Step-up transfer (428 retry) | [mbank-sequence-stepup-transfer.md](mbank-sequence-stepup-transfer.md) |
| Transaction rollback | [mbank-sequence-rollback.md](mbank-sequence-rollback.md) |
| Automated tier evaluation | [mbank-sequence-tier-evaluation.md](mbank-sequence-tier-evaluation.md) |

## Behaviour — activity diagrams

| Flow | File |
| --- | --- |
| KYC onboarding (swimlanes) | [mbank-activity-onboarding.md](mbank-activity-onboarding.md) |
| Outbound transaction (withdraw / transfer) | [mbank-activity-transaction.md](mbank-activity-transaction.md) |
| Tier evaluation batch | [mbank-activity-tier-evaluation.md](mbank-activity-tier-evaluation.md) |

## Notes

- The **ERD** and **class diagram** are generated from [`prisma/schema.prisma`](../../prisma/schema.prisma) — regenerate from there if the schema changes.
- Mermaid has no native **use case** or **object** diagram type; those use flowchart / classDiagram conventions (documented at the top of each file).
