// Looks up BPM and key candidates for a song from open public sources (no keys):
//  - Deezer track details (bpm), and
//  - AcousticBrainz automatic analysis (bpm + key), found through MusicBrainz.
// Returns every candidate with its source. The app shows them and the user decides; nothing is written here.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, content-type, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function getJson(url: string, ms = 6000): Promise<any> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": "RehearsalNotebook/1.0 (song metadata)", Accept: "application/json" }, signal: ctl.signal });
    return r.ok ? await r.json() : null;
  } catch (_) { return null; } finally { clearTimeout(t); }
}
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f"]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/ - .*$/, "").replace(/[^a-z0-9]+/g, " ").trim();
const NOTE: Record<string, string> = { "A": "A", "A#": "A#", "B": "B", "C": "C", "C#": "C#", "D": "D", "D#": "D#", "E": "E", "F": "F", "F#": "F#", "G": "G", "G#": "G#" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  let b: { title?: string; artist?: string } = {};
  try { b = await req.json(); } catch (_) { /* empty */ }
  const title = clean(b.title, 100), artist = clean(b.artist, 80);
  if (title.length < 1) return J({ ok: false, error: "title" }, 400);
  const bpm: { v: number; src: string }[] = [];
  const key: { v: string; src: string; conf: number }[] = [];
  const nt = norm(title);

  // 1) Deezer: search, then read the bpm of the best-matching track
  try {
    const q = artist ? `artist:"${artist}" track:"${title}"` : `track:"${title}"`;
    const d = await getJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=8`);
    const hit = (d?.data || []).find((t: any) => norm(String(t?.title || "")) === nt) || null;
    if (hit?.id) {
      const t = await getJson(`https://api.deezer.com/track/${hit.id}`);
      const v = Math.round(Number(t?.bpm) || 0);
      if (v >= 40 && v <= 260) bpm.push({ v, src: "Deezer" });
    }
  } catch (_) { /* skip */ }

  // 2) MusicBrainz -> AcousticBrainz (automatic analysis; frozen dataset, covers only part of the songs)
  try {
    const mq = artist ? `recording:"${title}" AND artist:"${artist}"` : `recording:"${title}"`;
    const m = await getJson(`https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(mq)}&fmt=json&limit=6`);
    const ids: string[] = (m?.recordings || []).filter((r: any) => norm(String(r?.title || "")) === nt).map((r: any) => String(r.id)).slice(0, 4);
    for (const id of ids) {
      const ll = await getJson(`https://acousticbrainz.org/api/v1/${id}/low-level?n=0`, 8000);
      const bp = Math.round(Number(ll?.rhythm?.bpm) || 0);
      if (bp >= 40 && bp <= 260) bpm.push({ v: bp, src: "AcousticBrainz" });
      const k = String(ll?.tonal?.key_key || ""), sc = String(ll?.tonal?.key_scale || ""), st = Number(ll?.tonal?.key_strength) || 0;
      if (NOTE[k] && (sc === "major" || sc === "minor")) key.push({ v: NOTE[k] + (sc === "minor" ? "m" : ""), src: "AcousticBrainz", conf: Math.round(st * 100) });
      if (bpm.length + key.length >= 6) break;
    }
  } catch (_) { /* skip */ }

  if (!bpm.length && !key.length) return J({ ok: false, error: "notfound" }, 404);
  return J({ ok: true, bpm, key });
});
