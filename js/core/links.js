/** The id of a YouTube or YouTube Music link, or of a bare id. Null if there is none. */
export function videoId(text) {
  const s = String(text || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = /https?:\/\/\S+/i.exec(s) || (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(s) ? ['https://' + s] : null);
  if (!m) return null;
  let u;
  try { u = new URL(m[0]); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : /^youtube(-nocookie)?\.com$/.test(host) ? u.searchParams.get('v') || /^\/(?:embed|shorts|live|v)\/([\w-]{11})/.exec(u.pathname)?.[1] : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
