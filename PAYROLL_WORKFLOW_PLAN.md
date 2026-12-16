# Orion Merchant Payroll workflow

## Payroll page

Open Payroll to the current pay month. Put the month selector, department filter, search, **Export**, and **Pay all** above one table. Show selected employee count and total net pay when rows are selected.

| Employee | Attendance | Payment account | Net pay | Status | Actions |
| --- | --- | --- | --- | --- | --- |
| Name, department and designation | Present, late, absent and leave counts | Bank and last four digits, or another saved payment method | Amount for this month | Draft, Reviewed, Locked or Paid | Adjust pay, Review or Lock, Record payment, View payslip |

On narrow screens, group employee information and attendance in compact cells and put row actions in a menu. Use the current dialog, combobox, status badge and table patterns. Keep editable earnings and deductions in a drawer that shows the recalculated net pay before saving. Show missing salary, incomplete attendance and missing payment details on the affected row.

## Employee setup and attendance

- In Staff → Employee profile, save the salary structure with an effective date, plus department and designation. The Add employee and Invite account process lets an authorized user save salary information before sending the login invitation. Employees without a login can still have payroll. A salary change applies to the effective period. A bonus or deduction entered for one month applies to that month. Invitation emails continue to contain account setup details.
- Store a valid delivery mobile number before an employee is included in a payment batch. If the employee uses a different number for WhatsApp, record it separately and verify the recipient and their channel preference. A mobile number also supports employees who use SMS only. Show a missing-number prompt on existing profiles rather than inventing numbers during migration.
- Build daily attendance from the scheduled work dates and recorded attendance or approved leave. Present counts attendance including late arrivals. Late is a separate count within Present. A day marked leave is not counted again as absent. Non-working dates remain outside the absence count. Split paid and unpaid leave in the detail view and reconcile missing attendance before locking. Start with manual daily entry and correction so the first release can run without a device integration.

## Calculation

The pay period follows its calendar month. Show the exact dates and the divisor used for each calculation on the payslip.

- **Incomplete month**. For an applicable joining or leaving month under Rule 114, divide the relevant monthly pay by the actual total days of that month and multiply by the eligible days in employment, including applicable holidays. With a monthly wage of ৳28,000 and 14 eligible days in a 28-day February, the prorated wage is ৳14,000. The divisor will be 29, 30 or 31 when that is the month's length. [Bangladesh Labour Rules, Rules 114–115](https://mccibd.org/wp-content/uploads/2021/09/Bangladesh-Labour-Rules-2015.pdf#page=69)
- **Unpaid absence during employment**. Section 126 ties a deduction to time the employee was required to work and limits the deduction to wages for the relevant absence. Where Rule 115 applies, calculate the daily absence rate using the qualifying monthly wage components divided by 30. Confirm applicability and the wage components for the hotel's workers before enabling automatic deductions. Keep both the attendance facts and the applied rule visible. [Labour Act, section 126](https://bef.org.bd/wp-content/uploads/2026/12/Bangladesh-Labour-Act-2006_English-Project.pdf#page=101) · [Labour Rules, Rule 115](https://mccibd.org/wp-content/uploads/2021/09/Bangladesh-Labour-Rules-2015.pdf#page=69)
- **Worked example**. Take a ৳30,000 base, ৳3,000 allowances, ৳2,000 bonus, and two eligible full unpaid absence days. If the qualifying absence wage base is ৳30,000 under Rule 115, the absence deduction is ৳2,000 and net pay is ৳33,000. Any other allowed deduction has its own reason and line. Late arrival is tracked and never silently converted into an absence or flat fine. For partial days, a proposed deduction uses verified scheduled time missed and the applicable rule. [Labour Rules, Rule 115](https://mccibd.org/wp-content/uploads/2021/09/Bangladesh-Labour-Rules-2015.pdf#page=69)
- Use decimal arithmetic and round at the payslip line level. Lock the salary version, attendance counts, divisor, reasons and breakdown with the month. Older approved and paid records retain their saved values. Changes after locking use an auditable adjustment.

## Single and bulk payment

- Keep the existing Draft → Reviewed → Approved → Paid transitions. Display Approved as **Locked** in the table. The row action follows the current state. Staff with the existing review/edit, approval and payment permissions can only carry out the matching steps.
- **Lock selected** opens a summary with eligible rows and separate reasons for anything excluded. Locking snapshots each selected payslip after review. For payment, **Pay all** opens a confirmation dialog for the selected month with employee, designation, department, masked destination, net pay and the grand total. Clearly indicate the count and whether the operation includes all eligible rows across pages or just the selected rows. Already-paid, unlocked and incomplete records are listed as excluded.
- First release records payments already completed outside Orion. In that confirmation, enter the payment date, method, where it was paid from and its reference. Use a shared batch reference for a confirmed external batch or a per-person reference for separate transfers. If only some payments succeeded, record those rows and leave the rest ready to pay. A single payment uses the same checks and receipt flow.
- Validate the month, employee, status, expected revision and permissions just before committing. Compare the confirmed totals with the saved values. Keep one successful payment per payslip and reuse the batch result when a request is retried. Show the outcome per row and update Accounting from the resulting Paid records. Bank payout integration can be added later without changing the confirmation design.

## Export and employee receipts

- **Export → PDF** and **Export → CSV** use the selected month and clearly identified rows. Export the breakdown the user is authorized to view. Payroll summary exports and individual receipts use different layouts. Include payroll status and applicable payment reference. Mask account information and prevent names or descriptions from becoming spreadsheet formulas.
- Today the payslip calls the browser's print dialog. For a direct PDF download, render a controlled HTML/CSS template to PDF with WeasyPrint and serve the result as an authenticated download. Use print styles, embedded Bangla fonts and page breaks suitable for longer payrolls. Use the same template for the employee receipt. [WeasyPrint HTML-to-PDF documentation](https://doc.courtbouillon.org/weasyprint/latest/first_steps.html)
- After payment is recorded, create one receipt delivery job for the employee. The individual receipt shows the month, Present, Late, Absent and Leave, base salary, allowances, bonuses, itemized deductions, net pay, amount paid and masked payment details. Deliver it by a private link that works for employees without an Orion login after recipient verification.
- Prefer WhatsApp for a verified number with opt-in. Use an approved payroll receipt notification template and the private receipt link. Use SMS with a short notification and private link for the SMS preference or a terminal WhatsApp delivery failure. Track the provider's delivery status, avoid duplicate messages on retries, and show failed delivery separately from Paid. Live delivery requires configured WhatsApp Business and SMS service. [Meta WhatsApp opt-in](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in) · [Meta Cloud API delivery statuses](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api?entity=request-13382743-c3aa76a8-be80-43e1-9722-24c5c8fc3fc5)

## Build and verify

1. Ship salary and delivery contact setup, daily attendance entry, and the monthly Payroll table. Keep existing payslips navigable.
2. Ship reviewed calculation, locking and manual single and batch payment. Use isolated records to exercise short months, leap years, mid-month hire, late arrival, paid leave, duplicate confirmation and partial results.
3. Ship CSV, HTML-based PDF, and receipt delivery. Test Bangla rendering, larger exports, permissions across hotels, an employee without an account, WhatsApp delivery failure, SMS fallback and duplicate delivery callbacks. Connect live providers after their templates, credentials and callback setup are available.
