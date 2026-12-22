/** Yalnızca tanınan video sitelerinin gömme adresi üretilir; başka adres bağlantı olarak kalır. */
export function embedUrl(url: string | null) {
  if (!url || !URL.canParse(url)) return null;
  const u = new URL(url), host = u.hostname.replace(/^www\./, "");
  const yt = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? u.searchParams.get("v") : null;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}`;
  const vimeo = host === "vimeo.com" ? u.pathname.match(/^\/(\d+)$/)?.[1] : null;
  return vimeo ? `https://player.vimeo.com/video/${vimeo}` : null;
}
