// Writes the streamer list to a file, for hosts that can't run server.mjs (like GitHub Pages).
// Usage: node server/build-streams.mjs <output file>
// Needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in the environment.

import { readFile, writeFile } from 'node:fs/promises';
import { createStreams } from './twitch.mjs';

const { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, STREAM_KEYWORD = 'mirage' } = process.env;
if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET) {
  console.error('TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET must be set.');
  process.exit(1);
}

const partners = JSON.parse(await readFile(new URL('./partners.json', import.meta.url), 'utf8'))
  .map(name => String(name).trim().toLowerCase())
  .filter(Boolean);

const getStreams = createStreams({
  clientId: TWITCH_CLIENT_ID,
  clientSecret: TWITCH_CLIENT_SECRET,
  partners,
  keyword: STREAM_KEYWORD,
});

const out = process.argv[2] || 'streams.json';
const data = await getStreams();
await writeFile(out, JSON.stringify(data));
console.log(`Wrote ${out}: ${data.featured.length} partners, ${data.live.length} live.`);
