# Frontend Integration Guide — Notifications, Realtime Events & Branch APIs

Backend: `mbank-backend` (Express 5 + Socket.IO + Prisma/Postgres)
Base URL: `http://localhost:<PORT>` · Swagger: `/api-docs`

---

## 1. Conventions

### Auth
All REST endpoints require a Bearer token:

```
Authorization: Bearer <accessToken>
```

- **Customer** tokens come from `/api/auth` login.
- **Manager** tokens come from `/api/manager` login. Managers have a `role`: `Admin` or `Branch_Manager`.

### Response envelope
Every endpoint returns:

```jsonc
// success
{ "success": true, "data": <payload>, "message": "optional human message" }

// error
{ "success": false, "error": "reason", "message": "optional detail" }
```

Validation failures are `400` with `error: "Validation failed"` and `message` = JSON string of `[{ field, message }]`.

### Paginated lists
List endpoints put pagination **inside** `data`:

```jsonc
{
  "success": true,
  "data": {
    "data": [ /* items */ ],
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3
  }
}
```

Common query params: `page` (default 1), `limit` (default 20, max 100).

---

## 2. Notification APIs (persistent inbox, read/unread state)

Every realtime event (section 3) is also persisted as a notification row for each recipient, so users see missed events after reconnecting. Two identical API surfaces:

| Audience | Base path | Auth |
|---|---|---|
| Manager (any role) | `/api/manager/notifications` | Manager token |
| Customer | `/api/notifications` | Customer token |

Users only ever see **their own** notifications; a foreign/unknown id returns `404`.

### Notification object

```jsonc
{
  "id": "uuid",
  "eventType": "alert:new",            // realtime event name that produced it (see §3)
  "title": "Security alert",           // short heading for the inbox row
  "body": "…human-readable summary…",  // nullable
  "metadata": { /* full original realtime event payload (see §3 shapes) */ },
  "isRead": false,
  "readAt": null,                      // ISO-8601 when read, else null
  "createdAt": "2026-07-11T10:15:00.000Z"
}
```

### Endpoints (same for both surfaces)

#### `GET /` — list my notifications
Query params:
| Param | Type | Notes |
|---|---|---|
| `page` | int ≥ 1 | default 1 |
| `limit` | int 1–100 | default 20 |
| `status` | `read` \| `unread` | omit for all |
| `eventType` | string | e.g. `alert:new`, `support:message:new` |

Returns a paginated list (newest first) of Notification objects.

#### `GET /unread-count` — badge count
```jsonc
{ "success": true, "data": { "unread": 7 } }
```

#### `PATCH /read-all` — mark everything read
```jsonc
{ "success": true, "data": { "markedRead": 7 }, "message": "All notifications marked as read" }
```

#### `PATCH /:notificationId/read` — mark one read
Returns the updated Notification object. `404` if not found / not yours.

#### `PATCH /:notificationId/unread` — mark one back unread
Returns the updated Notification object (with `readAt: null`).

### Suggested frontend flow
1. On app load: `GET /unread-count` for the bell badge.
2. On any incoming socket event (§3): increment the badge locally (or refetch the count).
3. Bell dropdown / inbox page: `GET /?status=unread` then `GET /` for the full list.
4. On click of an item: `PATCH /:id/read`.
5. "Mark all read" button: `PATCH /read-all`.

---

## 3. Realtime events (Socket.IO)

### Connecting

```js
import { io } from "socket.io-client";

const socket = io(BASE_URL, {
  auth: { token: accessToken },   // manager OR customer access token
});

socket.on("connected", (ack) => { /* see below */ });
socket.on("connect_error", (err) => { /* "Unauthorized: …" */ });
```

Rooms are assigned server-side from the token — the client never joins rooms manually:

| Who | Receives |
|---|---|
| Admin manager | **All branches'** manager events |
| Branch_Manager | Only **their branch's** manager events |
| Customer | Only their **personal** events |

### `connected` (ack on connect)
- Manager: `{ message, role, branchId }`
- Customer: `{ message, customerId }`

### Manager-facing events

Every payload includes `branchId` and an ISO-8601 timestamp (`createdAt` or `at`). All amounts are **decimal strings** (e.g. `"1500.00"`).

