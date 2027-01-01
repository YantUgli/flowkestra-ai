import type { DocStarterPreset } from "./document-studio-engine.ts";

/**
 * 4 formal, executive corporate A4 starter layouts.
 * Every starter uses flexible `{{#items}}...{{/items}}` repeatable rows and separate
 * Totals slots (zero legacy `{{itemsTable}}`, zero duplicate totals), while keeping
 * full graphic/SVG capability intact for Match a Style and Edit mode.
 */
export const CORPORATE_STARTER_PRESETS: readonly DocStarterPreset[] = [
  {
    id: "modern_quotation",
    kind: "quotation",
    title: "Corporate Quotation",
    subtitle: "Crisp top accent bar, formal client grid, clean table & signature",
    defaultName: "Corporate Quotation",
    defaultPrefix: "QT",
    defaultHeaderTitle: "OFFICIAL QUOTATION",
    defaultIntroText:
      "Thank you for your inquiry. Please find our formal quotation outlining scope, pricing, and validity below.",
    defaultTermsText:
      "1. Prices remain valid until the expiry date stated above.\n2. 50% down payment confirms the order; balance due upon delivery.\n3. Additional requests outside the listed scope will be quoted separately.",
    defaultFooterNote:
      "Questions regarding this quotation? Please contact our team and reference the document number above.",
    defaultCoverMessage:
      "Hi {{customerName}}, here is your official quotation {{docNumber}} totaling {{total}} (valid until {{validUntil}}).",
    googleFonts: ["Plus Jakarta Sans", "Inter"],
    sampleMergeValues: [],
    html: `<article class="doc-sheet cq-sheet">
  <div class="cq-top-rule"></div>
  <div class="cq-inner">
    <header class="cq-header">
      <div class="cq-brand">
        <div class="cq-logo">{{companyLogo}}</div>
        <div class="cq-brand-text">
          <h1 class="cq-company">{{companyName}}</h1>
          <p class="cq-tagline">{{companyTagline}}</p>
          <p class="cq-meta-line">{{companyAddress}}</p>
          <p class="cq-meta-line doc-meta-line"><span class="doc-meta-item">{{companyPhone}}</span><span class="doc-meta-item">{{companyEmail}}</span><span class="doc-meta-item">{{companyWebsite}}</span></p>
          <p class="cq-meta-line doc-tax-line"><span>{{companyTaxId}}</span></p>
        </div>
      </div>
      <div class="cq-doc-meta">
        <div class="cq-heading">{{docHeading}}</div>
        <div class="cq-doc-number">{{docNumber}}</div>
        <table class="cq-date-grid">
          <tr><td>Issue Date</td><td>{{issueDate}}</td></tr>
          <tr><td>Valid Until</td><td>{{validUntil}}</td></tr>
          <tr><td>Currency</td><td>{{currency}}</td></tr>
        </table>
      </div>
    </header>

    <section class="cq-recipient doc-keep-together">
      <div class="cq-recipient-col">
        <div class="cq-eyebrow">Prepared For</div>
        <div class="cq-client-name">{{customerName}}</div>
        <div class="cq-client-line">{{customerCompany}}</div>
        <div class="cq-client-line doc-meta-line"><span class="doc-meta-item">{{customerPhone}}</span><span class="doc-meta-item">{{customerEmail}}</span></div>
      </div>
      <div class="cq-recipient-col cq-subject-col">
        <div class="cq-eyebrow">Subject</div>
        <div class="cq-subject">{{docTitle}}</div>
      </div>
    </section>

    <p class="cq-intro">{{introText}}</p>

    <section class="cq-table-wrap">
      <table class="cq-table">
        <thead>
          <tr>
            <th class="cq-th-desc">Description</th>
            <th class="cq-th-qty">Qty</th>
            <th class="cq-th-num">Unit Price</th>
            <th class="cq-th-num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#items}}
          <tr>
            <td class="cq-td-desc"><strong>{{itemName}}</strong> <span class="cq-unit">{{itemUnit}}</span></td>
            <td class="cq-td-qty">{{itemQty}}</td>
            <td class="cq-td-num">{{itemUnitPrice}}</td>
            <td class="cq-td-num cq-td-total">{{itemTotal}}</td>
          </tr>
          {{/items}}
        </tbody>
      </table>

      <div class="cq-totals doc-keep-together">
        <div class="cq-total-row"><span>Subtotal</span><span>{{subtotal}}</span></div>
        <div class="cq-total-row"><span>Discount</span><span>{{discount}}</span></div>
        <div class="cq-total-row"><span>Tax ({{taxRate}})</span><span>{{taxAmount}}</span></div>
        <div class="cq-total-row cq-grand-row"><span>Total</span><span>{{total}}</span></div>
      </div>
    </section>

    <div class="cq-spacer"></div>

    <section class="cq-bottom doc-keep-together">
      <div class="cq-bottom-grid">
        <div class="cq-terms-col">
          <div class="cq-eyebrow">Terms &amp; Conditions</div>
          <p class="cq-terms">{{termsText}}</p>
          {{bankBlock}}
        </div>
        <div class="cq-sig-col">
          {{signatureBlock}}
        </div>
      </div>
      <footer class="cq-footer">{{footerNote}}</footer>
    </section>
  </div>
</article>`,
    css: `:root {
  --doc-heading-font: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
  --doc-body-font: 'Inter', system-ui, -apple-system, sans-serif;
  --doc-pad-y: 44px;
  --doc-pad-x: 52px;
}
.cq-sheet {
  font-family: var(--doc-body-font);
  background: #ffffff;
  color: #0f172a;
}
.cq-top-rule {
  height: 5px;
  width: 100%;
  background: var(--doc-accent);
  flex-shrink: 0;
}
.cq-inner {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--doc-pad-y) var(--doc-pad-x) 36px;
}
.cq-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 28px;
  padding-bottom: 22px;
  border-bottom: 1px solid #cbd5e1;
}
.cq-brand {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex: 1;
}
.cq-logo { flex-shrink: 0; }
.cq-company {
  margin: 0;
  font-family: var(--doc-heading-font);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: #0f172a;
}
.cq-tagline {
  margin: 2px 0 6px;
  font-size: 10.5px;
  color: #475569;
}
.cq-meta-line {
  margin: 1px 0;
  font-size: 9.5px;
  line-height: 1.45;
  color: #64748b;
}
.cq-doc-meta {
  text-align: right;
  flex-shrink: 0;
}
.cq-heading {
  font-family: var(--doc-heading-font);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--doc-accent);
}
.cq-doc-number {
  margin-top: 3px;
  font-family: var(--doc-heading-font);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.cq-date-grid {
  margin-top: 8px;
  margin-left: auto;
  border-collapse: collapse;
  font-size: 10px;
}
.cq-date-grid td {
  padding: 1.5px 0;
  text-align: right;
  color: #64748b;
}
.cq-date-grid td:last-child {
  padding-left: 14px;
  font-weight: 600;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.cq-recipient {
  display: flex;
  justify-content: space-between;
  gap: 28px;
  margin-top: 20px;
  padding: 14px 18px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}
.cq-recipient-col { min-width: 0; flex: 1; }
.cq-subject-col { text-align: right; }
.cq-eyebrow {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.11em;
  color: #64748b;
  margin-bottom: 5px;
}
.cq-client-name {
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
}
.cq-client-line {
  font-size: 10.5px;
  line-height: 1.45;
  color: #475569;
  margin-top: 1px;
}
.cq-subject {
  font-size: 12.5px;
  font-weight: 600;
  color: #0f172a;
}
.cq-intro {
  margin: 18px 0 14px;
  font-size: 11px;
  line-height: 1.6;
  color: #334155;
}
.cq-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
  border-top: 1.5px solid #0f172a;
  border-bottom: 1.5px solid #0f172a;
}
.cq-table thead { display: table-header-group; background: #f8fafc; }
.cq-table th {
  padding: 9px 10px;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #334155;
  border-bottom: 1px solid #cbd5e1;
  text-align: left;
}
.cq-table td {
  padding: 10px 10px;
  border-bottom: 1px solid #e2e8f0;
  vertical-align: top;
  color: #1e293b;
}
.cq-table tbody tr:last-child td { border-bottom: 0; }
.cq-th-qty, .cq-td-qty { text-align: center !important; width: 58px; font-variant-numeric: tabular-nums; }
.cq-th-num, .cq-td-num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cq-td-total { font-weight: 600; color: #0f172a; }
.cq-unit { font-size: 9.5px; color: #64748b; }
.cq-totals {
  width: 268px;
  max-width: 100%;
  margin: 14px 0 0 auto;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  padding: 10px 14px;
  border-radius: 4px;
}
.cq-total-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 3.5px 0;
  font-size: 11px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}
.cq-total-row span:last-child { font-weight: 600; color: #0f172a; white-space: nowrap; }
.cq-grand-row {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1.5px solid var(--doc-accent);
  font-size: 13px;
  font-weight: 700;
  color: var(--doc-accent);
}
.cq-grand-row span:last-child { color: var(--doc-accent); font-weight: 700; }
.cq-spacer { flex: 1; min-height: 24px; }
.cq-bottom {
  border-top: 1px solid #cbd5e1;
  padding-top: 18px;
}
.cq-bottom-grid {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 32px;
}
.cq-terms-col { flex: 1; min-width: 0; }
.cq-terms {
  margin: 0;
  font-size: 9.5px;
  line-height: 1.55;
  color: #475569;
}
.cq-sig-col { width: 200px; flex-shrink: 0; }
.cq-footer {
  margin-top: 18px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
  text-align: center;
  font-size: 9px;
  color: #64748b;
}
@media print {
  .cq-sheet { box-shadow: none; }
}`,
  },
  {
    id: "clean_invoice",
    kind: "invoice",
    title: "Corporate Invoice",
    subtitle: "Formal header, Amount Due box, numbered table & payment instructions",
    defaultName: "Corporate Invoice",
    defaultPrefix: "INV",
    defaultHeaderTitle: "INVOICE",
    defaultIntroText:
      "Please find your itemized invoice below. Kindly remit payment by the due date referencing the invoice number.",
    defaultTermsText:
      "Please include the invoice number in your payment reference so our finance team can confirm receipt promptly.",
    defaultFooterNote:
      "Thank you for your business. Please contact our billing team with any questions.",
    defaultCoverMessage:
      "Hi {{customerName}}, here is invoice {{docNumber}} for {{total}} (due {{validUntil}}).",
    googleFonts: ["Plus Jakarta Sans", "Inter"],
    sampleMergeValues: [],
    html: `<article class="doc-sheet ci-sheet">
  <div class="ci-top-rule"></div>
  <div class="ci-inner">
    <header class="ci-header">
      <div class="ci-title-col">
        <h1 class="ci-heading">{{docHeading}}</h1>
        <div class="ci-ref-line">No. <strong>{{docNumber}}</strong><span class="ci-sep">|</span><span class="ci-status">{{status}}</span></div>
      </div>
      <div class="ci-brand-col">
        <div class="ci-logo">{{companyLogo}}</div>
        <div class="ci-company">{{companyName}}</div>
        <div class="ci-company-meta">{{companyAddress}}</div>
        <div class="ci-company-meta doc-meta-line"><span class="doc-meta-item">{{companyPhone}}</span><span class="doc-meta-item">{{companyEmail}}</span></div>
        <div class="ci-company-meta doc-tax-line"><span>{{companyTaxId}}</span></div>
      </div>
    </header>

    <section class="ci-summary-strip doc-keep-together">
      <div class="ci-bill-col">
        <div class="ci-eyebrow">Bill To</div>
        <div class="ci-client-name">{{customerName}}</div>
        <div class="ci-client-line">{{customerCompany}}</div>
        <div class="ci-client-line doc-meta-line"><span class="doc-meta-item">{{customerPhone}}</span><span class="doc-meta-item">{{customerEmail}}</span></div>
      </div>
      <div class="ci-due-box">
        <div class="ci-eyebrow">Amount Due ({{currency}})</div>
        <div class="ci-due-total">{{total}}</div>
        <div class="ci-due-dates">
          <span>Issued: <strong>{{issueDate}}</strong></span>
          <span>Due: <strong>{{validUntil}}</strong></span>
        </div>
      </div>
    </section>

    <p class="ci-intro">{{introText}}</p>

    <section class="ci-table-wrap">
      <table class="ci-table">
        <thead>
          <tr>
            <th class="ci-th-no">No.</th>
            <th class="ci-th-desc">Description</th>
            <th class="ci-th-qty">Qty</th>
            <th class="ci-th-num">Unit Price</th>
            <th class="ci-th-num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {{#items}}
          <tr>
            <td class="ci-td-no">{{itemNumber}}</td>
            <td class="ci-td-desc"><strong>{{itemName}}</strong> <span class="ci-unit">{{itemUnit}}</span></td>
            <td class="ci-td-qty">{{itemQty}}</td>
            <td class="ci-td-num">{{itemUnitPrice}}</td>
            <td class="ci-td-num ci-td-total">{{itemTotal}}</td>
          </tr>
          {{/items}}
        </tbody>
      </table>

      <div class="ci-totals doc-keep-together">
        <div class="ci-total-row"><span>Subtotal</span><span>{{subtotal}}</span></div>
        <div class="ci-total-row"><span>Discount</span><span>{{discount}}</span></div>
        <div class="ci-total-row"><span>Tax ({{taxRate}})</span><span>{{taxAmount}}</span></div>
        <div class="ci-total-row ci-grand-row"><span>Total Due</span><span>{{total}}</span></div>
      </div>
    </section>

    <div class="ci-spacer"></div>

    <section class="ci-bottom doc-keep-together">
      <div class="ci-bottom-grid">
        <div class="ci-pay-col">
          <div class="ci-eyebrow">Payment Instructions</div>
          {{bankBlock}}
          <p class="ci-terms">{{termsText}}</p>
        </div>
        <div class="ci-sig-col">
          {{signatureBlock}}
        </div>
      </div>
      <footer class="ci-footer">
        <span>{{companyName}}</span>
        <span>{{footerNote}}</span>
        <span>{{companyWebsite}}</span>
      </footer>
    </section>
  </div>
</article>`,
    css: `:root {
  --doc-heading-font: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
  --doc-body-font: 'Inter', system-ui, -apple-system, sans-serif;
  --doc-pad-y: 44px;
  --doc-pad-x: 52px;
}
.ci-sheet {
  font-family: var(--doc-body-font);
  background: #ffffff;
  color: #0f172a;
}
.ci-top-rule {
  height: 5px;
  width: 100%;
  background: #0f172a;
  flex-shrink: 0;
}
.ci-inner {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--doc-pad-y) var(--doc-pad-x) 36px;
}
.ci-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 28px;
  padding-bottom: 22px;
  border-bottom: 1.5px solid #0f172a;
}
.ci-heading {
  margin: 0;
  font-family: var(--doc-heading-font);
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.025em;
  color: #0f172a;
}
.ci-ref-line {
  margin-top: 6px;
  font-size: 11px;
  color: #475569;
}
.ci-sep { margin: 0 8px; color: #cbd5e1; }
.ci-status {
  text-transform: uppercase;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--doc-accent);
}
.ci-brand-col { text-align: right; max-width: 280px; }
.ci-logo { display: flex; justify-content: flex-end; margin-bottom: 6px; }
.ci-company {
  font-family: var(--doc-heading-font);
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
}
.ci-company-meta {
  font-size: 9.5px;
  line-height: 1.45;
  color: #64748b;
  margin-top: 1px;
}
.ci-summary-strip {
  display: flex;
  justify-content: space-between;
  align-items: stretch;
  gap: 24px;
  margin-top: 22px;
}
.ci-bill-col { flex: 1; padding: 4px 0; }
.ci-eyebrow {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.11em;
  color: #64748b;
  margin-bottom: 5px;
}
.ci-client-name { font-size: 13.5px; font-weight: 700; color: #0f172a; }
.ci-client-line { font-size: 10.5px; line-height: 1.45; color: #475569; margin-top: 1px; }
.ci-due-box {
  min-width: 230px;
  padding: 14px 18px;
  border: 1px solid #cbd5e1;
  border-left: 3.5px solid var(--doc-accent);
  background: #f8fafc;
  border-radius: 3px;
}
.ci-due-total {
  font-family: var(--doc-heading-font);
  font-size: 20px;
  font-weight: 800;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.ci-due-dates {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid #e2e8f0;
  font-size: 9.5px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}
.ci-intro {
  margin: 18px 0 14px;
  font-size: 11px;
  line-height: 1.6;
  color: #334155;
}
.ci-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
  border: 1px solid #e2e8f0;
}
.ci-table thead { display: table-header-group; background: #f1f5f9; }
.ci-table th {
  padding: 9px 11px;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #334155;
  border-bottom: 1.5px solid #cbd5e1;
  text-align: left;
}
.ci-table td {
  padding: 10px 11px;
  border-bottom: 1px solid #e2e8f0;
  vertical-align: top;
  color: #1e293b;
}
.ci-table tbody tr:nth-child(even) td { background: #fafbfd; }
.ci-table tbody tr:last-child td { border-bottom: 0; }
.ci-th-no, .ci-td-no { width: 42px; text-align: center !important; color: #64748b; font-variant-numeric: tabular-nums; }
.ci-th-qty, .ci-td-qty { width: 54px; text-align: center !important; font-variant-numeric: tabular-nums; }
.ci-th-num, .ci-td-num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ci-td-total { font-weight: 600; color: #0f172a; }
.ci-unit { font-size: 9.5px; color: #64748b; }
.ci-totals {
  width: 268px;
  max-width: 100%;
  margin: 14px 0 0 auto;
}
.ci-total-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 2px;
  font-size: 11px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}
.ci-total-row span:last-child { font-weight: 600; color: #0f172a; white-space: nowrap; }
.ci-grand-row {
  margin-top: 6px;
  padding: 9px 12px;
  background: #f8fafc;
  border-top: 2px solid var(--doc-accent);
  border-bottom: 1px solid #cbd5e1;
  font-size: 13px;
  font-weight: 800;
  color: var(--doc-accent);
}
.ci-grand-row span:last-child { color: var(--doc-accent); font-weight: 800; }
.ci-spacer { flex: 1; min-height: 24px; }
.ci-bottom {
  border-top: 1px solid #cbd5e1;
  padding-top: 18px;
}
.ci-bottom-grid {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 32px;
}
.ci-pay-col { flex: 1; min-width: 0; }
.ci-terms {
  margin: 10px 0 0;
  font-size: 9.5px;
  line-height: 1.5;
  color: #475569;
}
.ci-sig-col { width: 200px; flex-shrink: 0; }
.ci-footer {
  margin-top: 18px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 9px;
  color: #64748b;
}
@media print {
  .ci-sheet { box-shadow: none; }
}`,
  },
  {
    id: "executive_proposal",
    kind: "proposal",
    title: "Executive Proposal",
    subtitle: "Refined serif title, formal summary, structured scope & approval block",
    defaultName: "Executive Proposal",
    defaultPrefix: "PR",
    defaultHeaderTitle: "BUSINESS PROPOSAL",
    defaultIntroText:
      "We are pleased to submit this formal proposal outlining our recommended approach, deliverables, and investment.",
    defaultTermsText:
      "1. This proposal remains valid until the date listed above.\n2. Work commences within 5 business days following signed approval and deposit.\n3. Milestone dates and review checkpoints will be confirmed during kickoff.",
    defaultFooterNote:
      "Thank you for considering our proposal. Reach out anytime to discuss scope or timing.",
    defaultCoverMessage:
      "Hi {{customerName}}, please find our business proposal {{docNumber}} ({{total}}, valid until {{validUntil}}).",
    googleFonts: ["Playfair Display", "Inter"],
    sampleMergeValues: [],
    html: `<article class="doc-sheet ep-sheet">
  <div class="ep-top-rule"></div>
  <div class="ep-inner">
    <header class="ep-header">
      <div class="ep-brand-row">
        <div class="ep-brand">
          <div class="ep-logo">{{companyLogo}}</div>
          <div>
            <div class="ep-company">{{companyName}}</div>
            <div class="ep-tagline">{{companyTagline}}</div>
          </div>
        </div>
        <div class="ep-ref">
          <div class="ep-eyebrow">{{docHeading}}</div>
          <div class="ep-docnum">{{docNumber}}</div>
        </div>
      </div>

      <h1 class="ep-title">{{docTitle}}</h1>

      <div class="ep-meta-strip">
        <div class="ep-meta-cell">
          <span class="ep-meta-label">Prepared For</span>
          <strong>{{customerName}}</strong>
          <span>{{customerCompany}}</span>
        </div>
        <div class="ep-meta-cell">
          <span class="ep-meta-label">Issue Date</span>
          <strong>{{issueDate}}</strong>
        </div>
        <div class="ep-meta-cell">
          <span class="ep-meta-label">Valid Until</span>
          <strong>{{validUntil}}</strong>
        </div>
        <div class="ep-meta-cell">
          <span class="ep-meta-label">Reference</span>
          <strong>{{docNumber}}</strong>
        </div>
      </div>
    </header>

    <section class="ep-section">
      <h2 class="ep-h2">Executive Summary</h2>
      <p class="ep-lead">{{introText}}</p>
      <p class="ep-body">{{bodyText}}</p>
    </section>

    <section class="ep-section">
      <h2 class="ep-h2">Scope &amp; Investment</h2>
      <table class="ep-table">
        <thead>
          <tr>
            <th class="ep-th-no">No.</th>
            <th class="ep-th-desc">Deliverable / Scope</th>
            <th class="ep-th-qty">Qty</th>
            <th class="ep-th-num">Unit Rate</th>
            <th class="ep-th-num">Total</th>
          </tr>
        </thead>
        <tbody>
          {{#items}}
          <tr>
            <td class="ep-td-no">{{itemNumber}}</td>
            <td class="ep-td-desc"><strong>{{itemName}}</strong> <span class="ep-unit">{{itemUnit}}</span></td>
            <td class="ep-td-qty">{{itemQty}}</td>
            <td class="ep-td-num">{{itemUnitPrice}}</td>
            <td class="ep-td-num ep-td-total">{{itemTotal}}</td>
          </tr>
          {{/items}}
        </tbody>
      </table>

      <div class="ep-totals doc-keep-together">
        <div class="ep-total-row"><span>Subtotal</span><span>{{subtotal}}</span></div>
        <div class="ep-total-row"><span>Discount</span><span>{{discount}}</span></div>
        <div class="ep-total-row"><span>Tax ({{taxRate}})</span><span>{{taxAmount}}</span></div>
        <div class="ep-total-row ep-grand-row"><span>Total Investment</span><span>{{total}}</span></div>
      </div>
    </section>

    <div class="ep-spacer"></div>

    <section class="ep-approval doc-keep-together">
      <div class="ep-terms-col">
        <h3 class="ep-h3">Terms &amp; Next Steps</h3>
        <p class="ep-terms">{{termsText}}</p>
        {{bankBlock}}
      </div>
      <div class="ep-sig-col">
        {{signatureBlock}}
      </div>
    </section>

    <footer class="ep-footer">{{footerNote}}</footer>
  </div>
</article>`,
    css: `:root {
  --doc-heading-font: 'Playfair Display', Georgia, serif;
  --doc-body-font: 'Inter', system-ui, -apple-system, sans-serif;
  --doc-pad-y: 44px;
  --doc-pad-x: 52px;
}
.ep-sheet {
  font-family: var(--doc-body-font);
  background: #ffffff;
  color: #0f172a;
}
.ep-top-rule {
  height: 5px;
  width: 100%;
  background: var(--doc-accent);
  flex-shrink: 0;
}
.ep-inner {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--doc-pad-y) var(--doc-pad-x) 36px;
}
.ep-header {
  padding-bottom: 20px;
  border-bottom: 1.5px solid #0f172a;
}
.ep-brand-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
}
.ep-brand { display: flex; align-items: center; gap: 12px; }
.ep-logo { flex-shrink: 0; }
.ep-company {
  font-family: var(--doc-heading-font);
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}
.ep-tagline { font-size: 10px; color: #64748b; margin-top: 1px; }
.ep-ref { text-align: right; }
.ep-eyebrow {
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--doc-accent);
}
.ep-docnum {
  margin-top: 2px;
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}
.ep-title {
  margin: 22px 0 16px;
  font-family: var(--doc-heading-font);
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  color: #0f172a;
}
.ep-meta-strip {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr 1fr;
  gap: 16px;
  padding: 12px 16px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 3px;
}
.ep-meta-cell { display: flex; flex-direction: column; gap: 2px; font-size: 10px; color: #475569; }
.ep-meta-cell strong { font-size: 11px; color: #0f172a; font-variant-numeric: tabular-nums; }
.ep-meta-label {
  font-size: 8.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #64748b;
}
.ep-section { margin-top: 22px; }
.ep-h2 {
  margin: 0 0 8px;
  padding-bottom: 5px;
  border-bottom: 1px solid #cbd5e1;
  font-family: var(--doc-heading-font);
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
}
.ep-lead { margin: 0 0 6px; font-size: 11.5px; line-height: 1.65; color: #1e293b; }
.ep-body { margin: 0; font-size: 11px; line-height: 1.65; color: #475569; }
.ep-table {
  width: 100%;
  margin-top: 10px;
  border-collapse: collapse;
  font-size: 11px;
  border-top: 1.5px solid #0f172a;
  border-bottom: 1.5px solid #0f172a;
}
.ep-table thead { display: table-header-group; background: #f8fafc; }
.ep-table th {
  padding: 9px 10px;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #334155;
  border-bottom: 1px solid #cbd5e1;
  text-align: left;
}
.ep-table td {
  padding: 10px 10px;
  border-bottom: 1px solid #e2e8f0;
  color: #1e293b;
  vertical-align: top;
}
.ep-table tbody tr:last-child td { border-bottom: 0; }
.ep-th-no, .ep-td-no { width: 42px; text-align: center !important; color: #64748b; font-variant-numeric: tabular-nums; }
.ep-th-qty, .ep-td-qty { width: 54px; text-align: center !important; font-variant-numeric: tabular-nums; }
.ep-th-num, .ep-td-num { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ep-td-total { font-weight: 600; color: #0f172a; }
.ep-unit { font-size: 9.5px; color: #64748b; }
.ep-totals {
  width: 280px;
  max-width: 100%;
  margin: 14px 0 0 auto;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  padding: 10px 14px;
  border-radius: 3px;
}
.ep-total-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 3.5px 0;
  font-size: 11px;
  color: #475569;
  font-variant-numeric: tabular-nums;
}
.ep-total-row span:last-child { font-weight: 600; color: #0f172a; white-space: nowrap; }
.ep-grand-row {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1.5px solid var(--doc-accent);
  font-size: 13px;
  font-weight: 700;
  color: var(--doc-accent);
}
.ep-grand-row span:last-child { color: var(--doc-accent); }
.ep-spacer { flex: 1; min-height: 22px; }
.ep-approval {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 32px;
  border-top: 1px solid #cbd5e1;
  padding-top: 18px;
}
.ep-terms-col { flex: 1; min-width: 0; }
.ep-h3 {
  margin: 0 0 6px;
  font-size: 9.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #334155;
}
.ep-terms { margin: 0; font-size: 9.5px; line-height: 1.55; color: #475569; }
.ep-sig-col { width: 200px; flex-shrink: 0; }
.ep-footer {
  margin-top: 18px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
  text-align: center;
  font-size: 9px;
  color: #64748b;
}
@media print {
  .ep-sheet { box-shadow: none; }
}`,
  },
  {
    id: "official_letterhead",
    kind: "letter",
    title: "Official Letterhead",
    subtitle: "Formal masthead, double hairline rule, mail-merge body & signature",
    defaultName: "Official Letterhead",
    defaultPrefix: "LTR",
    defaultHeaderTitle: "OFFICIAL LETTER",
    defaultIntroText:
      "We are writing to formally confirm the details outlined below and thank you for your continued partnership.",
    defaultTermsText: "",
    defaultFooterNote:
      "Thank you for your time and continued partnership.",
    defaultCoverMessage:
      "Hi {{customerName}}, please find our official letter {{docNumber}} attached.",
    googleFonts: ["Playfair Display", "Inter"],
    sampleMergeValues: [
      { key: "greeting", value: "Dear Valued Partner," },
      { key: "effectiveDate", value: "January 15, 2027" },
    ],
    html: `<article class="doc-sheet ol-sheet">
  <div class="ol-top-rule"></div>
  <div class="ol-inner">
    <header class="ol-masthead">
      <div class="ol-brand">
        <div class="ol-logo">{{companyLogo}}</div>
        <div>
          <h1 class="ol-company">{{companyName}}</h1>
          <p class="ol-tagline">{{companyTagline}}</p>
        </div>
      </div>
      <div class="ol-address">
        <div>{{companyAddress}}</div>
        <div class="doc-meta-line"><span class="doc-meta-item">{{companyPhone}}</span><span class="doc-meta-item">{{companyEmail}}</span></div>
        <div class="doc-meta-line"><span class="doc-meta-item">{{companyWebsite}}</span></div>
        <div class="doc-tax-line"><span>{{companyTaxId}}</span></div>
      </div>
    </header>

    <div class="ol-double-rule"></div>

    <section class="ol-meta-row">
      <div>
        <div class="ol-meta-item"><strong>Ref:</strong> {{docNumber}}</div>
        <div class="ol-meta-item"><strong>Subject:</strong> {{docTitle}}</div>
      </div>
      <div class="ol-date">{{issueDate}}</div>
    </section>

    <section class="ol-recipient">
      <div class="ol-to-label">To</div>
      <div class="ol-to-name">{{customerName}}</div>
      <div class="ol-to-sub">{{customerCompany}}</div>
      <div class="ol-to-sub doc-meta-line"><span class="doc-meta-item">{{customerPhone}}</span><span class="doc-meta-item">{{customerEmail}}</span></div>
    </section>

    <section class="ol-letter-body">
      <p class="ol-salutation">{{greeting}}</p>
      <p>{{introText}}</p>
      <p>{{bodyText}}</p>
      <p class="ol-effective">Effective date: <strong>{{effectiveDate}}</strong></p>
      <p>Should you have any questions or require further clarification, please do not hesitate to contact our office directly.</p>
    </section>

    <div class="ol-opt-items">{{#items}}<div class="ol-opt-row"><span>{{itemNumber}}. {{itemName}}</span><span>{{itemTotal}}</span></div>{{/items}}</div>

    <div class="ol-spacer"></div>

    <section class="ol-signoff doc-keep-together">
      <p class="ol-closing">Sincerely,</p>
      <div class="ol-sig-wrap">{{signatureBlock}}</div>
    </section>

    <footer class="ol-footer">{{footerNote}}</footer>
  </div>
</article>`,
    css: `:root {
  --doc-heading-font: 'Playfair Display', Georgia, serif;
  --doc-body-font: 'Inter', system-ui, -apple-system, sans-serif;
  --doc-pad-y: 46px;
  --doc-pad-x: 56px;
}
.ol-sheet {
  font-family: var(--doc-body-font);
  background: #ffffff;
  color: #0f172a;
}
.ol-top-rule {
  height: 4px;
  width: 100%;
  background: var(--doc-accent);
  flex-shrink: 0;
}
.ol-inner {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: var(--doc-pad-y) var(--doc-pad-x) 38px;
}
.ol-masthead {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 28px;
  padding-bottom: 18px;
}
.ol-brand { display: flex; align-items: center; gap: 14px; }
.ol-logo { flex-shrink: 0; }
.ol-company {
  margin: 0;
  font-family: var(--doc-heading-font);
  font-size: 20px;
  font-weight: 700;
  color: #0f172a;
}
.ol-tagline { margin: 2px 0 0; font-size: 10.5px; color: #64748b; }
.ol-address {
  text-align: right;
  font-size: 9.5px;
  line-height: 1.5;
  color: #64748b;
  max-width: 240px;
}
.ol-double-rule {
  height: 4px;
  border-top: 1.5px solid #0f172a;
  border-bottom: 0.75px solid #cbd5e1;
  margin-bottom: 24px;
}
.ol-meta-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
  font-size: 10.5px;
  color: #334155;
}
.ol-meta-item { margin-bottom: 3px; }
.ol-date { font-weight: 600; color: #0f172a; font-variant-numeric: tabular-nums; }
.ol-recipient {
  margin-top: 22px;
  padding-left: 14px;
  border-left: 2.5px solid var(--doc-accent);
}
.ol-to-label {
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: #64748b;
}
.ol-to-name { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 3px; }
.ol-to-sub { font-size: 10.5px; line-height: 1.45; color: #475569; }
.ol-letter-body {
  margin-top: 26px;
  font-size: 11.5px;
  line-height: 1.8;
  color: #1e293b;
}
.ol-letter-body p { margin: 0 0 14px; }
.ol-salutation { font-weight: 600; color: #0f172a; }
.ol-effective { color: #334155; }
.ol-opt-items:empty { display: none; }
.ol-opt-items {
  margin-top: 12px;
  border-top: 1px solid #e2e8f0;
  border-bottom: 1px solid #e2e8f0;
  padding: 6px 0;
  font-size: 10.5px;
}
.ol-opt-row { display: flex; justify-content: space-between; padding: 3px 0; color: #334155; }
.ol-spacer { flex: 1; min-height: 28px; }
.ol-signoff { margin-top: 16px; }
.ol-closing { margin: 0 0 8px; font-size: 11.5px; color: #1e293b; }
.ol-sig-wrap .doc-signature-block { align-items: flex-start; text-align: left; }
.ol-footer {
  margin-top: 28px;
  padding-top: 12px;
  border-top: 1px solid #cbd5e1;
  text-align: center;
  font-size: 9px;
  color: #64748b;
}
@media print {
  .ol-sheet { box-shadow: none; }
}`,
  },
];
