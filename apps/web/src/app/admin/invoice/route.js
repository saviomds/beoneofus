import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function applyCookies(response, pendingCookies) {
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  return response;
}

function htmlResponse(content, status, pendingCookies, headers = {}) {
  return applyCookies(
    new NextResponse(content, {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Frame-Options': 'DENY',
        ...headers,
      },
    }),
    pendingCookies,
  );
}

function accessMessage(title, message, status, pendingCookies) {
  return htmlResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><body><main><h1>${title}</h1><p>${message}</p><a href="/dash/admin">Back to admin console</a></main></body></html>`,
    status,
    pendingCookies,
  );
}

export async function GET(request) {
  const cookieStore = await cookies();
  const pendingCookies = [];
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          pendingCookies.push(...cookiesToSet);
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        },
      },
    },
  );

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    const loginUrl = new URL('/auth', request.url);
    loginUrl.searchParams.set('next', '/admin/invoice');
    return applyCookies(NextResponse.redirect(loginUrl), pendingCookies);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('[admin/invoice] Unable to verify administrator access.', profileError);
    return accessMessage('Unable to verify access', 'Please try again later.', 503, pendingCookies);
  }
  if (profile?.is_admin !== true) {
    return accessMessage('Admins only', 'This invoice tool is restricted to platform administrators.', 403, pendingCookies);
  }

  try {
    const invoiceDirectory = join(process.cwd(), 'Invoice');
    const [invoice, css, logo, script] = await Promise.all([
      readFile(join(invoiceDirectory, 'invoice.html'), 'utf8'),
      readFile(join(invoiceDirectory, 'css/main.css'), 'utf8'),
      readFile(join(invoiceDirectory, 'image/logo.svg'), 'utf8'),
      readFile(join(invoiceDirectory, 'js/main.js'), 'utf8'),
    ]);

    const html = invoice
      .replace('<link rel="stylesheet" href="./css/main.css">', `<style>${css}</style>`)
      .replace('src="./image/logo.svg"', `src="data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}"`)
      .replace('<script src="./js/main.js"></script>', `<script>${script}</script>`);

    if (html.includes('./css/main.css') || html.includes('./image/logo.svg') || html.includes('./js/main.js')) {
      throw new Error('Invoice template asset references could not be inlined.');
    }

    return htmlResponse(html, 200, pendingCookies);
  } catch (error) {
    console.error('[admin/invoice] Unable to load the invoice template.', error);
    return accessMessage('Invoice unavailable', 'The invoice template could not be loaded.', 500, pendingCookies);
  }
}