#### `transaction:new` — every processed deposit / withdrawal / transfer
```jsonc
{
  "id": "uuid", "type": "Deposit|Withdrawal|Transfer_In|Transfer_Out",
  "amount": "1000.00", "status": "Completed",
  "accountNumber": "…", "customerName": "…",
  "branchId": "uuid", "createdAt": "ISO-8601"
}
```

#### `transaction:rolledback` — a manager rolled back a transaction
```jsonc
{
  "transactionId": "uuid", "type": "…", "amount": "1000.00",
  "accountNumber": "…", "customerName": "…",
  "branchId": "uuid", "byManagerId": "uuid", "at": "ISO-8601"
}
```

#### `alert:new` — high-value transaction crossed the alert threshold
Fires when `transaction.amount >= highValueAlertThreshold` (admin-configurable, see §4 below; default **10,000**). Currently `severity` is always `"high"` — `"critical"` is modeled but not yet assigned by any rule.
```jsonc
{
  "alertId": "uuid", "transactionId": "uuid", "type": "…",
  "amount": "50000.00", "accountNumber": "…", "customerName": "…",
  "branchId": "uuid", "reason": "…",
  "severity": "high" | "critical", "at": "ISO-8601"
}
```

#### `alert:resolved` — a manager resolved/dismissed a security alert
```jsonc
{ "alertId": "uuid", "branchId": "uuid", "resolutionStatus": "Resolved|Dismissed", "byManagerId": "uuid", "at": "ISO-8601" }
```

#### `account:frozen` / `account:unfrozen` — manager froze / reinstated a customer
```jsonc
{
  "accountId": "uuid", "accountNumber": "…",
  "customerId": "uuid", "customerName": "…", "branchId": "uuid",
  "status": "Frozen" | "Active", "reason": "string|null",
  "byManagerId": "uuid", "at": "ISO-8601"
}
```

#### `customer:registered` — new customer signup
```jsonc
{ "customerId": "uuid", "customerName": "…", "email": "…", "branchId": "uuid", "status": "Unverified", "at": "ISO-8601" }
```

#### `support:ticket:new` — customer opened a support ticket
```jsonc
{ "ticketId": "uuid", "subject": "…", "category": "…", "status": "Open", "customerId": "uuid", "customerName": "…", "branchId": "uuid", "at": "ISO-8601" }
```

#### `support:message:new` (to staff) — customer posted a ticket message
```jsonc
{
  "ticketId": "uuid", "subject": "…", "status": "…",
  "messageId": "uuid", "senderType": "Customer", "senderName": "…",
  "preview": "first characters…", "customerId": "uuid", "branchId": "uuid", "at": "ISO-8601"
}
```

### Customer-facing events

#### `support:message:new` (to customer) — staff replied to their ticket
Same shape as above with `senderType: "Manager"`. Delivered only to that customer's socket.

### Event ↔ notification mapping

Every event above is also stored in the inbox with `eventType` = the socket event name. Manager events fan out to **all active Admins + active managers of that branch**; the customer support reply is stored for that customer only. So the socket layer is the "live" signal and the REST inbox is the durable record — the payload in `metadata` is identical to the socket payload.

---

## 4. System Settings API (Admin only)

Base path: `/api/manager/system-settings` — singleton row (no id needed), Admin-only writes; any authenticated manager can read.

### Settings object (relevant fields — see Swagger for the full set)

```jsonc
{
  "id": 1,
  "maintenanceMode": false,
  "defaultDailyCountLimit": 5,
  "defaultDailyAmountLimit": "1000.00",
  "maxAmountPerTransaction": "1000.00",
  "highValueAlertThreshold": "10000.00",   // triggers alert:new — see §3
  "workingHoursStart": "09:00:00",
  "workingHoursEnd": "17:00:00",
  "noticeAnnouncement": null,
  "updatedBy": "uuid|null",
  "updatedByManager": { "id": "uuid", "fullName": "…", "email": "…", "role": "…" } ,
  "updatedAt": "ISO-8601"
}
```

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | Any manager | Returns the singleton settings row |
| PATCH | `/` | Admin only | Partial update (≥1 field). Amounts accept a number or numeric string. |

**`highValueAlertThreshold`** — transactions at or above this amount raise a `High_Value_Transaction` security alert (`alert:new`, see §3). Default **10,000**; update via `PATCH /` with `{ "highValueAlertThreshold": 5000 }`. Takes effect within ~10s (server-side cache TTL) — no restart needed.

