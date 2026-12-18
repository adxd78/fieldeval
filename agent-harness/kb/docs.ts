export interface KnowledgeDoc {
  id: string;
  source: string;
  page: number;
  section: string;
  title: string;
  content: string;
  keywords: string[];
}

export const ENTERPRISE_KB_DOCS: KnowledgeDoc[] = [
  {
    id: 'doc-msa-term',
    source: 'Acme_MSA_2025_Final.pdf',
    page: 14,
    section: 'Section 9.2 Termination for Convenience',
    title: 'Master Services Agreement Termination Notice',
    content:
      '9.2 Termination for Convenience. Either party may terminate this Agreement for convenience upon sixty (60) days prior written notice to the other party, provided that all accrued fees remain payable.',
    keywords: ['termination', 'convenience', '60 days', 'written notice', 'msa'],
  },
  {
    id: 'doc-msa-liability',
    source: 'Acme_MSA_2025_Final.pdf',
    page: 18,
    section: 'Section 11.1 General Limitation of Liability',
    title: 'General Liability Cap',
    content:
      '11.1 Limitation of Liability. Except as modified in any Data Processing Addendum or Security Addendum, aggregate liability shall not exceed total fees paid during the twelve (12) months preceding the claim.',
    keywords: ['liability', 'cap', '12 months', 'general'],
  },
  {
    id: 'doc-addendum-supercap',
    source: 'Acme_Addendum_B_Security.pdf',
    page: 3,
    section: 'Clause 4.1 Data Breach Super-Cap',
    title: 'Addendum B Data Breach Super-Cap Liability',
    content:
      '4.1 Super-Cap. Notwithstanding Section 11.1 of the MSA, aggregate liability for a Personal Data Breach or Security Incident shall not exceed the greater of three times (3x) the fees paid in the preceding twelve (12) months or two million US dollars ($2,000,000).',
    keywords: ['addendum b', 'super-cap', 'data breach', '3x', '$2,000,000', 'liability'],
  },
  {
    id: 'doc-dpa-breach',
    source: 'Acme_DPA_2025.pdf',
    page: 6,
    section: 'Clause 6.2 Security Incident Notification',
    title: 'Personal Data Breach Notification SLA',
    content:
      '6.2 Breach Notification. Processor shall notify Controller without undue delay, and in any event within twenty-four (24) hours after confirming a Personal Data Breach affecting Controller Data. This 24-hour contractual SLA supersedes the 72-hour GDPR baseline.',
    keywords: ['breach', 'notification', '24 hours', 'dpa', 'personal data'],
  },
  {
    id: 'doc-sla-credits',
    source: 'Acme_SLA_Schedule.pdf',
    page: 2,
    section: 'Table 1 — Service Credit Tiers',
    title: 'Monthly Uptime SLA and Service Credits',
    content:
      'Monthly Uptime Commitment: 99.9%. Service Credit Tiers: 99.50% to 99.89% availability = 5% monthly fee credit; 99.00% to 99.49% availability = 10% monthly fee credit; below 99.00% availability = 25% monthly fee credit.',
    keywords: ['sla', 'uptime', '99.9%', 'service credit', '10%', '25%'],
  },
  {
    id: 'doc-apac-law',
    source: 'Acme_APAC_Order_Form_2025.pdf',
    page: 5,
    section: 'Clause 12.1 Regional Governing Law',
    title: 'APAC Order Form Governing Law and SIAC Arbitration',
    content:
      '12.1 Regional Governing Law. Superseding Section 14.1 (Delaware default) of the MSA, the APAC Order Form is governed by the laws of Singapore, with binding arbitration administered by SIAC in Singapore.',
    keywords: ['apac', 'governing law', 'singapore', 'siac', 'arbitration'],
  },
  {
    id: 'doc-audit-enterprise',
    source: 'Acme_Security_Exhibit_C.pdf',
    page: 8,
    section: 'Section 7.2 Enterprise Audit Log Retention',
    title: 'Enterprise Compliance Audit Log Retention',
    content:
      '7.2 Enterprise Audit Logs. Enterprise Compliance tier workspaces retain immutable audit logs for 365 days in hot online storage and 7 years in WORM cold archive. Standard tier workspaces retain operational logs for 90 days only.',
    keywords: ['audit logs', 'retention', 'enterprise', '365 days', '7 years', 'cold archive'],
  },
  {
    id: 'doc-order-billing',
    source: 'Order_Form_Enterprise_2025.pdf',
    page: 2,
    section: 'Payment Terms & Renewal Cap',
    title: 'Enterprise Payment Terms and Renewal Price Uplift',
    content:
      'Enterprise Billing Code: NET-45-ENT. Payment is due within 45 calendar days of invoice date; past-due balances accrue 1.5% monthly interest. Annual renewal fee increases are capped at the lesser of US CPI or 5%.',
    keywords: ['billing', 'net-45-ent', '45 days', '1.5%', 'renewal', 'cpi', '5%'],
  },
];
