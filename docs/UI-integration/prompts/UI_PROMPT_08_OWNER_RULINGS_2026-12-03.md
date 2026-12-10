# UI prompt 08 — owner rulings on M&R discounts and after-hours (backend c749591, 2026-12-03)

Paste into the M&R UI session after prompt 07. No new routes, no DTO changes; the API contract (repair-api.final2.json) is unchanged.

| # | Screen | Backend behaviour now | UI change |
|---|---|---|---|
| 1 | Record approval (PARTIAL) | A DISCOUNT line that is approved shrinks in proportion to the work approved in its group (half the work approved → half the discount), then is capped so the net is never below 0. The server returns the amount. | Keep approve / reject only for discount lines (no amount box). After saving, show the **approvedAmount the server returns** for each discount line; do not compute it in the browser. |
| 2 | Work order start | An owner billed ON_COMPLETION never gets the after-hours / weekend / holiday surcharge at work start. | Nothing to build. If the screen explains the surcharge, add "not for owners billed on completion". |
| 3 | Credit note (Revenue, M&R invoice) | Discount lines are never credited: picking one returns **400** ("discounts are not credited"). An invoice with discount lines is credited at most its net (409 above that). "Credit everything" (no lines sent) now **succeeds** and credits the net from the work lines, closing the invoice (it used to return 409). | Hide discount lines (negative amount) from the credit-line picker, or show them read-only. Show "Credit everything = net {invoice subtotal − already credited}" on invoices that carry discounts. Show the 400 / 409 detail text as returned. |
| 4 | Discount VAT | Unchanged: one discount line on the total; when the work has mixed VAT rates it carries its own charge code's VAT. | Nothing. |

Mock: update the credit-note handler to match row 3 (400 for a negative line, net cap, credit-everything = net).
