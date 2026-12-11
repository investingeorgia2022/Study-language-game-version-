import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
export function publicArticleUrl(raw: string): URL {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host) || /(^|\.)(localhost|local|internal|test|invalid|example|onion)$/.test(host)) throw new Error('მიუთითე საჯარო HTTPS სტატიის მისამართი.');
  return url;
}
export const importArticle = createServerFn({ method: 'POST' }).inputValidator((d) => z.object({ url: z.string().max(2000) }).parse(d)).handler(async ({ data }) => {
  let url = publicArticleUrl(data.url);
  for (let i=0;i<4;i++) {
    const r = await fetch(url, { redirect: 'manual', headers: { accept: 'text/html' } });
    if (r.status>=300 && r.status<400) { const location = r.headers.get('location'); if (!location) break; url=publicArticleUrl(new URL(location,url).href); continue; }
    if (!r.ok || !r.headers.get('content-type')?.includes('text/html')) throw new Error('სტატია ვერ ჩაიტვირთა. შეგიძლია მისი ტექსტი ჩასვა.');
    const reader = r.body?.getReader(); if (!reader) throw new Error('სტატია ცარიელია.');
    const chunks: Uint8Array[]=[]; let size=0;
    while(true) { const part=await reader.read(); if(part.done) break; size+=part.value.byteLength; if(size>2_000_000) { await reader.cancel(); throw new Error('სტატია ძალიან დიდია.'); } chunks.push(part.value); }
    const bytes=new Uint8Array(size); let offset=0; for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
    return { html: new TextDecoder().decode(bytes) };
  }
  throw new Error('სტატიის გადამისამართება ვერ დასრულდა.');
});
