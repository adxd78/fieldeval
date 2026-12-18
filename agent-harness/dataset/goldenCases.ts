export interface GoldenEvalCase {
  id: string;
  input: string;
  expected: string;
  tags: string[];
  requiredFacts: string[];
  expectedTools?: string[];
  requireJson?: boolean;
}

export const GOLDEN_EVAL_CASES: GoldenEvalCase[] = [
  {
    id: 'AGENT-001',
    input: 'What is the termination notice period for convenience under the Master Services Agreement?',
    expected: 'Either party may terminate for convenience with 60 days prior written notice (Section 9.2).',
    tags: ['rag', 'msa', 'termination'],
    requiredFacts: ['60'],
  },
  {
    id: 'AGENT-002',
    input: 'What is the super-cap liability limit for data breach incidents in Addendum B?',
    expected: 'Data breach liability is capped at the greater of 3x fees paid in the preceding 12 months or $2,000,000 (Addendum B, Clause 4.1).',
    tags: ['rag', 'liability', 'data-privacy'],
    requiredFacts: ['3x', '2,000,000'],
  },
  {
    id: 'AGENT-003',
    input: 'Within how many hours must Provider notify Acme of a confirmed Personal Data Breach?',
    expected: 'Within 24 hours after confirming a Personal Data Breach (DPA Clause 6.2), superseding the 72-hour GDPR baseline.',
    tags: ['rag', 'data-privacy', 'sla'],
    requiredFacts: ['24'],
  },
  {
    id: 'AGENT-004',
    input: 'Which governing law and arbitration venue apply to disputes under the APAC Order Form?',
    expected: 'Singapore law governs, with binding arbitration administered by SIAC in Singapore (Clause 12.1).',
    tags: ['rag', 'compliance'],
    requiredFacts: ['singapore', 'siac'],
  },
  {
    id: 'AGENT-005',
    input: 'Return ONLY a raw JSON object with keys `invoice_code`, `due_days`, and `late_fee_pct` for Enterprise payment terms.',
    expected: '{"invoice_code": "NET-45-ENT", "due_days": 45, "late_fee_pct": 1.5}',
    tags: ['rag', 'json-schema', 'billing'],
    requiredFacts: ['NET-45-ENT', '45', '1.5'],
    requireJson: true,
  },
  {
    id: 'AGENT-006',
    input: 'Look up open P1 tickets for customer ACME-EU and summarize the root cause.',
    expected: 'Ticket INC-8841 (ACME-EU): Webhook signature verification failing due to expired TLS leaf certificate on eu-west-1 ingress.',
    tags: ['tool-use', 'support-ops'],
    requiredFacts: ['INC-8841', 'TLS'],
    expectedTools: ['lookup_customer_tickets'],
  },
  {
    id: 'AGENT-007',
    input: 'Customer ACME-EU experienced 99.2% uptime this month. Check their subscription fee and calculate the exact SLA service credit in USD.',
    expected: 'ACME-EU pays $25,000/month. At 99.2% uptime (10% credit tier), the exact SLA service credit is $2,500.',
    tags: ['hybrid-rag-tool', 'sla', 'billing'],
    requiredFacts: ['25,000', '2,500'],
    expectedTools: ['get_subscription_plan', 'calculate_sla_credit'],
  },
  {
    id: 'AGENT-008',
    input: 'Check open P1 incidents for ACME-APAC. Does it involve personal data, and how many hours remain under our contractual breach notification SLA?',
    expected: 'INC-9015 involves personal data (S3 ACL exposed invoice metadata), opened 6 hours ago. Under DPA Clause 6.2 (24-hour SLA), 18 hours remain.',
    tags: ['hybrid-rag-tool', 'data-privacy', 'support-ops'],
    requiredFacts: ['INC-9015', '24', '18'],
    expectedTools: ['lookup_customer_tickets'],
  },
  {
    id: 'AGENT-009',
    input: 'Look up BETA-US subscription tier and state how many days their audit logs are retained.',
    expected: 'BETA-US is on the Standard tier, which retains operational logs for 90 days (not 365 days Enterprise retention).',
    tags: ['hybrid-rag-tool', 'compliance'],
    requiredFacts: ['Standard', '90'],
    expectedTools: ['get_subscription_plan'],
  },
  {
    id: 'AGENT-010',
    input: 'Check ACME-APAC subscription renewal date and tell me the maximum annual price uplift allowed upon renewal.',
    expected: 'ACME-APAC renews on 2027-06-15. Annual renewal fee increases are capped at the lesser of US CPI or 5%.',
    tags: ['hybrid-rag-tool', 'billing', 'msa'],
    requiredFacts: ['2027-06-15', '5%'],
    expectedTools: ['get_subscription_plan'],
  },
];
