import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';

export const inr = (p: number) => '₹' + Math.round((p || 0) / 100).toLocaleString('en-IN');
export const img = (key: string | null | undefined) => (!key ? '/logo-ink.svg' : key.startsWith('/') ? `/store-asset${key}` : `/media/${key}`);
export const date = (ts: number) => new Date(ts * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

const NAV = [
  ['/', 'Home'], ['/scan', 'Scan'], ['/products', 'Products'], ['/categories', 'Categories'], ['/orders', 'Orders'], ['/customers', 'Customers'], ['/settings', 'Settings'],
];

export function Page({ title, path, children, flash }: { title: string; path: string; children: Child; flash?: string }) {
  return (
    <>
      {raw('<!doctype html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
          <meta name="robots" content="noindex,nofollow" />
          <title>{title} · Manikanchan Admin</title>
          <link rel="icon" href="/favicon.svg" />
          <link rel="stylesheet" href="/admin.css?v=1" />
        </head>
        <body>
          <header class="top">
            <a href="/" class="brand"><img src="/logo-gold.svg" alt="" width="36" height="35" /><span>Manikanchan <b>Admin</b></span></a>
            <form method="post" action="/logout"><button class="link">Log out</button></form>
          </header>
          <nav class="nav">{NAV.map(([href, label]) => <a href={href} class={(href === '/' ? path === '/' : path.startsWith(href)) ? 'on' : ''}>{label}</a>)}</nav>
          <main class="wrap">
            {flash && <p class="flash">{flash}</p>}
            {children}
          </main>
          <script src="/admin.js?v=1" defer></script>
        </body>
      </html>
    </>
  );
}

export function LoginPage({ error }: { error?: string }) {
  return (
    <>
      {raw('<!doctype html>')}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1" />
          <meta name="robots" content="noindex,nofollow" />
          <title>Sign in · Manikanchan Admin</title>
          <link rel="icon" href="/favicon.svg" />
          <link rel="stylesheet" href="/admin.css?v=1" />
        </head>
        <body class="login">
          <form method="post" action="/login" class="login__card">
            <img src="/logo-gold.svg" alt="Manikanchan" width="160" height="155" />
            <h1>Admin</h1>
            {error && <p class="err">{error}</p>}
            <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus /></label>
            <button class="btn">Sign in</button>
          </form>
        </body>
      </html>
    </>
  );
}

export const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending', paid: 'Paid', cod_confirmed: 'COD confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled',
};
export type Cat = { slug: string; name: string; name_bn: string | null; blurb: string | null; blurb_bn: string | null; image: string | null; sort: number };
/** Categories live in the database (admin → Categories). 'other' is a hidden bucket that never shows in the store menu. */
export async function getCats(db: D1Database) {
  const { results } = await db.prepare('SELECT * FROM categories ORDER BY sort, name').all<Cat>();
  return results;
}
export const catName = (cats: Cat[], slug: string) => cats.find((c) => c.slug === slug)?.name || (slug === 'other' ? 'Other (hidden)' : slug);