---

## 5. Branch APIs (Admin only)

Base path: `/api/manager/branches` — **every endpoint requires an Admin-role manager token** (`Branch_Manager` gets `403`).

### Branch object
```jsonc
{
  "id": "uuid",
  "name": "Yangon Central",
  "address": "No. 12, Merchant Road, Yangon",   // nullable
  "createdAt": "ISO-8601",
  "_count": { "customers": 12, "managers": 3 }
}
```

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| GET | `/` | `page, limit, search` | Paginated; `search` matches name/address (case-insensitive) |
| GET | `/:branchId` | — | `404` if missing |
| POST | `/` | `{ name (2–120 chars, required), address? (≤255) }` | `201`; `409` on duplicate name (case-insensitive) |
| PATCH | `/:branchId` | `{ name?, address? }` (≥1 field; `address: null` clears it) | `409` on name conflict |
| DELETE | `/:branchId` | — | `409` if any customers or managers are still assigned |

### Public branch list (for customer registration)

`GET /api/branches` — **public, no authentication.** Read-only list for the
registration branch picker. Returns only `id`, `name`, `address` (no counts), all
branches sorted by name. Not paginated.

```jsonc
{
  "success": true,
  "data": {
    "data": [
      { "id": "uuid", "name": "Main Branch", "address": "Headquarters" }
    ]
  }
}
```

Registration (`POST /api/auth/register`) now **requires** a `branchId` from this
list: `{ fullName, email, password, branchId }`. Unknown branch → `404 "Selected
branch not found"`; missing/invalid → `400`.

---

## 6. Account Tier APIs

Base path: `/api/manager/account-tiers` — **reads** (`GET`) allowed for any authenticated manager (Admin or Branch_Manager); **writes** (`POST`/`PATCH`/`DELETE`) require Admin (`Branch_Manager` gets `403`). Reads are open to Branch_Managers because they already have permission to manually override a customer's tier via `PATCH /api/manager/customers/:customerId/tier` and need the tier list to do so.

### Account Tier object

```jsonc
{
  "id": "uuid",
  "name": "Gold",
  "maxDailyAmount": "5000.00",           // 0 = falls back to the system-settings default
  "maxDailyCount": 20,                   // 0 = falls back to the system-settings default
  "requiresStepUpAuth": false,
  "qualifyingDepositVolume": "100000.00", // cumulative deposit volume to auto-qualify
  "qualifyingAccountDays": 90,            // min account age (days) to auto-qualify
  "qualifyingTxCount": 30,                // min completed transactions to auto-qualify
  "_count": { "customers": 42 }
}
```

| Method | Path | Body / Query | Notes |
|---|---|---|---|
| GET | `/` | `page, limit, search` | Paginated, ordered by `qualifyingDepositVolume` ascending; `search` matches name |
| GET | `/:tierId` | — | `404` if missing |
| POST | `/` | `{ name (2–80 chars, required), maxDailyAmount?, maxDailyCount?, requiresStepUpAuth?, qualifyingDepositVolume?, qualifyingAccountDays?, qualifyingTxCount? }` | `201`; unspecified numeric fields default to `0`/`false`; `409` on duplicate name (case-insensitive) |
| PATCH | `/:tierId` | Same fields, all optional (≥1 required) | `409` on name conflict |
| DELETE | `/:tierId` | — | `409` if any customers are still assigned to this tier |

**How qualifying fields are used**: a nightly background job (`tier-evaluation`) automatically upgrades a customer to the highest tier whose `qualifyingDepositVolume`/`qualifyingAccountDays`/`qualifyingTxCount` they meet — upgrade-only, never auto-downgrades. Managers can also manually override a customer's tier at any time via the customer-management API regardless of these thresholds.

---

## 7. Dashboard Chart APIs

Base path: `/api/manager/dashboard/charts` — any authenticated manager (Admin or Branch_Manager), except **branch-comparison which is Admin-only** (`403` for Branch_Manager). Branch_Managers get data scoped to their own branch; Admins see all branches.

**Shared conventions:**

- **Window params** (where noted): `days` (int, 1–365, default 30) **or** explicit `from`/`to` dates (inclusive; override `days`; a date-only `to` like `"2026-07-01"` covers that whole UTC day). Invalid range (`from` after `to`) → `400`.
- **Buckets are UTC calendar days, zero-filled server-side** — every period in the window is present even with zero activity, so never interpolate gaps client-side.
- **Money values are decimal strings** with two fraction digits (`"125000.00"`).
- Only **Completed** transactions of the four activity types count; reversal entries (rollback corrections) are excluded from all charts.

