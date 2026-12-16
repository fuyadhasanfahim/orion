# Orion Merchant workspace plan

## Starting point

I signed in with a fresh, email-verified test owner and completed the Merchant onboarding wizard in the browser. I entered a hotel name, city, street address and phone, added 10 rooms across two room types, skipped staff invitations and reached the dashboard. The account was created through Orion's existing local test helper, so email delivery and verification were outside this walkthrough.

After onboarding and again after a full refresh, Settings displayed blank hotel profile inputs. The same hotel's name, city, address and phone were present in PostgreSQL and matched the values returned by the Settings service. Onboarding currently does not collect a hotel contact email, so an empty optional Email field is expected. The owner's login email and the hotel's public contact email serve different purposes.

The Merchant sidebar currently groups billing, rates, reports, settings and subscription under Management. Staff and Invitations are in Team. The owner-only Permissions tab is in Settings.

## 1. Fix the hotel profile and prove the onboarding handoff

- Trace the Settings request and form initialization together. Confirm which values reach the browser, when the form mounts, and when React Hook Form receives and applies the defaults. Focus on the registered inputs that render blank despite values in the Settings service.
- Hydrate the form from the active hotel's saved profile. Initialize the editable form after its data loads and scope cached settings to the hotel. After a save, use the returned profile as the new default. Verify that a background refresh does not discard edits and that switching hotels does not show or submit fields from the previous hotel.
- Keep validation and read-only access aligned with the existing API. Review both self-service and invited-owner setup, which create the hotel through different endpoints.
- Browser acceptance test. Create a hotel with recognizable values, add or skip rooms, finish onboarding, open Settings, and check name, city, address and phone on first load and after refresh. Change an address, save, switch hotels if the test user has access to more than one, and verify the correct record on return. Cover a staff account with read-only Settings access.

## 2. Reorganize the Merchant sidebar and move Roles & Access

| Sidebar section | Pages |
| --- | --- |
| Overview | Merchant dashboard |
| Front desk | Reservations, guests and guest billing |
| Room operations | Rooms, housekeeping and maintenance |
| HR & Payroll | Staff, invitations, Roles & Access, payroll runs and payslips |
| Accounting | Finance overview, income, expenses and reconciliation |
| Hotel administration | Hotel settings, rate plans and subscription |

Keep operational reports with their current route and place the sidebar entry where hotel managers use it most. Finance reports belong with Accounting when that module is available. Keep frequent hotel operations near the top of the sidebar.

- Ship the navigation with working destinations. First move the existing Staff, Invitations and Permissions pages into the new structure. Reuse their current components and APIs. Redirect the old Settings permissions tab URL to Roles & Access so bookmarks still work.
- Make access visible at the point of use. Use the same authorization rules for sidebar visibility and direct navigation. Preserve the existing owner-only write rule for role and permission changes during the move. Verify the owner, manager, front-desk and platform support experiences on desktop and in the mobile drawer.
- Apply the current sidebar's responsive patterns and check active states, keyboard navigation, focus return from the drawer and long hotel names. Update the onboarding Team step to point to the new Staff location.

## 3. Build HR on top of the existing staff and membership features

- Keep one employee record per hotel. Link it to a Merchant login and membership when the employee needs app access. Allow an employee to be managed in HR before any invitation is sent. Preserve existing member and invitation records through the migration.
- Start with employee directory, department, job title, employment status and employment dates. Add attendance, shifts and leave after the employee and role models are settled.
- Show job title in HR and access role in Roles & Access. A job title describes the employee's work. An access role grants app actions. Record who changed access, which hotel it affected and when. Review direct API access as well as the UI.

## 4. Release Payroll with a reviewable close

- Start with monthly runs, effective-dated salary, allowances and deductions, net pay, and payslips. Define the pay calendar, calculation rules and required exports before implementing automated calculations.
- Use Draft → Reviewed → Approved → Paid. Grant viewing of individual salary data, editing, approval and marking payment as separate permissions. Store the approved calculation so later changes to salary or employee details preserve the historical payslip. Corrections use adjustments with an audit trail.
- In the first release, record payment references after payment is made and export the run for Finance. Add payment integrations and any jurisdiction-specific automation after requirements and review are complete.
- Test new starters and departures, salary changes between periods, retrying a submission, reopening a draft, duplicate approval, and access from a different hotel.

## 5. Build Accounting around existing Billing

- Keep Billing as the front-desk workflow for folios, invoices, payments and shifts. Finance overview reads those records for collections, invoices and outstanding balances. Show the reporting period and distinguish billed revenue from cash collected.
- Add expense categories, dates, amounts, approval and supporting documents. Show approved payroll expense and actual payroll payouts in the appropriate period, with a link back to the underlying run. Give Finance totals and reconciliation references with explicit permission for individual salary details.
- Link each finance entry to its originating record and make imports or posting retries idempotent. Reconcile shifts, refunds, voided invoices and payroll corrections before expanding into a general ledger or statutory financial statements.

## Release order

Fix Settings and add the browser regression test. Then release the sidebar cleanup and Roles & Access move with the current permissions. Build employee HR records next, followed by payroll and the accounting overview. Finance can surface existing collections and receivables earlier if needed. Link payroll posting once both modules can reconcile the same run.
