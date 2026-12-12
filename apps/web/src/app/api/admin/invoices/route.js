import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { escapeHtml } from '../../../../lib/escapeHtml.js';

const CURRENCIES = new Set(['RWF', 'USD', 'EUR', 'MUR']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CLIENT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://beoneofus.work';

function jsonError(error, status, details = {}) {
  return NextResponse.json({ error, ...details }, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

async function requireAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return { error: 'Supabase server configuration is incomplete.', status: 503 };
  }

  const cookieStore = await cookies();
  const authClient = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });

  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return { error: 'Unauthorized', status: 401 };
  const { data: { session }, error: sessionError } = await authClient.auth.getSession();
  if (sessionError || !session?.access_token) {
    console.error('[admin/invoices] Unable to read the authenticated session.', sessionError);
    return { error: 'Unable to verify administrator access.', status: 401 };
  }

  const adminClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('[admin/invoices] Unable to verify administrator access.', profileError);
    return { error: 'Unable to verify administrator access.', status: 503 };
  }
  if (profile?.is_admin !== true) return { error: 'Admins only', status: 403 };

  return { adminClient, user, accessToken: session.access_token, url, anonKey };
}

function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function readText(value, field, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) {
    return { error: `${field} must be a string no longer than ${maxLength} characters.` };
  }
  return { value };
}

function normalizeInvoice(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'Invoice data is required.' };
  }
  if (!isISODate(data.issueDate) || !isISODate(data.dueDate)) {
    return { error: 'Valid issue and due dates are required.' };
  }
  if (!CURRENCIES.has(data.currency)) return { error: 'Unsupported currency.' };
  if (data.billToEmail !== undefined && data.billToEmail !== null &&
      typeof data.billToEmail !== 'string') {
    return { error: 'Enter a valid client email address.' };
  }
  const billToEmail = typeof data.billToEmail === 'string'
    ? data.billToEmail.trim().toLowerCase()
    : '';
  if (billToEmail.length > 254 ||
      (billToEmail !== '' && !CLIENT_EMAIL_PATTERN.test(billToEmail))) {
    return { error: 'Enter a valid client email address.' };
  }
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 100) {
    return { error: 'Invoice must contain between 1 and 100 line items.' };
  }

  const textFields = {
    companyName: 200,
    tagline: 300,
    status: 100,
    billToName: 300,
    billToDetails: 5000,
    issuerName: 200,
    paymentDetails: 5000,
    terms: 10000,
    thankYou: 5000,
    signature: 200,
    signName: 200,
    signRole: 200,
  };
  const text = {};
  for (const [field, maxLength] of Object.entries(textFields)) {
    const result = readText(data.text?.[field], field, maxLength);
    if (result.error) return result;
    text[field] = result.value;
  }

  const items = [];
  let subtotal = 0;
  for (const item of data.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: 'Each line item must be an object.' };
    }
    const name = readText(item.name, 'Item name', 300);
    const description = readText(item.description, 'Item description', 2000);
    if (name.error || description.error) return { error: name.error || description.error };

    const price = Number(item.price);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(price) || price < 0 || price > 1_000_000_000 ||
        !Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
      return { error: 'Line item prices and quantities must be valid positive numbers.' };
    }
    subtotal += price * quantity;
    items.push({ name: name.value, description: description.value, price, quantity });
  }

  const taxRate = Number(data.taxRate);
  const discountRate = Number(data.discountRate);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100 ||
      !Number.isFinite(discountRate) || discountRate < 0 || discountRate > 100) {
    return { error: 'Tax and discount rates must be between 0 and 100.' };
  }

  const discountedSubtotal = subtotal * (1 - discountRate / 100);
  const total = Number((discountedSubtotal * (1 + taxRate / 100)).toFixed(data.currency === 'RWF' ? 0 : 2));
  if (!Number.isFinite(total) || total < 0) return { error: 'Invoice total is invalid.' };

  return {
    value: {
      normalized: {
        text,
        items,
        billToEmail,
        currency: data.currency,
        issueDate: data.issueDate,
        dueDate: data.dueDate,
        taxRate,
        discountRate,
      },
      total,
    },
  };
}