### 7.1 `GET /transaction-volume` — volume trend (stacked area / line)

Params: `days` | `from`/`to`, `granularity=day|week` (default `day`; week buckets are keyed by their Monday).

```jsonc
{
  "granularity": "day",
  "series": [
    { "date": "2026-07-10", "deposits": "51750.00", "withdrawals": "0.00", "transfers": "12100.00", "count": 10 }
    // one row per day/week, zero-filled
  ]
}
```

Note: `transfers` sums **both legs** (Transfer_In + Transfer_Out) so branch views capture inbound and outbound activity — an internal transfer contributes twice to the global total.

### 7.2 `GET /transaction-mix` — composition (donut)

Params: `days` | `from`/`to`.

```jsonc
{
  "items": [
    { "type": "Deposit",      "count": 8, "amount": "52400.00" },
    { "type": "Withdrawal",   "count": 0, "amount": "0.00" },
    { "type": "Transfer_In",  "count": 2, "amount": "6050.00" },
    { "type": "Transfer_Out", "count": 2, "amount": "6050.00" }
  ]  // always all four types, zero-filled
}
```

### 7.3 `GET /customer-growth` — registrations (column + cumulative line)

Params: `days` | `from`/`to`.

```jsonc
{
  "series": [
    { "date": "2026-07-10", "registered": 1, "approved": 1, "cumulative": 3 }
  ]
}
```

- `cumulative` includes customers registered **before** the window.
- ⚠️ `approved` is **cohort-based**: customers registered that day whose status is Active/Frozen *today* (there is no stored approval timestamp) — not approvals performed that day.

### 7.4 `GET /alerts-summary` — security alerts (grouped bar + KPI tile)

Params: `days` optional — **omit for all-time** (windowed on alert creation date when given).

```jsonc
{
  "byStatus": [
    { "status": "Open",      "high": 4,  "critical": 2 },
    { "status": "Resolved",  "high": 12, "critical": 3 },
    { "status": "Dismissed", "high": 7,  "critical": 1 }
  ],  // always all three statuses, zero-filled
  "avgResolutionMinutes": 94   // null when nothing has been resolved yet
}
```

### 7.5 `GET /tier-distribution` — customers per tier (donut)

No params.

```jsonc
{
  "items": [
    { "tierId": "uuid", "tierName": "Standard", "customers": 320 }
    // every tier, ordered entry → premium; zero-customer tiers included
  ]
}
```

### 7.6 `GET /branch-comparison` — per-branch (horizontal bar, **Admin only**)

Params: `days` | `from`/`to` (applies to volume/transactions; `customers` is the all-time total). Only render this chart when `role === 'Admin'` — Branch_Managers get `403`.

```jsonc
{
  "items": [
    { "branchId": "uuid", "branchName": "Main Branch", "volume": "64500.00", "transactions": 12, "customers": 3 }
    // sorted by volume descending
  ]
}
```

---

## 8. Step-Up Authentication (customer transfers/withdrawals)

Applies to `POST /api/transactions/transfer` and `POST /api/transactions/withdraw`.

When the transaction would exceed the customer's **tier daily limits** (amount or
count) and the tier has `requiresStepUpAuth: true`, the limit is *soft*: instead
of a 403 the API answers **`428 Precondition Required`** and emails a 6-digit OTP
to the customer. Tiers without `requiresStepUpAuth` keep the hard `403`.

Frontend flow:

