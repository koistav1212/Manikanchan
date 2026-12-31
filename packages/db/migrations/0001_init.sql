-- Manikanchan core schema (Cloudflare D1 / SQLite)
-- Money is stored in paise (INTEGER). Times are unix seconds.

CREATE TABLE IF NOT EXISTS products (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  name_bn       TEXT,
  category      TEXT NOT NULL DEFAULT 'pola',   -- pola | puja | idols | bracelets | other
  description   TEXT,
  description_bn TEXT,
  price         INTEGER NOT NULL DEFAULT 0,      -- selling price, paise, incl. GST
  mrp           INTEGER,                         -- optional strike-through price
  weight_g      REAL,
  purity        TEXT DEFAULT '925',
  stock         INTEGER NOT NULL DEFAULT 1,
  tags          TEXT,                            -- comma separated
  status        TEXT NOT NULL DEFAULT 'draft',   -- draft | live | archived
  featured      INTEGER NOT NULL DEFAULT 0,
  ai_json       TEXT,                            -- raw AI suggestion kept for audit
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  published_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_products_status_cat ON products(status, category, published_at DESC);

CREATE TABLE IF NOT EXISTS product_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  key         TEXT NOT NULL,          -- R2 object key, or a path starting with "/" for bundled images
  alt         TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_images_product ON product_images(product_id, sort);

CREATE TABLE IF NOT EXISTS customers (
  id            TEXT PRIMARY KEY,
  phone         TEXT NOT NULL UNIQUE,  -- 10 digit Indian mobile
  name          TEXT,
  email         TEXT,
  city          TEXT,
  state         TEXT,
  pincode       TEXT,
  first_source  TEXT,                  -- utm_source of first order (instagram, facebook, google, whatsapp, direct)
  first_campaign TEXT,
  orders_count  INTEGER NOT NULL DEFAULT 0,
  total_spent   INTEGER NOT NULL DEFAULT 0,
  notes         TEXT,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  last_order_at INTEGER
);

CREATE TABLE IF NOT EXISTS orders (
  id              TEXT PRIMARY KEY,
  number          TEXT NOT NULL UNIQUE,      -- human friendly, e.g. MK-24A7
  access_key      TEXT NOT NULL,             -- secret for the customer's order page
  customer_id     TEXT REFERENCES customers(id),
  status          TEXT NOT NULL DEFAULT 'pending', -- pending | paid | cod_confirmed | packed | shipped | delivered | cancelled
  payment_method  TEXT NOT NULL,             -- prepaid | cod | whatsapp
  subtotal        INTEGER NOT NULL,
  shipping        INTEGER NOT NULL DEFAULT 0,
  total           INTEGER NOT NULL,
  advance         INTEGER NOT NULL DEFAULT 0, -- amount charged online for COD orders
  paid_amount     INTEGER NOT NULL DEFAULT 0,
  rzp_order_id    TEXT,
  rzp_payment_id  TEXT,
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL,
  email           TEXT,
  address1        TEXT NOT NULL,
  address2        TEXT,
  city            TEXT NOT NULL,
  state           TEXT NOT NULL,
  pincode         TEXT NOT NULL,
  notes           TEXT,
  utm_json        TEXT,
  fbp             TEXT,
  fbc             TEXT,
  client_ip       TEXT,
  user_agent      TEXT,
  capi_sent       INTEGER NOT NULL DEFAULT 0,
  tracking        TEXT,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_rzp ON orders(rzp_order_id);

CREATE TABLE IF NOT EXISTS order_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  TEXT,
  name        TEXT NOT NULL,
  price       INTEGER NOT NULL,
  qty         INTEGER NOT NULL,
  image       TEXT
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('silver_rate_per_g', '95'),        -- ₹ per gram, update daily from admin
  ('making_per_g', '18'),             -- ₹ per gram default making charge
  ('shipping_fee', '79'),             -- ₹
  ('free_shipping_above', '999'),     -- ₹
  ('cod_enabled', '1'),
  ('cod_advance', '199'),             -- ₹ collected online to confirm a COD order
  ('ai_model', 'auto');               -- auto (Llama 4 Scout, then Mistral) | llama (Llama 3.2, needs licence accepted in admin)
