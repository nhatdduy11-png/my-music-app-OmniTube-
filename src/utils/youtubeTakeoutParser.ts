/**
 * Pure parser for Google Takeout YouTube `subscriptions.csv` exports as well as
 * plain-text lists of YouTube channel URLs or `@handle`s.
 * Enables 1-click real YouTube subscription imports with ZERO Google OAuth 403 blocks.
 */

export interface ParsedTakeoutSubscription {
  channelId: string;
  url: string;
  name: string;
  handle: string;
}

/**
 * Parses a single RFC-4180 CSV line while preserving commas inside quoted values
 * and unescaping doubled quotes (`""` -> `"`).
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/youtube\.com\/(@[a-zA-Z0-9._-]+)/i);
  if (match) return match[1];
  if (trimmed.startsWith('@')) return trimmed.replace(/\s+/g, '');
  return '';
}

function extractChannelId(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{10,})/i);
  if (urlMatch) return urlMatch[1];
  if (/^UC[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return '';
}

function makeFallbackChannelId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return slug ? `ch_${slug}` : '';
}

/**
 * Parses Google Takeout `subscriptions.csv` (EN or VI localized headers) or newline-separated
 * channel links / `@handles` into deduplicated subscription records.
 */
export function parseYouTubeSubscriptionsCsv(rawText: string): ParsedTakeoutSubscription[] {
  if (!rawText || !rawText.trim()) return [];

  // Strip UTF-8 BOM if present
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const seen = new Set<string>();
  const results: ParsedTakeoutSubscription[] = [];

  const pushUnique = (item: ParsedTakeoutSubscription) => {
    const key = (item.channelId || item.handle || item.name).toLowerCase();
    if (!key || !item.name || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };

  // Detect Google Takeout CSV header row (supports English & Vietnamese Takeout headers)
  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const isHeaderRow =
    firstCols.length >= 2 &&
    ((firstCols[0].includes('channel') && firstCols[0].includes('id')) ||
      (firstCols[0].includes('mã') && firstCols[0].includes('kênh')) ||
      firstCols.some((c) => c.includes('channel url') || c.includes('url kênh')));

  const startIdx = isHeaderRow ? 1 : 0;

  for (let i = startIdx; i < lines.length; i += 1) {
    const line = lines[i];

    // CSV format: Channel Id, Channel Url, Channel Title
    if (line.includes(',')) {
      const cols = parseCsvLine(line);
      const col0 = cols[0] || '';
      const col1 = cols[1] || '';
      const col2 = cols[2] || '';

      const cid = extractChannelId(col0) || extractChannelId(col1);
      const handle = normalizeHandle(col1) || normalizeHandle(col0);
      const name = col2 || handle || (cid && col1 && !col1.startsWith('http') ? col1 : '') || cid;
      const url = col1.startsWith('http')
        ? col1
        : cid
        ? `https://www.youtube.com/channel/${cid}`
        : handle
        ? `https://www.youtube.com/${handle}`
        : '';

      if (name) {
        pushUnique({
          channelId: cid || makeFallbackChannelId(handle || name),
          url,
          name,
          handle,
        });
      }
      continue;
    }

    // Plain URL or @handle line
    const cid = extractChannelId(line);
    const handle = normalizeHandle(line);
    if (cid || handle) {
      const name = handle || cid;
      const url = line.startsWith('http')
        ? line
        : cid
        ? `https://www.youtube.com/channel/${cid}`
        : `https://www.youtube.com/${handle}`;
      pushUnique({
        channelId: cid || makeFallbackChannelId(handle),
        url,
        name,
        handle,
      });
    }
  }

  return results;
}
