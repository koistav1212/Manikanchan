/* Workers AI image tagging. Returns a best-effort draft; never throws. */
export type Draft = { name: string; name_bn: string | null; category: string; tags: string[]; description: string; raw: string; model: string };

const MODELS = {
  llama: '@cf/meta/llama-3.2-11b-vision-instruct',          // needs the owner to accept Meta's licence (Settings)
  scout: '@cf/meta/llama-4-scout-17b-16e-instruct',
  mistral: '@cf/mistralai/mistral-small-3.1-24b-instruct',
};

function toBase64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const prompt = (cats: { slug: string; name: string }[]) => `You are cataloguing handmade silver jewellery for an Indian (West Bengal) jewellery shop.
Look at the photo and reply with ONLY a JSON object, no other text:
{"name": "short product name, max 6 words, e.g. 'Silver-Work Pola — Leaf Chain'",
 "category": one of ${[...cats.map((c) => `"${c.slug}" (${c.name}${HINTS[c.slug] ? ': ' + HINTS[c.slug] : ''})`), '"other"'].join(', ')},
 "tags": ["4 to 8 lowercase tags: type, motif, occasion, e.g. bridal, floral, everyday, gift, durga-puja"],
 "description": "two sentences for a shopper: what it is, the motif or work, when to wear or use it. Do not invent weight or price."}`;

const HINTS: Record<string, string> = {
  bangles: 'pola, shankha and other bangles, incl. red pola with silver work',
  'silver-jewellery': 'other silver jewellery: bracelets, anklets, toe rings, pendants',
  'idol-figures': 'silver deity figures and puja silver: idols, kalash, puja sets, utensils',
  'heritage-jewellery': 'traditional jewellery sets',
};

function guessCategory(text: string) {
  const t = text.toLowerCase();
  if (/\b(pola|bangle|bangles|kada|shakha|shankha|churi)\b/.test(t)) return 'bangles';
  if (/\b(ganesh|ganesha|lakshmi|laxmi|krishna|durga|idol|deity|statue|murti|kalash|puja|pooja|shiva|lingam|trishul|thali|diya|utensil)\b/.test(t)) return 'idol-figures';
  if (/\b(mangalsutra)\b/.test(t)) return 'mangalsutra';
  if (/\b(necklace|haar|choker)\b/.test(t)) return 'necklaces';
  if (/\b(earring|earrings|jhumka|studs?)\b/.test(t)) return 'earrings';
  if (/\b(ring|rings)\b/.test(t)) return 'rings';
  if (/\b(chain)\b/.test(t)) return 'chain';
  if (/\b(bracelet|anklet|payel|pendant)\b/.test(t)) return 'silver-jewellery';
  return 'other';
}

function parse(raw: string, model: string, cats: { slug: string; name: string }[] = []): Draft {
  const m = raw.match(/\{[\s\S]*\}/);
  let j: any = {};
  if (m) { try { j = JSON.parse(m[0]); } catch { /* fall through */ } }
  const desc = String(j.description || (m ? '' : raw)).trim().slice(0, 600);
  const slugs = cats.map((c) => c.slug);
  let category = slugs.includes(j.category) ? j.category : guessCategory(raw);
  if (!slugs.includes(category)) category = 'other';
  const tags = Array.isArray(j.tags) ? j.tags.map((x: unknown) => String(x).toLowerCase().trim().replace(/\s+/g, '-')).filter(Boolean).slice(0, 10) : [];
  const fallbackName: Record<string, string> = { bangles: 'Silver-Work Pola', 'idol-figures': 'Silver Idol', 'silver-jewellery': 'Silver Jewellery', necklaces: 'Silver Necklace', earrings: 'Silver Earrings', rings: 'Silver Ring', chain: 'Silver Chain', mangalsutra: 'Mangalsutra', 'heritage-jewellery': 'Heritage Jewellery Set', other: 'Silver Piece' };
  const name = String(j.name || fallbackName[category] || 'Silver Piece').replace(/["']/g, '').trim().slice(0, 80);
  if (!tags.includes(category)) tags.unshift(category);
  return { name, name_bn: null, category, tags, description: desc, raw: raw.slice(0, 2000), model };
}

export async function tagImage(ai: Ai | undefined, bytes: Uint8Array, preferred: string, cats: { slug: string; name: string }[] = []): Promise<Draft> {
  const empty = parse('', 'none', cats);
  const PROMPT = prompt(cats);
  if (!ai) return empty;
  const order = preferred === 'llama' ? ['llama', 'scout', 'mistral'] : ['scout', 'mistral'];
  const dataUrl = 'data:image/jpeg;base64,' + toBase64(bytes);
  for (const key of order) {
    try {
      const model = MODELS[key as keyof typeof MODELS];
      const r: any = key === 'llama'
        ? await (ai as any).run(model, { messages: [{ role: 'user', content: PROMPT }], image: [...bytes], max_tokens: 400 })
        : await (ai as any).run(model, { messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT }, { type: 'image_url', image_url: { url: dataUrl } }] }], max_tokens: 400 });
      const raw = typeof r?.response === 'string' ? r.response : r?.response ? JSON.stringify(r.response) : '';
      if (raw) { console.log('AI tagged with', key); return parse(raw, model, cats); }
    } catch (e) {
      console.warn('AI tagging failed with', key, (e as Error).message);
    }
  }
  return empty;
}

/** The Llama 3.2 vision model requires the account owner to accept Meta's licence once. Only called from an explicit button press by the owner. */
export async function acceptLlamaLicence(ai: Ai) {
  const r: any = await (ai as any).run(MODELS.llama, { prompt: 'agree' });
  return String(r?.response ?? '');
}
