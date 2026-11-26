# InvoiceRelay design

Reading this as: an invoice workspace for independent builders and small businesses, in a precise accounting-desk style, dial ENERGY 1 / RHYTHM 2 / MOTION 1.

Antislop DURING was explicitly selected by the user for this project.

- Product name as text; no generated logo, avatar, illustration or decorative icon system.
- Paper white #ffffff, pale slate #f1f5f9, ink #182638, maritime blue #145b76, muted text #475569. The blue identifies actions and links; whitespace separates invoice rows from receipt evidence.
- Use a system humanist sans stack (Segoe UI first on Windows) for comfortable business reading and tabular numeric figures for invoice amounts. No decorative monospace headings.
- The main workspace has a slim header, a strong page title and New invoice action, then a ledger list beside a larger invoice-detail pane. Narrow screens stack them and keep payment controls at least 44px.
- Invoice detail uses an actual document hierarchy: reference, amount, merchant, due date, status, payment action, then evidence timeline. Avoid dashboard statistic cards and marketing sections.
- Real empty state on first visit. A clearly labeled sandbox walkthrough can demonstrate the flow, but never marks simulated hashes or settlements as real network evidence.
- Light theme is deliberate for invoices and documents. Subtle hover/focus transitions only; status change animation must honor reduced-motion preference.
- Show wallet rejection, wrong network, disconnected wallet, unavailable RPC and awaiting callback as distinct actionable states.
- Visible labels, focus rings, keyboard access, readable contrast, no horizontal overflow at 375px. Any modal closes on Escape and restores focus.
- Product copy uses plain English. Never claim production readiness, audited security, guaranteed payment, real users or fabricated balances.
