import { execFile } from "node:child_process";
import { AppError } from "../../core/errors.js";
import { calendarDate } from "../../lib/business-date.js";
import { escapeHtml } from "../../lib/notify.js";
import type { getEmployeePayroll } from "./payroll.service.js";

type ReceiptPayslip = Awaited<ReturnType<typeof getEmployeePayroll>>["payslip"];

const formatMonth = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const formatPaidDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Dhaka" });
const formatAmount = new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT" });

export async function renderPayrollReceipt(payslip: ReceiptPayslip): Promise<Buffer> {
    if (!payslip || payslip.status !== "PAID" || !payslip.paidAt || !payslip.paymentReference) {
        throw new AppError(409, "A receipt is available after payroll is marked paid.");
    }

    const month = formatMonth.format(calendarDate(`${payslip.month}-01`));
    const role = [payslip.designation, payslip.department].filter(Boolean).join(" · ");
    const rows = [
        ["Base salary", payslip.baseSalary],
        ["Allowances", payslip.allowances],
        ["Gross pay", payslip.grossPay],
        ["Deductions", payslip.deductions],
    ];
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Payroll receipt · ${month}</title>
<style>
  @page { size: A4; margin: 23mm; }
  body { font: 11pt/1.45 "Noto Sans", "Noto Sans Bengali", sans-serif; color: #172033; }
  header { border-bottom: 1px solid #d2d9e2; padding-bottom: 16pt; margin-bottom: 18pt; }
  h1 { margin: 0 0 4pt; font-size: 23pt; }
  h2 { margin: 0; font-size: 14pt; }
  p { margin: 3pt 0; overflow-wrap: break-word; }
  .muted { color: #46556b; }
  table { border-collapse: collapse; width: 100%; margin: 18pt 0; table-layout: fixed; }
  th, td { border-top: 1px solid #d2d9e2; padding: 8pt 10pt; }
  th { text-align: left; font-weight: normal; }
  td { text-align: right; }
  .net { background: #edf5ef; }
  .net th, .net td { font-weight: bold; }
  .payment { break-inside: avoid; }
</style>
</head>
<body>
  <header>
    <h1>Payroll receipt</h1>
    <p>${escapeHtml(payslip.hotelName)}</p>
    <p class="muted">${month} · Paid</p>
  </header>
  <h2>${escapeHtml(payslip.employeeName)}</h2>
  ${role ? `<p class="muted">${escapeHtml(role)}</p>` : ""}
  <table>
    ${rows.map(([label, amount]) => `<tr><th scope="row">${label}</th><td>${formatAmount.format(Number(amount))}</td></tr>`).join("")}
    <tr class="net"><th scope="row">Net paid</th><td>${formatAmount.format(Number(payslip.netPay))}</td></tr>
  </table>
  <section class="payment">
    <p><strong>Paid on</strong> ${formatPaidDate.format(new Date(payslip.paidAt))}</p>
    <p><strong>Payment reference</strong> ${escapeHtml(payslip.paymentReference)}</p>
  </section>
</body>
</html>`;

    return new Promise((resolve, reject) => {
        const renderer = execFile("weasyprint", ["-", "-"], {
            encoding: "buffer", timeout: 15_000, maxBuffer: 4 * 1024 * 1024,
        }, (error, pdf) => {
            if (error) reject(error);
            else resolve(pdf);
        });
        renderer.stdin?.on("error", reject);
        renderer.stdin?.end(html);
    });
}
