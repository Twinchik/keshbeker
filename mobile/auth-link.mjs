export function parseNativeAuthLink(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'keshbeker:' || url.host !== 'auth' || url.username || url.password || url.hash) return null;
  if (!['', '/', '/recovery'].includes(url.pathname)) return null;
  const codes = url.searchParams.getAll('code');
  if (codes.length !== 1 || !/^[\w.~-]{1,512}$/.test(codes[0])) return null;
  return { code: codes[0], recovery: url.pathname === '/recovery' };
}
