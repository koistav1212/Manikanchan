-- Categories are managed in the admin. A category appears in the store menu,
-- mega menu and home-page category strip as soon as it has one live product.
CREATE TABLE IF NOT EXISTS categories (
  slug       TEXT PRIMARY KEY,               -- used in /collections/<slug>
  name       TEXT NOT NULL,
  name_bn    TEXT,
  blurb      TEXT,
  blurb_bn   TEXT,
  image      TEXT,                           -- optional cover (KV key or /path); else the newest featured product photo
  sort       INTEGER NOT NULL DEFAULT 100,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT OR IGNORE INTO categories (slug, name, name_bn, blurb, blurb_bn, image, sort) VALUES
  ('pola', 'Silver-Work Pola', 'রুপোর কাজ পলা', 'Red pola with hand-set silver, made in our workshop.', 'হাতে বসানো রুপোর কাজের লাল পলা, আমাদের কারখানায় তৈরি।', '/img/seed/pola-7.jpg', 10),
  ('puja', 'Puja Silver', 'পুজোর রুপো', 'Kalash, Shiva sets and puja utensils in pure silver.', 'খাঁটি রুপোর ঘট, শিব সেট ও পুজোর বাসন।', '/img/seed/puja-4.jpg', 20),
  ('idols', 'Silver Idols', 'রুপোর মূর্তি', 'Lakshmi, Ganesh and more for your thakur ghor.', 'ঠাকুরঘরের জন্য লক্ষ্মী, গণেশ ও আরও অনেক।', '/img/seed/puja-2.jpg', 30),
  ('bracelets', 'Bracelets', 'ব্রেসলেট', '925 silver bracelets for gifting and daily wear.', 'উপহার ও রোজ পরার ৯২৫ রুপোর ব্রেসলেট।', '/img/seed/bracelet-13.jpg', 40);
