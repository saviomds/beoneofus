import { createClient } from "npm:@supabase/supabase-js@2";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const MAX_MESSAGES = 50;
const MAX_HTML_LENGTH = 500_000;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function getSenderAddress(): string | null {
  const configured = Deno.env.get("RESEND_FROM_EMAIL")?.trim() ?? "";
  if (!configured || /[\r\n]/.test(configured)) return null;

  const displayNameMatch = configured.match(/^([^<>]+)\s*<([^<>\s]+)>$/);
  const address = displayNameMatch?.[2] ?? configured;
  if (!EMAIL_PATTERN.test(address) || address.length > 254) return null;
  return displayNameMatch ? configured : `BeOneOfUs <${configured}>`;
}

async function deliverMessage(
  from: string,
  apiKey: string,
  message: { to: string; subject: string; html: string },
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, ...message }),
    });
    if (!response.ok) {
      console.error("[admin-invoice-email] Resend rejected a message.", {
        status: response.status,
      });
      return { success: false, error: "Resend rejected email delivery." };
    }
    return { success: true };
  } catch (error) {
    console.error("[admin-invoice-email] Resend request failed.", error);
    return { success: false, error: "Unable to reach Resend." };
  }
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization) return jsonResponse({ error: "Unauthorized." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    console.error("[admin-invoice-email] Supabase function configuration is incomplete.");
    return jsonResponse({ error: "Email function configuration is incomplete." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return jsonResponse({ error: "Unauthorized." }, 401);

  const { data: profile, error: profileError } = await authClient
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("[admin-invoice-email] Unable to verify administrator access.", profileError);
    return jsonResponse({ error: "Unable to verify administrator access." }, 503);
  }
  if (profile?.is_admin !== true) return jsonResponse({ error: "Admins only." }, 403);

  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = getSenderAddress();
  if (!apiKey || !from) {
    return jsonResponse({
      error: "Set RESEND_API_KEY and a valid RESEND_FROM_EMAIL in Supabase Edge Function secrets.",
    }, 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "A valid JSON request body is required." }, 400);
  }

  const messages = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) {
    return jsonResponse({ error: `Send between 1 and ${MAX_MESSAGES} messages per request.` }, 400);
  }

  const validMessages = messages.every((message) =>
    message &&
    typeof message === "object" &&
    typeof message.to === "string" &&
    message.to.length <= 254 &&
    EMAIL_PATTERN.test(message.to) &&
    typeof message.subject === "string" &&
    message.subject.length > 0 &&
    message.subject.length <= 200 &&
    !/[\r\n]/.test(message.subject) &&
    typeof message.html === "string" &&
    message.html.length > 0 &&
    message.html.length <= MAX_HTML_LENGTH
  );
  if (!validMessages) return jsonResponse({ error: "One or more email messages are invalid." }, 400);

  const results = await Promise.all(messages.map((message) =>
    deliverMessage(from, apiKey, message as { to: string; subject: string; html: string })
  ));
  return jsonResponse({ results });
});