1. Send the transfer/withdraw as usual.
2. On **428** → show an OTP prompt ("This exceeds your daily limit — enter the
   code we emailed you").
3. Repeat the **exact same request** (same `Idempotency-Key`) with the extra body
   field `stepUpOtp: "123456"`.
4. `201` → done. `401` → wrong/expired code (let the user retype; if expired,
   resend by repeating the request *without* `stepUpOtp` to get a fresh 428+email).

Notes:
- The OTP is **single-use** — each over-limit transaction needs its own code.
- Codes expire after the standard OTP window; re-triggering the 428 within 60s
  reuses the already-sent code (no duplicate emails on double-click).
- `stepUpOtp` is ignored when the transaction is within limits.

---

## 9. Beneficiary APIs (customer)

Base path: `/api/beneficiaries` — **customer token** required. Saved transfer
recipients so the transfer form can offer a pick-list. Transfers still go through
`POST /api/transactions/transfer` with the beneficiary's `accountNumber`.

### Beneficiary object
```jsonc
{
  "id": "uuid",
  "nickname": "Bestie",
  "accountNumber": "104346767470",
  "holderName": "Test target",     // resolved live from the account holder
  "canReceive": true,              // false → target can't receive transfers right now (grey it out)
  "createdAt": "ISO-8601"
}
```

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/` | — | `{ data: Beneficiary[] }`, newest first, not paginated |
| POST | `/` | `{ accountNumber, nickname (≤80) }` | `201`; `404` unknown account, `400` own account, `409` already saved |
| PATCH | `/:beneficiaryId` | `{ nickname }` | Rename only |
| DELETE | `/:beneficiaryId` | — | `404` if not yours (ownership-scoped) |

---

## 10. Customer settings / limits view

`GET /api/transactions/limits` — **customer token.** Read-only overview for a
"my account / limits" panel: current tier, whether it needs step-up auth, and the
effective daily outbound limits with today's used/remaining.

```jsonc
{
  "account": { "accountNumber": "106668672401", "balance": "300.00", "status": "Active" },
  "tier":    { "id": "uuid", "name": "Basic", "requiresStepUpAuth": false },
  "dailyLimits": {
    // Limits apply to outbound activity only (withdrawals + outgoing transfers).
    "amount": { "limit": "1000.00", "used": "200.00", "remaining": "800.00" },
    "count":  { "limit": 50,        "used": 1,         "remaining": 49 }
  },
  "perTransactionCap": null   // global single-txn cap; null = no cap
}
```

Notes:
- A `null` `limit`/`remaining` means **unlimited** for that dimension — render as "No limit".
- `used`/`remaining` reset daily (local server midnight) and count only completed
  withdrawals + outgoing transfers; deposits and incoming transfers don't consume the limit.
- `remaining` never goes negative (clamped at 0).
- When `tier.requiresStepUpAuth` is true, hitting the limit triggers the §8 step-up
  OTP flow rather than a hard rejection — useful to hint in the UI.

---

## 11. Public system status / maintenance screen

`GET /api/status` — **public, no auth.** Poll this at app boot and on an interval
(e.g. every 30–60s) to decide whether to show a maintenance screen or a notice banner.
Cheap to poll (reads cached flags). No token required — during maintenance customers
can't log in, so this must work unauthenticated.

```jsonc
{
  "success": true,
  "data": {
    "maintenanceMode": false,           // true → gate the whole app behind a maintenance screen
    "notice": null,                     // admin announcement (string) or null — show as a banner
    "maintenanceMessage": null,         // message for the maintenance screen; null unless in maintenance
    "serverTime": "2026-07-12T16:30:06.446Z"
  }
}
```

During maintenance:

```jsonc
{
  "maintenanceMode": true,
  "notice": "Scheduled upgrade 2–4 AM. We will be back shortly.",
  "maintenanceMessage": "Scheduled upgrade 2–4 AM. We will be back shortly.",  // falls back to a default if no notice set
  "serverTime": "…"
}
```

Frontend usage:

- **`maintenanceMode === true`** → render the full maintenance screen using `maintenanceMessage`.
- **`notice` present (not in maintenance)** → show it as an info banner above the app.
- Customer-facing transaction endpoints also return **`503`** with the notice while
  maintenance is on, so treat a `503` on any customer call as "show the maintenance screen"
  (a fallback in case the poll is stale). Manager endpoints are unaffected — staff can
  still log in and turn maintenance off.
- Endpoint fails open: on a backend hiccup it reports `maintenanceMode: false` rather than trapping users.

---

## 12. Error status codes (all APIs)

| Code | Meaning |
|---|---|
| 400 | Validation failed (Zod) / malformed JSON |
| 401 | Missing/invalid/expired token (or invalid step-up OTP) |
| 403 | Wrong role, deactivated account, or cross-branch access |
| 404 | Resource not found (or not owned by you, for notifications) |
| 409 | Conflict — duplicate name, invalid state transition, delete blocked |
| 428 | Step-up verification required (see §8) |
| 500 | Unexpected server error |