function formatAmount(amount, currency) {
  const decimals = currency === 'RWF' ? 0 : 2;
  return `${currency} ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function buildInvoiceEmail(invoice, kind, adminNotice = false) {
  const data = invoice.data;
  const company = escapeHtml(data.text.companyName);
  const clientName = escapeHtml(invoice.bill_to_name || 'Client');
  const number = escapeHtml(invoice.invoice_number);
  const billToDetails = escapeHtml(data.text.billToDetails).replace(/\r?\n/g, '<br>');
  const paymentDetails = escapeHtml(data.text.paymentDetails).replace(/\r?\n/g, '<br>');
  const terms = escapeHtml(data.text.terms).replace(/\r?\n/g, '<br>');
  const subtotal = data.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = subtotal * Number(data.discountRate || 0) / 100;
  const tax = (subtotal - discount) * Number(data.taxRate || 0) / 100;
  const rows = data.items.map((item) => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb">
        <strong>${escapeHtml(item.name)}</strong>
        ${item.description ? `<br><span style="color:#667085">${escapeHtml(item.description)}</span>` : ''}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap">
        ${escapeHtml(formatAmount(item.price * item.quantity, invoice.currency))}
      </td>
    </tr>`).join('');
  const heading = kind === 'receipt' ? 'Payment received' : 'Invoice';
  const adminSummary = adminNotice
    ? `<p style="color:#475467">Client: ${clientName} (${escapeHtml(invoice.bill_to_email || 'no email')})</p>`
    : '';
  const note = kind === 'receipt'
    ? `We have recorded payment for invoice ${number}. Thank you for your payment.`
    : `Please find invoice ${number} below.`;
  const adminLink = adminNotice
    ? `<p><a href="${escapeHtml(SITE_URL)}/admin/invoice">Open Invoice Studio</a></p>`
    : '';
  const billToDetailsBlock = billToDetails
    ? `<p style="color:#667085">${billToDetails}</p>`
    : '';
  const totalBreakdown = `
    <p style="text-align:right">Subtotal: ${escapeHtml(formatAmount(subtotal, invoice.currency))}</p>
    ${data.discountRate ? `<p style="text-align:right">Discount (${escapeHtml(data.discountRate)}%): − ${escapeHtml(formatAmount(discount, invoice.currency))}</p>` : ''}
    ${data.taxRate ? `<p style="text-align:right">Tax (${escapeHtml(data.taxRate)}%): ${escapeHtml(formatAmount(tax, invoice.currency))}</p>` : ''}
    <p style="text-align:right;font-size:18px"><strong>Total: ${escapeHtml(formatAmount(invoice.total, invoice.currency))}</strong></p>`;

  return `<!doctype html><html lang="en"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,sans-serif;color:#172033">
    <main style="max-width:640px;margin:auto;padding:28px;background:#fff;border:1px solid #e5e7eb;border-radius:12px">
      <h1 style="margin:0 0 8px">${heading} ${number}</h1>
      <p style="margin:0 0 18px;color:#667085">${company}</p>
      ${adminSummary}
      <p>${escapeHtml(note)}</p>
      <p><strong>Bill to:</strong> ${clientName}</p>
      ${billToDetailsBlock}
      <p><strong>Issue date:</strong> ${escapeHtml(invoice.issue_date)} &nbsp; <strong>Due date:</strong> ${escapeHtml(invoice.due_date)}</p>
      <table style="width:100%;border-collapse:collapse;margin:20px 0">
        <thead><tr><th style="text-align:left;padding:8px">Description</th><th style="text-align:right;padding:8px">Amount</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${totalBreakdown}
      ${kind === 'invoice' && paymentDetails
        ? `<h2 style="font-size:15px">Payment details</h2><p style="color:#475467">${paymentDetails}</p>`
        : ''}
      ${kind === 'invoice' && terms
        ? `<h2 style="font-size:15px">Terms and conditions</h2><p style="color:#475467">${terms}</p>`
        : ''}
      ${kind === 'receipt' && invoice.payment_reference
        ? `<p><strong>Payment reference:</strong> ${escapeHtml(invoice.payment_reference)}</p>`
        : ''}
      ${adminLink}
    </main>
  </body></html>`;
}

