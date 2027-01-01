import type { ToolDefinition } from "./gateway";
import { getProviderForSlug, PROVIDER_LABELS } from "./integrations";

export type ExtraConn = {
  provider: string;
  baseUrl?: string;
  accessToken: string;
  secondarySecret?: string;
};

type FetchResult = { ok: boolean; status: number; data: unknown };
type SafeFetchFn = (url: string, init?: RequestInit) => Promise<FetchResult>;

export const EXTRA_TOOL_DEFS: Record<string, ToolDefinition> = {
  "google-analytics": {
    type: "function",
    function: {
      name: "google_analytics_action",
      description: "List Google Analytics 4 properties or run a GA4 report.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_properties", "run_report"] },
          propertyId: { type: "string", description: "GA4 numeric property ID" },
          startDate: { type: "string", description: "YYYY-MM-DD or e.g. 30daysAgo" },
          endDate: { type: "string", description: "YYYY-MM-DD or today" },
          metrics: { type: "string", description: "Comma-separated metrics, e.g. activeUsers,sessions" },
          dimensions: { type: "string", description: "Comma-separated dimensions, e.g. sessionSource,pagePath" },
        },
        required: ["action"],
      },
    },
  },
  canva: {
    type: "function",
    function: {
      name: "canva_action",
      description: "List, inspect, create, or export Canva designs.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_designs", "get_design", "create_design", "export_design"] },
          query: { type: "string" },
          designId: { type: "string" },
          title: { type: "string" },
          designType: { type: "string", description: "e.g. doc, presentation, whiteboard" },
          format: { type: "string", description: "Export format: pdf, png, jpg, mp4" },
        },
        required: ["action"],
      },
    },
  },
  figma: {
    type: "function",
    function: {
      name: "figma_action",
      description: "Read Figma file structure/frames or list and post file comments.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["get_file", "list_comments", "post_comment"] },
          fileKey: { type: "string", description: "Figma file key from URL" },
          message: { type: "string" },
        },
        required: ["action", "fileKey"],
      },
    },
  },
  slack: {
    type: "function",
    function: {
      name: "slack_action",
      description: "List Slack channels, read channel history, or post messages.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_channels", "read_history", "post_message"] },
          channelId: { type: "string" },
          text: { type: "string" },
          threadTs: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  discord: {
    type: "function",
    function: {
      name: "discord_action",
      description: "Read Discord channel messages or send a message to a Discord channel.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["read_messages", "send_message"] },
          channelId: { type: "string" },
          content: { type: "string" },
        },
        required: ["action", "channelId"],
      },
    },
  },
  linkedin: {
    type: "function",
    function: {
      name: "linkedin_action",
      description: "Read authenticated LinkedIn profile or publish a LinkedIn post.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["get_profile", "publish_post"] },
          authorUrn: { type: "string", description: "e.g. urn:li:person:..." },
          text: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  outlook: {
    type: "function",
    function: {
      name: "outlook_action",
      description: "Search/read Outlook emails or send an email via Microsoft Graph.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search_messages", "read_message", "send_email"] },
          query: { type: "string" },
          messageId: { type: "string" },
          to: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  "microsoft-teams": {
    type: "function",
    function: {
      name: "microsoft_teams_action",
      description: "List Microsoft Teams, channels, read channel messages, or post a message.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_teams", "list_channels", "read_messages", "post_message"] },
          teamId: { type: "string" },
          channelId: { type: "string" },
          message: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  cloudflare: {
    type: "function",
    function: {
      name: "cloudflare_action",
      description: "List Cloudflare zones, DNS records, or Workers scripts.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_zones", "list_dns_records", "list_workers"] },
          zoneId: { type: "string" },
          accountId: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  paypal: {
    type: "function",
    function: {
      name: "paypal_action",
      description: "List PayPal invoices, inspect an order, or list transactions.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_invoices", "get_order", "list_transactions"] },
          orderId: { type: "string" },
          startDate: { type: "string" },
          endDate: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  linear: {
    type: "function",
    function: {
      name: "linear_action",
      description: "List Linear teams, search issues, or create an issue.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_teams", "search_issues", "create_issue"] },
          query: { type: "string" },
          teamId: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  jira: {
    type: "function",
    function: {
      name: "jira_action",
      description: "Search Jira issues with JQL, create issues, or add comments.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search_issues", "create_issue", "add_comment"] },
          jql: { type: "string" },
          projectKey: { type: "string" },
          summary: { type: "string" },
          description: { type: "string" },
          issueType: { type: "string" },
          issueKey: { type: "string" },
          comment: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  hubspot: {
    type: "function",
    function: {
      name: "hubspot_action",
      description: "Search or create HubSpot contacts and deals.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search_contacts", "create_contact", "search_deals", "create_deal"] },
          query: { type: "string" },
          email: { type: "string" },
          firstName: { type: "string" },
          lastName: { type: "string" },
          dealName: { type: "string" },
          amount: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  salesforce: {
    type: "function",
    function: {
      name: "salesforce_action",
      description: "Run SOQL queries or create/update Salesforce CRM records.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["query_soql", "create_record", "update_record"] },
          soql: { type: "string" },
          objectType: { type: "string", description: "e.g. Account, Contact, Opportunity, Lead" },
          recordId: { type: "string" },
          fields: { type: "object", additionalProperties: true },
        },
        required: ["action"],
      },
    },
  },
  stripe: {
    type: "function",
    function: {
      name: "stripe_action",
      description: "Look up Stripe customers, charges, invoices, or subscriptions.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_customers", "list_charges", "list_invoices", "list_subscriptions"] },
          email: { type: "string" },
          customerId: { type: "string" },
          limit: { type: "number" },
        },
        required: ["action"],
      },
    },
  },
  zendesk: {
    type: "function",
    function: {
      name: "zendesk_action",
      description: "Search Zendesk tickets, inspect a ticket, or post a reply.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["search_tickets", "get_ticket", "reply_ticket"] },
          query: { type: "string" },
          ticketId: { type: "string" },
          body: { type: "string" },
          isPublic: { type: "boolean" },
        },
        required: ["action"],
      },
    },
  },
  asana: {
    type: "function",
    function: {
      name: "asana_action",
      description: "List Asana projects/tasks, create a task, or mark a task complete.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["list_projects", "list_tasks", "create_task", "complete_task"] },
          projectGid: { type: "string" },
          taskGid: { type: "string" },
          name: { type: "string" },
          notes: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
};

function notConnected(slug: string, label: string, isProjectAgent = false): string {
  const provider = getProviderForSlug(slug) ?? slug;
  const providerLabel = PROVIDER_LABELS[provider] ?? label;
  const message = isProjectAgent
    ? `${providerLabel} is not connected for this project agent yet.`
    : `${providerLabel} is not connected yet.`;
  return JSON.stringify({
    ok: false,
    errorCode: "INTEGRATION_NOT_CONNECTED",
    provider,
    providerLabel,
    slug,
    isProjectAgent,
    message,
    error: `${label} is not connected for this workspace yet. Ask a Workspace Admin to connect ${label} in Settings -> Connections.`,
  });
}

function reconnectRequiredGoogle(slug: string, isProjectAgent = false): string {
  const providerLabel = PROVIDER_LABELS.google ?? "Google Workspace";
  return JSON.stringify({
    ok: false,
    errorCode: "INTEGRATION_RECONNECT_REQUIRED",
    provider: "google",
    providerLabel,
    slug,
    isProjectAgent,
    message: `${providerLabel} authorization expired or was revoked. Reconnect ${providerLabel} in Settings -> Connections.`,
    error: `Google Analytics API returned HTTP 401`,
    hint: "Google authorization expired or was revoked. Reconnect Google in Settings -> Integrations.",
  });
}

function basicAuth(user: string, pass: string): string {
  const bytes = new TextEncoder().encode(`${user}:${pass}`);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `Basic ${btoa(bin)}`;
}

export async function runExtraIntegrationTool(params: {
  name: string;
  action: string;
  args: Record<string, unknown>;
  byProvider: Map<string, ExtraConn>;
  safeFetchJson: SafeFetchFn;
  getGoogleToken?: (conn: ExtraConn) => Promise<string>;
  isProjectAgent?: boolean;
}): Promise<string | null> {
  const { name, action, args, byProvider, safeFetchJson, getGoogleToken, isProjectAgent = false } = params;

  if (name === "google_analytics_action") {
    const conn = byProvider.get("google");
    if (!conn || !getGoogleToken) return notConnected("google-analytics", "Google Analytics", isProjectAgent);
    const token = await getGoogleToken(conn);
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    if (action === "list_properties") {
      const res = await safeFetchJson("https://analyticsadmin.googleapis.com/v1beta/accountSummaries", { headers });
      if (res.status === 401) return reconnectRequiredGoogle("google-analytics", isProjectAgent);
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "run_report") {
      const propId = encodeURIComponent(String(args.propertyId ?? "").replace(/^properties\//, ""));
      const metrics = String(args.metrics ?? "activeUsers,sessions")
        .split(",")
        .map((m) => ({ name: m.trim() }))
        .filter((m) => m.name);
      const dimensions = args.dimensions
        ? String(args.dimensions)
            .split(",")
            .map((d) => ({ name: d.trim() }))
            .filter((d) => d.name)
        : undefined;
      const res = await safeFetchJson(`https://analyticsdata.googleapis.com/v1beta/properties/${propId}:runReport`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          dateRanges: [{ startDate: String(args.startDate ?? "30daysAgo"), endDate: String(args.endDate ?? "today") }],
          metrics,
          ...(dimensions?.length ? { dimensions } : {}),
        }),
      });
      if (res.status === 401) return reconnectRequiredGoogle("google-analytics", isProjectAgent);
      return JSON.stringify(res.data).slice(0, 8000);
    }
  }

  if (name === "canva_action") {
    const conn = byProvider.get("canva");
    if (!conn) return notConnected("canva", "Canva", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "list_designs") {
      const q = args.query ? `?query=${encodeURIComponent(String(args.query))}` : "";
      const res = await safeFetchJson(`https://api.canva.com/rest/v1/designs${q}`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "get_design") {
      const res = await safeFetchJson(`https://api.canva.com/rest/v1/designs/${encodeURIComponent(String(args.designId ?? ""))}`, {
        headers,
      });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_design") {
      const res = await safeFetchJson("https://api.canva.com/rest/v1/designs", {
        method: "POST",
        headers,
        body: JSON.stringify({
          design_type: { type: "preset", name: String(args.designType ?? "presentation") },
          ...(args.title ? { title: String(args.title) } : {}),
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "export_design") {
      const res = await safeFetchJson("https://api.canva.com/rest/v1/exports", {
        method: "POST",
        headers,
        body: JSON.stringify({
          design_id: String(args.designId ?? ""),
          format: { type: String(args.format ?? "pdf") },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "figma_action") {
    const conn = byProvider.get("figma");
    if (!conn) return notConnected("figma", "Figma", isProjectAgent);
    const headers = { "X-Figma-Token": conn.accessToken, "Content-Type": "application/json" };
    const fileKey = encodeURIComponent(String(args.fileKey ?? ""));
    if (action === "get_file") {
      const res = await safeFetchJson(`https://api.figma.com/v1/files/${fileKey}?depth=2`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "list_comments") {
      const res = await safeFetchJson(`https://api.figma.com/v1/files/${fileKey}/comments`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "post_comment") {
      const res = await safeFetchJson(`https://api.figma.com/v1/files/${fileKey}/comments`, {
        method: "POST",
        headers,
        body: JSON.stringify({ message: String(args.message ?? "") }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "slack_action") {
    const conn = byProvider.get("slack");
    if (!conn) return notConnected("slack", "Slack", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json; charset=utf-8" };
    if (action === "list_channels") {
      const res = await safeFetchJson("https://slack.com/api/conversations.list?limit=50", { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "read_history") {
      const res = await safeFetchJson(
        `https://slack.com/api/conversations.history?channel=${encodeURIComponent(String(args.channelId ?? ""))}&limit=20`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "post_message") {
      const res = await safeFetchJson("https://slack.com/api/chat.postMessage", {
        method: "POST",
        headers,
        body: JSON.stringify({
          channel: String(args.channelId ?? ""),
          text: String(args.text ?? ""),
          ...(args.threadTs ? { thread_ts: String(args.threadTs) } : {}),
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "discord_action") {
    const conn = byProvider.get("discord");
    if (!conn) return notConnected("discord", "Discord", isProjectAgent);
    const auth = conn.accessToken.startsWith("Bot ") ? conn.accessToken : `Bot ${conn.accessToken}`;
    const headers = { Authorization: auth, "Content-Type": "application/json" };
    const channelId = encodeURIComponent(String(args.channelId ?? ""));
    if (action === "read_messages") {
      const res = await safeFetchJson(`https://discord.com/api/v10/channels/${channelId}/messages?limit=20`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "send_message") {
      const res = await safeFetchJson(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: "POST",
        headers,
        body: JSON.stringify({ content: String(args.content ?? "") }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "linkedin_action") {
    const conn = byProvider.get("linkedin");
    if (!conn) return notConnected("linkedin", "LinkedIn", isProjectAgent);
    const headers = {
      Authorization: `Bearer ${conn.accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    };
    if (action === "get_profile") {
      const res = await safeFetchJson("https://api.linkedin.com/v2/userinfo", { headers });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "publish_post") {
      const res = await safeFetchJson("https://api.linkedin.com/v2/ugcPosts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          author: String(args.authorUrn ?? ""),
          lifecycleState: "PUBLISHED",
          specificContent: {
            "com.linkedin.ugc.ShareContent": {
              shareCommentary: { text: String(args.text ?? "") },
              shareMediaCategory: "NONE",
            },
          },
          visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "outlook_action") {
    const conn = byProvider.get("outlook");
    if (!conn) return notConnected("outlook", "Outlook", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "search_messages") {
      const q = args.query ? `&$search="${encodeURIComponent(String(args.query))}"` : "";
      const res = await safeFetchJson(`https://graph.microsoft.com/v1.0/me/messages?$top=15${q}`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "read_message") {
      const res = await safeFetchJson(
        `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(String(args.messageId ?? ""))}`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "send_email") {
      const res = await safeFetchJson("https://graph.microsoft.com/v1.0/me/sendMail", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: {
            subject: String(args.subject ?? ""),
            body: { contentType: "Text", content: String(args.body ?? "") },
            toRecipients: [{ emailAddress: { address: String(args.to ?? "") } }],
          },
        }),
      });
      return JSON.stringify({ ok: res.ok, status: res.status, data: res.data }).slice(0, 4000);
    }
  }

  if (name === "microsoft_teams_action") {
    const conn = byProvider.get("microsoft_teams");
    if (!conn) return notConnected("microsoft-teams", "Microsoft Teams", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "list_teams") {
      const res = await safeFetchJson("https://graph.microsoft.com/v1.0/me/joinedTeams", { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    const teamId = encodeURIComponent(String(args.teamId ?? ""));
    const channelId = encodeURIComponent(String(args.channelId ?? ""));
    if (action === "list_channels") {
      const res = await safeFetchJson(`https://graph.microsoft.com/v1.0/teams/${teamId}/channels`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "read_messages") {
      const res = await safeFetchJson(
        `https://graph.microsoft.com/v1.0/teams/${teamId}/channels/${channelId}/messages?$top=20`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "post_message") {
      const res = await safeFetchJson(`https://graph.microsoft.com/v1.0/teams/${teamId}/channels/${channelId}/messages`, {
        method: "POST",
        headers,
        body: JSON.stringify({ body: { content: String(args.message ?? "") } }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "cloudflare_action") {
    const conn = byProvider.get("cloudflare");
    if (!conn) return notConnected("cloudflare", "Cloudflare", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "list_zones") {
      const res = await safeFetchJson("https://api.cloudflare.com/client/v4/zones", { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "list_dns_records") {
      const res = await safeFetchJson(
        `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(String(args.zoneId ?? ""))}/dns_records`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "list_workers") {
      const res = await safeFetchJson(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(String(args.accountId ?? ""))}/workers/scripts`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
  }

  if (name === "paypal_action") {
    const conn = byProvider.get("paypal");
    if (!conn?.secondarySecret) return notConnected("paypal", "PayPal", isProjectAgent);
    const base = (conn.baseUrl || "https://api-m.paypal.com").replace(/\/$/, "");
    const tokRes = await safeFetchJson(`${base}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: basicAuth(conn.accessToken, conn.secondarySecret),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    const accessToken = (tokRes.data as { access_token?: string })?.access_token;
    if (!accessToken) return JSON.stringify({ error: "PayPal authentication failed", details: tokRes.data });
    const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
    if (action === "list_invoices") {
      const res = await safeFetchJson(`${base}/v2/invoicing/invoices?page_size=15`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "get_order") {
      const res = await safeFetchJson(`${base}/v2/checkout/orders/${encodeURIComponent(String(args.orderId ?? ""))}`, {
        headers,
      });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "list_transactions") {
      const params = new URLSearchParams({
        start_date: String(args.startDate ?? new Date(Date.now() - 7 * 86400_000).toISOString()),
        end_date: String(args.endDate ?? new Date().toISOString()),
      });
      const res = await safeFetchJson(`${base}/v1/reporting/transactions?${params.toString()}`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
  }

  if (name === "linear_action") {
    const conn = byProvider.get("linear");
    if (!conn) return notConnected("linear", "Linear", isProjectAgent);
    const headers = { Authorization: conn.accessToken, "Content-Type": "application/json" };
    const gql = async (query: string, variables?: Record<string, unknown>) =>
      safeFetchJson("https://api.linear.app/graphql", {
        method: "POST",
        headers,
        body: JSON.stringify({ query, variables }),
      });
    if (action === "list_teams") {
      const res = await gql("{ teams { nodes { id key name } } }");
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "search_issues") {
      const res = await gql(
        "query($filter: IssueFilter) { issues(first: 15, filter: $filter) { nodes { id identifier title state { name } url } } }",
        args.query ? { filter: { title: { containsIgnoreCase: String(args.query) } } } : undefined,
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_issue") {
      const res = await gql(
        "mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier title url } } }",
        {
          input: {
            teamId: String(args.teamId ?? ""),
            title: String(args.title ?? "New Issue"),
            ...(args.description ? { description: String(args.description) } : {}),
          },
        },
      );
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "jira_action") {
    const conn = byProvider.get("jira");
    if (!conn?.baseUrl || !conn.secondarySecret) return notConnected("jira", "Jira", isProjectAgent);
    const base = conn.baseUrl.replace(/\/$/, "");
    const headers = {
      Authorization: basicAuth(conn.secondarySecret, conn.accessToken),
      "Content-Type": "application/json",
    };
    if (action === "search_issues") {
      const res = await safeFetchJson(
        `${base}/rest/api/3/search/jql?jql=${encodeURIComponent(String(args.jql ?? "order by updated DESC"))}&maxResults=15`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_issue") {
      const res = await safeFetchJson(`${base}/rest/api/3/issue`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          fields: {
            project: { key: String(args.projectKey ?? "") },
            summary: String(args.summary ?? ""),
            issuetype: { name: String(args.issueType ?? "Task") },
          },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "add_comment") {
      const res = await safeFetchJson(
        `${base}/rest/api/3/issue/${encodeURIComponent(String(args.issueKey ?? ""))}/comment`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            body: {
              type: "doc",
              version: 1,
              content: [{ type: "paragraph", content: [{ type: "text", text: String(args.comment ?? "") }] }],
            },
          }),
        },
      );
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "hubspot_action") {
    const conn = byProvider.get("hubspot");
    if (!conn) return notConnected("hubspot", "HubSpot", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "search_contacts") {
      const res = await safeFetchJson("https://api.hubapi.com/crm/v3/objects/contacts/search", {
        method: "POST",
        headers,
        body: JSON.stringify({ query: String(args.query ?? ""), limit: 15 }),
      });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_contact") {
      const res = await safeFetchJson("https://api.hubapi.com/crm/v3/objects/contacts", {
        method: "POST",
        headers,
        body: JSON.stringify({
          properties: {
            email: String(args.email ?? ""),
            firstname: String(args.firstName ?? ""),
            lastname: String(args.lastName ?? ""),
          },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "search_deals") {
      const res = await safeFetchJson("https://api.hubapi.com/crm/v3/objects/deals/search", {
        method: "POST",
        headers,
        body: JSON.stringify({ query: String(args.query ?? ""), limit: 15 }),
      });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_deal") {
      const res = await safeFetchJson("https://api.hubapi.com/crm/v3/objects/deals", {
        method: "POST",
        headers,
        body: JSON.stringify({
          properties: {
            dealname: String(args.dealName ?? "New Deal"),
            ...(args.amount ? { amount: String(args.amount) } : {}),
          },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "salesforce_action") {
    const conn = byProvider.get("salesforce");
    if (!conn?.baseUrl) return notConnected("salesforce", "Salesforce", isProjectAgent);
    const base = conn.baseUrl.replace(/\/$/, "");
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "query_soql") {
      const res = await safeFetchJson(
        `${base}/services/data/v60.0/query?q=${encodeURIComponent(String(args.soql ?? "SELECT Id, Name FROM Account LIMIT 10"))}`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    const obj = encodeURIComponent(String(args.objectType ?? "Account"));
    if (action === "create_record") {
      const res = await safeFetchJson(`${base}/services/data/v60.0/sobjects/${obj}`, {
        method: "POST",
        headers,
        body: JSON.stringify(args.fields ?? {}),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "update_record") {
      const res = await safeFetchJson(
        `${base}/services/data/v60.0/sobjects/${obj}/${encodeURIComponent(String(args.recordId ?? ""))}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify(args.fields ?? {}),
        },
      );
      return JSON.stringify({ ok: res.ok, status: res.status, data: res.data }).slice(0, 4000);
    }
  }

  if (name === "stripe_action") {
    const conn = byProvider.get("stripe");
    if (!conn) return notConnected("stripe", "Stripe", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}` };
    const limit = Math.min(25, Math.max(1, Number(args.limit ?? 10)));
    const endpointMap: Record<string, string> = {
      list_customers: "customers",
      list_charges: "charges",
      list_invoices: "invoices",
      list_subscriptions: "subscriptions",
    };
    const resource = endpointMap[action];
    if (resource) {
      const params = new URLSearchParams({ limit: String(limit) });
      if (args.email && action === "list_customers") params.set("email", String(args.email));
      if (args.customerId && action !== "list_customers") params.set("customer", String(args.customerId));
      const res = await safeFetchJson(`https://api.stripe.com/v1/${resource}?${params.toString()}`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
  }

  if (name === "zendesk_action") {
    const conn = byProvider.get("zendesk");
    if (!conn?.baseUrl || !conn.secondarySecret) return notConnected("zendesk", "Zendesk", isProjectAgent);
    const base = conn.baseUrl.replace(/\/$/, "");
    const headers = {
      Authorization: basicAuth(`${conn.secondarySecret}/token`, conn.accessToken),
      "Content-Type": "application/json",
    };
    if (action === "search_tickets") {
      const q = args.query ? `type:ticket ${String(args.query)}` : "type:ticket";
      const res = await safeFetchJson(`${base}/api/v2/search.json?query=${encodeURIComponent(q)}`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    const id = encodeURIComponent(String(args.ticketId ?? ""));
    if (action === "get_ticket") {
      const res = await safeFetchJson(`${base}/api/v2/tickets/${id}.json`, { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "reply_ticket") {
      const res = await safeFetchJson(`${base}/api/v2/tickets/${id}.json`, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          ticket: {
            comment: {
              body: String(args.body ?? ""),
              public: args.isPublic !== false,
            },
          },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  if (name === "asana_action") {
    const conn = byProvider.get("asana");
    if (!conn) return notConnected("asana", "Asana", isProjectAgent);
    const headers = { Authorization: `Bearer ${conn.accessToken}`, "Content-Type": "application/json" };
    if (action === "list_projects") {
      const res = await safeFetchJson("https://app.asana.com/api/1.0/projects?limit=25", { headers });
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "list_tasks") {
      const res = await safeFetchJson(
        `https://app.asana.com/api/1.0/projects/${encodeURIComponent(String(args.projectGid ?? ""))}/tasks?limit=25`,
        { headers },
      );
      return JSON.stringify(res.data).slice(0, 8000);
    }
    if (action === "create_task") {
      const res = await safeFetchJson("https://app.asana.com/api/1.0/tasks", {
        method: "POST",
        headers,
        body: JSON.stringify({
          data: {
            name: String(args.name ?? "New Task"),
            ...(args.notes ? { notes: String(args.notes) } : {}),
            ...(args.projectGid ? { projects: [String(args.projectGid)] } : {}),
          },
        }),
      });
      return JSON.stringify(res.data).slice(0, 4000);
    }
    if (action === "complete_task") {
      const res = await safeFetchJson(
        `https://app.asana.com/api/1.0/tasks/${encodeURIComponent(String(args.taskGid ?? ""))}`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({ data: { completed: true } }),
        },
      );
      return JSON.stringify(res.data).slice(0, 4000);
    }
  }

  return null;
}
