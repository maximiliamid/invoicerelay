# UI delivery check

Checked 26 November 2026 against implementation e52319b and public source 25ae30d. Production: https://invoicerelay.vercel.app. This report covers the interface and explicitly labeled local walkthrough. Live cross-chain execution has a separate evidence requirement; this report does not certify deployed contracts.

Evidence: nine Solidity/state tests passed; Next production build passed; independent read-only review passed. Browser checks covered create, validation, payment simulation, receipt simulation, persistence, clipboard, reset accept/cancel, mode switching, missing/rejected wallet and wrong-network handling. Wallet rejection and switching checks used an isolated fake provider, never an actual signature. Production repeated create/payment/receipt at 375px, with no console errors. Keyboard Enter opened New invoice and focused the reference field; focus outline measured 3px. Local blocked-storage testing rendered a useful error instead of crashing.

Live addendum: after deployment, a separate Chrome recording exercised the production UI against real Base Sepolia and Ethereum Sepolia contracts. A restricted local signing adapter connected two distinct testnet accounts; it signed actual creation, payment and withdrawal transactions. The receipt appeared automatically. public/demo.mp4 records this 60.68-second run, and public/live-evidence.json contains its matching hashes. This is additional live evidence, separate from the earlier fake-provider error tests.

## Hard gate

- R-02 PASS: product copy contains no em dash.
- R-03 PASS: 375, 768 and 1440px checks had no horizontal overflow; 200% text at 375px retained the layout.
- R-17 PASS: no adoption, uptime or performance statistics are displayed.
- R-18 PASS: no testimonials or fictional customers are displayed.
- R-23 PASS: name is plain text; no invented logo, portrait or illustration. Navigation reaches existing workspace and guide routes.
- R-24 PASS: home, guide and official documentation links have real targets.
- R-25 PASS: measured ink/white 15.29:1, muted/white 7.58:1, action/white 7.53:1, disabled text/background 4.95:1; input border/slate 3.28:1.
- R-26 PASS: enabled walkthrough controls perform their stated actions; live writes are visibly disabled until verified deployment configuration exists.
- R-27 PASS: first-visit empty, request/loading, wallet rejection, storage failure and awaiting-receipt states exist and were exercised.
- R-28 PASS: no generic FAQ is present; the guide explains actual invoice, receipt and recovery behavior.
- R-32 PASS: native controls support keyboard operation, visible focus and browser confirmation cancellation; Enter opened the form and focused its input.
- R-33 PASS: interface behavior is implemented in tracked React/CSS source, without runtime source patching. QA-only stubs were isolated from production code.
- R-34 PASS: the intentionally light interface ships no incomplete theme toggle.
- R-35 PASS: application built and ran; recorded click-through covers enabled controls and simulated wallet error paths. Actual live settlement is outside this UI report.
- R-36 PASS: guide explicitly states prototype and unaudited boundaries; no invented security or performance claims.
- R-37 PASS: DESIGN.md declared an accounting-desk direction and dials before implementation; user selected DURING.
- R-38 PASS: sample invoices are visibly labeled Local sample and simulation; no fabricated chain transaction links.
- R-39 PASS: native labeled fields/buttons, pointer/hover/disabled states, English document language, title, landmarks and skip link; reduced-motion CSS disables transitions. No images need alt text.
- R-40 PASS: no media or third-party render-blocking scripts; status region reserves space; no unmeasured speed score is published.

## Purpose gate

- R-01 PASS: no gradients or decorative glow.
- R-04 PASS: no generic icon library; step numbers and check marks communicate receipt progression.
- R-06 PASS: DESIGN.md specifies system sans for business documents and tabular figures for money; no decorative monospace heading.
- R-07 PASS: no decorative grid background.
- R-08 PASS: actions use text labels rather than decorative arrows.
- R-09 PASS: status text identifies invoice state and does not repeat marketing labels in pills.
- R-10 PASS: no glassmorphism.
- R-12 PASS: only a selected invoice inset outline identifies the current record; no floating-card shadows.
- R-13 PASS: no glow effects.
- R-14 PASS: ledger rows and invoice detail express actual record hierarchy rather than repeated feature cards.
- R-19 PASS: 120ms hover transitions match MOTION 1 and honor reduced motion.
- R-22 PASS: no stock or generic illustrations.

## Liveliness

- Dials PASS: ENERGY 1 / RHYTHM 2 / MOTION 1 recorded in DESIGN.md.
- Consistency PASS: restrained paper/slate surfaces, unequal ledger/detail columns and minimal transition match the dials.
- Focal point PASS: title and New invoice anchor the empty desk; the selected invoice amount anchors a populated desk.
- Whitespace PASS: spacing separates invoice facts, controls and payment trail.
- Accent PASS: maritime blue identifies actions, links and selected-record emphasis.
- Identity PASS: document rules, tabular amounts and numbered payment trail repeat the accounting-desk motif.
- Design read PASS: explicit direction preceded source generation in DESIGN.md.

## Craftsmanship and quality

- C-1 PASS: palette, type, spacing and composition have concrete product reasons in DESIGN.md.
- C-2 PASS: enabled controls have functional handlers; unavailable live writes explain their configuration dependency.
- C-3 PASS: every section serves invoice creation, lookup, payment evidence or usage guidance.
- C-4 PASS: tested empty/populated/error states and responsive widths; blocked storage fix verified.
- C-5 PASS: displayed claims are bounded by implementation; simulation is disclosed.
- R-05 PASS: working ledger/detail workspace, without marketing template sections.
- R-11 PASS: small button/input radii, square ledger rows and circular step counters serve different roles.
- R-15 PASS: actions say New invoice, Simulate payment, Copy sample ID and Reset samples.
- R-16 PASS: no AI marketing buzzwords.
- R-20 PASS: invoice facts and cross-chain payment trail establish product identity beyond the name.
- R-21 PASS: light document workspace is deliberate; no required theme was deferred.
- R-29 PASS: paper/slate/ink plus one blue accent, with red reserved for errors.
- R-30 PASS: layout follows an invoice ledger, not a clone of a named SaaS product.
- R-31 PASS: each major visual decision has a one-line explanation in DESIGN.md.