async function getAdminEmailAddresses(adminClient) {
  const { data: admins, error } = await adminClient
    .from('profiles')
    .select('id')
    .eq('is_admin', true);
  if (error) {
    console.error('[admin/invoices] Unable to load admin recipients.', error);
    return { error: 'Unable to load admin email recipients.' };
  }

  const lookups = await Promise.all((admins || []).map(async ({ id }) => {
    const result = await adminClient.auth.admin.getUserById(id);
    return { ...result, id };
  }));
  const failedLookup = lookups.find((result) => result.error);
  if (failedLookup) {
    console.error('[admin/invoices] Unable to resolve an admin email.', failedLookup.error);
    return { error: 'Unable to resolve all admin email recipients.' };
  }

  const resolvedEmails = lookups.map(({ data }) => data?.user?.email?.trim().toLowerCase());
  if (resolvedEmails.some((email) => !email || !EMAIL_PATTERN.test(email))) {
    return { error: 'One or more administrator accounts have no valid email address.' };
  }
  const emails = [...new Set(resolvedEmails)];
  if (emails.length === 0) return { error: 'No administrator email addresses are available.' };
  return { emails };
}

async function dispatchInvoiceEmails(gate, messages) {
  const results = [];
  for (let offset = 0; offset < messages.length; offset += 50) {
    try {
      const response = await fetch(`${gate.url.replace(/\/+$/, '')}/functions/v1/admin-invoice-email`, {
        method: 'POST',
        headers: {
          apikey: gate.anonKey,
          Authorization: `Bearer ${gate.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages: messages.slice(offset, offset + 50) }),
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error('[admin/invoices] Supabase invoice email function rejected delivery.', {
          status: response.status,
          error: result.error,
        });
        return {
          error: result.error || 'The Supabase invoice email function could not send email.',
          status: response.status,
          results,
        };
      }
      if (!Array.isArray(result.results) || result.results.length !== Math.min(50, messages.length - offset)) {
        console.error('[admin/invoices] Supabase invoice email function returned an invalid response.');
        return { error: 'The Supabase invoice email function returned an invalid response.', status: 502, results };
      }
      results.push(...result.results);
    } catch (error) {
      console.error('[admin/invoices] Unable to reach Supabase invoice email function.', error);
      return {
        error: 'Unable to reach the Supabase invoice email function. Deploy admin-invoice-email and configure its secrets.',
        status: 503,
        results,
      };
    }
  }
  return { results };
}

async function sendEmail(gate, to, subject, html) {
  const delivery = await dispatchInvoiceEmails(gate, [{ to, subject, html }]);
  if (delivery.error) return { error: delivery.error, status: delivery.status };
  if (!delivery.results[0]?.success) {
    return { error: delivery.results[0]?.error || 'Email delivery failed.', status: 502 };
  }
  return { sent: true };
}

async function sendAdminNotices(gate, emails, invoice, kind) {
  const subject = kind === 'receipt'
    ? `Payment received for invoice ${invoice.invoice_number}`
    : `Invoice ${invoice.invoice_number} sent to client`;
  const html = buildInvoiceEmail(invoice, kind, true);
  const delivery = await dispatchInvoiceEmails(
    gate,
    emails.map((to) => ({ to, subject, html })),
  );
  const failed = delivery.results.filter((result) => !result.success).length +
    Math.max(0, emails.length - delivery.results.length);
  return {
    sent: emails.length - failed,
    failed,
    error: delivery.error,
  };
}

async function getInvoice(adminClient, id) {
  const { data, error } = await adminClient
    .from('admin_invoices')
    .select('id, invoice_number, issue_date, due_date, currency, bill_to_name, bill_to_email, total, data, status, sent_at, paid_at, payment_reference, created_at, updated_at')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    console.error('[admin/invoices] Unable to load invoice for action.', error);
    return { error: 'Unable to load invoice.', status: 500 };
  }
  if (!data) return { error: 'Saved invoice not found.', status: 404 };
  return { invoice: data };
}

async function sendSavedInvoice(gate, id) {
  if (!UUID_PATTERN.test(id || '')) return jsonError('A valid invoice id is required.', 400);

  const loaded = await getInvoice(gate.adminClient, id);
  if (loaded.error) return jsonError(loaded.error, loaded.status);
  const { invoice } = loaded;
  if (invoice.status === 'paid') return jsonError('A paid invoice cannot be sent again.', 409);
  if (!CLIENT_EMAIL_PATTERN.test(invoice.bill_to_email || '')) {
    return jsonError('Add a valid client email address before sending this invoice.', 400);
  }

  const adminRecipients = await getAdminEmailAddresses(gate.adminClient);
  if (adminRecipients.error) return jsonError(adminRecipients.error, 503);

  const clientDelivery = await sendEmail(
    gate,
    invoice.bill_to_email,
    `Invoice ${invoice.invoice_number} from BeOneOfUs`,
    buildInvoiceEmail(invoice, 'invoice'),
  );
  if (clientDelivery.error) {
    return jsonError(clientDelivery.error, clientDelivery.status || 502);
  }

  const sentAt = invoice.sent_at || new Date().toISOString();
  const nextStatus = invoice.status === 'draft' ? 'sent' : invoice.status;
  const { data: updated, error: updateError } = await gate.adminClient
    .from('admin_invoices')
    .update({ status: nextStatus, sent_at: sentAt, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, invoice_number, status, sent_at')
    .single();
  const adminNotices = await sendAdminNotices(gate, adminRecipients.emails, invoice, 'invoice');

  if (updateError) {
    console.error('[admin/invoices] Email sent but invoice status could not be updated.', updateError);
    return jsonError('Invoice email was sent, but its saved status could not be updated.', 500, {
      adminEmailsSent: adminNotices.sent,
      adminEmailFailures: adminNotices.failed,
    });
  }
  return NextResponse.json({
    invoice: updated,
    adminEmailsSent: adminNotices.sent,
    adminEmailFailures: adminNotices.failed,
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

async function markInvoicePaid(gate, id, paymentReference) {
  if (!UUID_PATTERN.test(id || '')) return jsonError('A valid invoice id is required.', 400);
  if (paymentReference !== undefined &&
      (typeof paymentReference !== 'string' || paymentReference.length > 500)) {
    return jsonError('Payment reference must be 500 characters or fewer.', 400);
  }

  const loaded = await getInvoice(gate.adminClient, id);
  if (loaded.error) return jsonError(loaded.error, loaded.status);
  if (loaded.invoice.status === 'paid') return jsonError('This invoice is already marked as paid.', 409);

  const paidAt = new Date().toISOString();
  const { data: invoice, error } = await gate.adminClient
    .from('admin_invoices')
    .update({
      status: 'paid',
      paid_at: paidAt,
      paid_by: gate.user.id,
      payment_reference: paymentReference?.trim() || null,
      updated_at: paidAt,
    })
    .eq('id', id)
    .neq('status', 'paid')
    .select('id, invoice_number, issue_date, due_date, currency, bill_to_name, bill_to_email, total, data, status, sent_at, paid_at, payment_reference')
    .maybeSingle();
  if (error) {
    console.error('[admin/invoices] Unable to record invoice payment.', error);
    return jsonError('Unable to record invoice payment.', 500);
  }
  if (!invoice) return jsonError('This invoice was already marked as paid.', 409);

  const warnings = [];
  if (CLIENT_EMAIL_PATTERN.test(invoice.bill_to_email || '')) {
    const receipt = await sendEmail(
      gate,
      invoice.bill_to_email,
      `Payment receipt for invoice ${invoice.invoice_number}`,
      buildInvoiceEmail(invoice, 'receipt'),
    );
    if (receipt.error) {
      warnings.push(`Payment was recorded, but the client receipt email failed: ${receipt.error}`);
    }
  } else {
    warnings.push('Payment was recorded, but the client has no valid email for a receipt.');
  }

  const adminRecipients = await getAdminEmailAddresses(gate.adminClient);
  if (adminRecipients.error) {
    warnings.push('Payment was recorded, but admin email recipients could not be loaded.');
  } else {
    const adminNotices = await sendAdminNotices(gate, adminRecipients.emails, invoice, 'receipt');
    if (adminNotices.failed) {
      const reason = adminNotices.error ? ` ${adminNotices.error}` : '';
      warnings.push(`Payment was recorded, but ${adminNotices.failed} admin email notification(s) failed.${reason}`);
    }
  }

  return NextResponse.json({ invoice, warnings }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function GET() {
  const gate = await requireAdmin();
  if (gate.error) return jsonError(gate.error, gate.status);

  const [invoiceResult, clientsResult] = await Promise.all([
    gate.adminClient
    .from('admin_invoices')
    .select('id, invoice_number, issue_date, due_date, currency, bill_to_name, bill_to_email, total, data, status, sent_at, paid_at, payment_reference, created_at, updated_at')
    .order('created_at', { ascending: false })
    .limit(200),
    gate.adminClient
      .from('admin_invoice_top_clients')
      .select('client_email, client_name, currency, total_paid, paid_invoice_count')
      .order('total_paid', { ascending: false })
      .limit(1000),
  ]);
  if (invoiceResult.error || clientsResult.error) {
    console.error('[admin/invoices] Unable to load invoices or top clients.', {
      invoices: invoiceResult.error,
      topClients: clientsResult.error,
    });
    return jsonError('Unable to load saved invoices.', 500);
  }

  return NextResponse.json({
    invoices: invoiceResult.data || [],
    topClients: clientsResult.data || [],
  }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function POST(request) {
  const gate = await requireAdmin();
  if (gate.error) return jsonError(gate.error, gate.status);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonError('A valid JSON request body is required.', 400);
  }
  if (body.action === 'send') return sendSavedInvoice(gate, body.id);
  if (body.action === 'mark_paid') {
    return markInvoicePaid(gate, body.id, body.paymentReference);
  }
  if (body.action !== undefined) return jsonError('Unsupported invoice action.', 400);
  if (body.id !== undefined && body.id !== null &&
      (typeof body.id !== 'string' || !UUID_PATTERN.test(body.id))) {
    return jsonError('Invoice id is invalid.', 400);
  }

  const result = normalizeInvoice(body.data);
  if (result.error) return jsonError(result.error, 400);
  const { normalized, total } = result.value;
  const values = {
    issue_date: normalized.issueDate,
    due_date: normalized.dueDate,
    currency: normalized.currency,
    bill_to_name: normalized.text.billToName,
    bill_to_email: normalized.billToEmail,
    total,
    data: normalized,
    updated_at: new Date().toISOString(),
  };

  if (body.id) {
    const { data: current, error: currentError } = await gate.adminClient
      .from('admin_invoices')
      .select('status')
      .eq('id', body.id)
      .maybeSingle();
    if (currentError) {
      console.error('[admin/invoices] Unable to check invoice status before update.', currentError);
      return jsonError('Unable to update the saved invoice.', 500);
    }
    if (!current) return jsonError('Saved invoice not found.', 404);
    if (current.status === 'paid') return jsonError('Paid invoices cannot be edited.', 409);

    const { data, error } = await gate.adminClient
      .from('admin_invoices')
      .update(values)
      .eq('id', body.id)
      .select('id, invoice_number, issue_date, due_date, currency, bill_to_name, bill_to_email, total, data, status, sent_at, paid_at, created_at, updated_at')
      .maybeSingle();
    if (error) {
      console.error('[admin/invoices] Unable to update saved invoice.', error);
      return jsonError('Unable to update the saved invoice.', 500);
    }
    if (!data) return jsonError('Saved invoice not found.', 404);
    return NextResponse.json({ invoice: data }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const year = new Date().getFullYear();
  const { data: invoiceNumber, error: sequenceError } = await gate.adminClient
    .rpc('next_admin_invoice_number', { invoice_year: year });
  if (sequenceError || typeof invoiceNumber !== 'string') {
    console.error('[admin/invoices] Unable to allocate an invoice number.', sequenceError);
    return jsonError('Unable to allocate an invoice number. Apply the invoice database migration.', 503);
  }

  const { data, error } = await gate.adminClient
    .from('admin_invoices')
    .insert({
      ...values,
      invoice_number: invoiceNumber,
      created_by: gate.user.id,
    })
    .select('id, invoice_number, issue_date, due_date, currency, bill_to_name, bill_to_email, total, data, status, sent_at, paid_at, created_at, updated_at')
    .single();
  if (error) {
    console.error('[admin/invoices] Unable to save invoice.', error);
    return jsonError('Unable to save the invoice.', 500);
  }

  return NextResponse.json({ invoice: data }, {
    status: 201,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function DELETE(request) {
  const gate = await requireAdmin();
  if (gate.error) return jsonError(gate.error, gate.status);

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || !UUID_PATTERN.test(body.id)) {
    return jsonError('A valid invoice id is required.', 400);
  }

  const { data: current, error: currentError } = await gate.adminClient
    .from('admin_invoices')
    .select('status')
    .eq('id', body.id)
    .maybeSingle();
  if (currentError) {
    console.error('[admin/invoices] Unable to check invoice status before deletion.', currentError);
    return jsonError('Unable to delete the saved invoice.', 500);
  }
  if (!current) return jsonError('Saved invoice not found.', 404);
  if (current.status === 'paid') return jsonError('Paid invoices cannot be deleted.', 409);

  const { data, error } = await gate.adminClient
    .from('admin_invoices')
    .delete()
    .eq('id', body.id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('[admin/invoices] Unable to delete saved invoice.', error);
    return jsonError('Unable to delete the saved invoice.', 500);
  }
  if (!data) return jsonError('Saved invoice not found.', 404);

  return NextResponse.json({ deleted: true }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
