// Builds the /api/streams data from Twitch's Helix API.
// It logs in as an app (client credentials), so nobody has to sign in with Twitch.
// Results are cached, so every visitor shares one set of Twitch calls per refresh.

const GTA_V = '32982'; // Twitch's category id for Grand Theft Auto V
const RETRY_AFTER_FAILURE = 30_000; // during a Twitch outage, wait this long before asking again

export function createStreams({
  clientId,
  clientSecret,
  partners = [], // Twitch usernames, lowercase
  keyword = 'mirage', // a GTA V stream counts as Mirage when its title contains this
  ttl = 120_000, // how long one Twitch snapshot is reused
  maxPages = 30, // GTA V has thousands of streams; 30 pages of 100 covers them
  fetch = globalThis.fetch,
}) {
  const word = keyword.toLowerCase();
  let token = null;
  let tokenExpires = 0;
  let loggingIn = null;

  async function getToken() {
    if (token && Date.now() < tokenExpires) return token;
    // requests running side by side share one login
    loggingIn ??= (async () => {
      const r = await fetch('https://id.twitch.tv/oauth2/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
      });
      if (!r.ok) throw new Error(`Twitch login failed (${r.status}). Check TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET.`);
      const j = await r.json();
      token = j.access_token;
      tokenExpires = Date.now() + (j.expires_in - 300) * 1000; // renew 5 minutes early
      return token;
    })().finally(() => { loggingIn = null; });
    return loggingIn;
  }

  async function helix(endpoint, params, retried = false) {
    const url = new URL(`https://api.twitch.tv/helix/${endpoint}`);
    for (const [k, v] of params) url.searchParams.append(k, v);
    const r = await fetch(url, { headers: { 'Client-Id': clientId, Authorization: `Bearer ${await getToken()}` } });
    if (r.status === 401 && !retried) {
      token = null; // the token was revoked or expired early: get a new one and try once more
      return helix(endpoint, params, true);
    }
    if (!r.ok) throw new Error(`Twitch ${endpoint} request failed (${r.status})`);
    return r.json();
  }

  // Twitch accepts at most 100 names or ids per request
  const batches = list => Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => list.slice(i * 100, i * 100 + 100));

  // every live GTA V stream whose title mentions the keyword
  async function mirageStreams() {
    const found = [];
    let after;
    for (let page = 0; page < maxPages; page++) {
      const params = [['game_id', GTA_V], ['first', '100']];
      if (after) params.push(['after', after]);
      const { data, pagination } = await helix('streams', params);
      for (const s of data) if (s.title.toLowerCase().includes(word)) found.push(s);
      after = pagination?.cursor;
      if (!after || !data.length) break;
    }
    return found;
  }

  // partners who are live in GTA V right now (their title doesn't need the keyword)
  async function partnerStreams() {
    const live = new Map();
    for (const batch of batches(partners)) {
      const { data } = await helix('streams', batch.map(login => ['user_login', login]));
      for (const s of data) if (s.game_id === GTA_V) live.set(s.user_login, s);
    }
    return live;
  }

  // names, profile pictures and offline banners
  async function profiles(logins) {
    const out = new Map();
    for (const batch of batches(logins)) {
      const { data } = await helix('users', batch.map(login => ['login', login]));
      for (const u of data) out.set(u.login, u);
    }
    return out;
  }

  // the shape js/script.js expects for each streamer
  const card = (user, stream, featured) => ({
    login: user.login,
    name: user.display_name || user.login,
    live: !!stream,
    title: stream?.title || '',
    viewers: stream?.viewer_count || 0,
    thumb: stream?.thumbnail_url || '', // contains {width} and {height}; the page fills them in
    avatar: user.profile_image_url || '',
    offlineImage: user.offline_image_url || '',
    featured,
  });

  async function snapshot() {
    const [found, partnerLive] = await Promise.all([mirageStreams(), partners.length ? partnerStreams() : new Map()]);
    const people = await profiles([...new Set([...partners, ...found.map(s => s.user_login)])]);
    const byViewers = (a, b) => b.viewers - a.viewers || a.name.localeCompare(b.name);
    const partnerSet = new Set(partners);
    const foundByLogin = new Map(found.map(s => [s.user_login, s]));
    return {
      // live partners first, then the rest
      featured: partners
        .filter(login => people.has(login))
        .map(login => card(people.get(login), partnerLive.get(login) || foundByLogin.get(login), true))
        .sort((a, b) => b.live - a.live || byViewers(a, b)),
      live: found
        .filter(s => people.has(s.user_login))
        .map(s => card(people.get(s.user_login), s, partnerSet.has(s.user_login)))
        .sort(byViewers),
      updated: new Date().toISOString(),
    };
  }

  let cache = null;
  let cachedAt = 0;
  let failedAt = 0;
  let pending = null;

  return async function getStreams() {
    const now = Date.now();
    if (cache && now - cachedAt < ttl) return cache;
    // Twitch failed moments ago: serve the last good data (or fail fast) instead of asking again for every visitor
    if (now - failedAt < RETRY_AFTER_FAILURE) {
      if (cache) return cache;
      throw new Error('Twitch is unavailable; retrying shortly');
    }
    // visitors arriving while a refresh is running all wait for that same refresh
    pending ??= snapshot()
      .then(d => { cache = d; cachedAt = Date.now(); return d; })
      .catch(e => { failedAt = Date.now(); throw e; })
      .finally(() => { pending = null; });
    try {
      return await pending;
    } catch (e) {
      if (cache) return cache; // a refresh failed: keep serving the last good snapshot
      throw e;
    }
  };
}
