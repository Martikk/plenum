# GamePlanPro security groups → Plenum

T-21 (R6). Source of truth: `GPP_GROUPS` in `src/lib/logic.ts`; Settings › Access groups › "GamePlanPro security groups → Plenum" shows the same table and adds the groups in one click.
Every login has one role; a group, when set, replaces the role’s default permissions (managers always keep users.manage and settings.edit).

| GPP group | Plenum role | Plenum access group | Permissions | Own work orders only | Note |
|---|---|---|---|---|---|
| System Admin | manager | — (role default) | role default | no | Everything, incl. users and settings |
| Manager | manager | — (role default) | role default | no | Everything |
| Office Staff | dispatcher | — (role default) | role default | no | Dispatch, records, invoices draft, quotes |
| Invoicing | coordinator | Invoicing | invoices.edit, invoices.approve, invoices.credit, office.records | no | Invoice review, approve, credits |
| Accounting Clerk | coordinator | Accounting clerk | invoices.edit, invoices.approve, invoices.credit, audit.view | no | Invoices and exports, no scheduling |
| Estimator | coordinator | Estimator | quotes.send, office.records, pricebook.edit | no | Quotes and price book |
| Field Leader | tech | Field leader | schedule.self, quotes.send | no | Tech who self-schedules and sends quotes |
| Technician | tech | — (role default) | role default | no | Own jobs on the phone |
| Contractor | tech | Contractor | none | yes | Sees only work orders they are on |
| Vacation Manager | dispatcher | Vacation manager | timeoff.approve, schedule.others | no | Approves time off |
| Posted Issues Manager | dispatcher | Issues manager | issues.manage, office.records | no | Manages all issues |
| Safety Manager | dispatcher | Safety manager | issues.manage, audit.view | no | Safety issues and audit; lone-worker alerts via Settings |
| Instructor | tech | — (role default) | role default | no | Training: use the test copy (Admin › Test copy) |
| Guest | tech | Guest (read only) | none | yes | Read-mostly; sees only jobs they are put on |
| Customer | customer | — (role default) | role default | no | Customer portal login |
| Programmer | manager | — (role default) | role default | no | No equivalent needed: platform support has its own access |
| System | — | — (role default) | role default | no | GPP internal account: not migrated |

Assumptions to confirm at cutover: **Instructor** (no GPP data on what it grants; mapped to a tech login, training in the test copy) and **Programmer** (vendor access; not migrated as a user). Permission → API check is verified by e2e wave48 (UI shown exactly when the API allows it).
