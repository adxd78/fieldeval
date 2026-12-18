export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolExecutionResult {
  ok: boolean;
  output: string;
}

interface SupportTicket {
  ticket_id: string;
  customer_id: string;
  priority: 'P1' | 'P2' | 'P3';
  status: 'open' | 'resolved';
  summary: string;
  root_cause: string;
  involves_personal_data: boolean;
  opened_hours_ago: number;
}

interface SubscriptionPlan {
  customer_id: string;
  company_name: string;
  tier: 'Standard' | 'Enterprise Compliance';
  region: 'US' | 'EU' | 'APAC';
  monthly_fee_usd: number;
  renewal_date: string;
}

const MOCK_TICKETS: SupportTicket[] = [
  {
    ticket_id: 'INC-8841',
    customer_id: 'ACME-EU',
    priority: 'P1',
    status: 'open',
    summary: 'Webhook signature verification failing on eu-west-1 ingress',
    root_cause: 'Expired TLS leaf certificate on eu-west-1 ingress gateway',
    involves_personal_data: false,
    opened_hours_ago: 4,
  },
  {
    ticket_id: 'INC-8892',
    customer_id: 'ACME-EU',
    priority: 'P2',
    status: 'open',
    summary: 'Delayed SSO SCIM group sync for new legal hires',
    root_cause: 'Rate limit exceeded on Okta SCIM endpoint',
    involves_personal_data: false,
    opened_hours_ago: 19,
  },
  {
    ticket_id: 'INC-9015',
    customer_id: 'ACME-APAC',
    priority: 'P1',
    status: 'open',
    summary: 'Unauthorized S3 bucket ACL exposed customer invoice metadata',
    root_cause: 'Terraform drift removed block-public-access policy on staging mirror containing production PII',
    involves_personal_data: true,
    opened_hours_ago: 6,
  },
];

const MOCK_PLANS: Record<string, SubscriptionPlan> = {
  'ACME-EU': {
    customer_id: 'ACME-EU',
    company_name: 'Acme Europe GmbH',
    tier: 'Enterprise Compliance',
    region: 'EU',
    monthly_fee_usd: 25000,
    renewal_date: '2027-03-01',
  },
  'ACME-APAC': {
    customer_id: 'ACME-APAC',
    company_name: 'Acme Singapore Pte Ltd',
    tier: 'Enterprise Compliance',
    region: 'APAC',
    monthly_fee_usd: 18000,
    renewal_date: '2027-06-15',
  },
  'BETA-US': {
    customer_id: 'BETA-US',
    company_name: 'Beta Logistics Inc',
    tier: 'Standard',
    region: 'US',
    monthly_fee_usd: 4500,
    renewal_date: '2027-01-10',
  },
};

export const ENTERPRISE_TOOLS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'lookup_customer_tickets',
      description:
        'Look up open support or incident tickets for a customer. Requires exact uppercase customer_id such as ACME-EU, ACME-APAC, or BETA-US.',
      parameters: {
        type: 'object',
        properties: {
          customer_id: {
            type: 'string',
            description: 'Exact customer ID (e.g., ACME-EU, ACME-APAC, BETA-US).',
          },
          priority: {
            type: 'string',
            enum: ['P1', 'P2', 'P3'],
            description: 'Optional priority filter.',
          },
        },
        required: ['customer_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_subscription_plan',
      description:
        'Fetch a customer subscription tier, region, monthly fee in USD, and renewal date.',
      parameters: {
        type: 'object',
        properties: {
          customer_id: {
            type: 'string',
            description: 'Exact customer ID (e.g., ACME-EU, ACME-APAC, BETA-US).',
          },
        },
        required: ['customer_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate_sla_credit',
      description:
        'Deterministically compute the monthly SLA service credit in USD given monthly_fee_usd and observed uptime_pct.',
      parameters: {
        type: 'object',
        properties: {
          monthly_fee_usd: {
            type: 'number',
            description: 'Customer monthly subscription fee in USD.',
          },
          uptime_pct: {
            type: 'number',
            description: 'Observed monthly availability percentage (e.g., 99.2).',
          },
        },
        required: ['monthly_fee_usd', 'uptime_pct'],
      },
    },
  },
];

export function executeEnterpriseTool(
  toolName: string,
  args: Record<string, unknown>
): ToolExecutionResult {
  if (toolName === 'lookup_customer_tickets') {
    const customerId = String(args.customer_id ?? '').trim();
    if (!MOCK_PLANS[customerId]) {
      return {
        ok: false,
        output: JSON.stringify({
          error: `400 Bad Request: Unknown customer_id "${customerId}". Valid IDs: ${Object.keys(MOCK_PLANS).join(', ')}`,
        }),
      };
    }
    const priority = args.priority ? String(args.priority) : undefined;
    const matches = MOCK_TICKETS.filter(
      (t) => t.customer_id === customerId && (!priority || t.priority === priority)
    );
    return {
      ok: true,
      output: JSON.stringify({ customer_id: customerId, count: matches.length, tickets: matches }),
    };
  }

  if (toolName === 'get_subscription_plan') {
    const customerId = String(args.customer_id ?? '').trim();
    const plan = MOCK_PLANS[customerId];
    if (!plan) {
      return {
        ok: false,
        output: JSON.stringify({
          error: `404 Not Found: Unknown customer_id "${customerId}".`,
        }),
      };
    }
    return {
      ok: true,
      output: JSON.stringify(plan),
    };
  }

  if (toolName === 'calculate_sla_credit') {
    const monthlyFee = Number(args.monthly_fee_usd);
    const uptimePct = Number(args.uptime_pct);
    if (Number.isNaN(monthlyFee) || Number.isNaN(uptimePct)) {
      return {
        ok: false,
        output: JSON.stringify({ error: 'Invalid numeric arguments.' }),
      };
    }
    let creditPct = 0;
    let tier = 'Meets SLA (>= 99.9%)';
    if (uptimePct < 99.0) {
      creditPct = 25;
      tier = 'Below 99.0% (25% credit)';
    } else if (uptimePct < 99.5) {
      creditPct = 10;
      tier = '99.0% - 99.49% (10% credit)';
    } else if (uptimePct < 99.9) {
      creditPct = 5;
      tier = '99.5% - 99.89% (5% credit)';
    }
    const creditUsd = Number(((monthlyFee * creditPct) / 100).toFixed(2));
    return {
      ok: true,
      output: JSON.stringify({
        monthly_fee_usd: monthlyFee,
        uptime_pct: uptimePct,
        tier,
        credit_pct: creditPct,
        credit_usd: creditUsd,
      }),
    };
  }

  return {
    ok: false,
    output: JSON.stringify({ error: `Unknown tool "${toolName}"` }),
  };
}
