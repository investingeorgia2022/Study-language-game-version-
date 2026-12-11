import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Link2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { importArticle } from '@/lib/article.functions';
import { useT } from '@/lib/i18n';
export function ArticleImport({ onImport }: { onImport: (text: string) => void }) {
  const t=useT(); const call=useServerFn(importArticle);
  const [url,setUrl]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  return <form className="mt-4" onSubmit={async(e)=>{e.preventDefault();setBusy(true);setError('');try{const r=await call({data:{url}});const doc=new DOMParser().parseFromString(r.html,'text/html');doc.querySelectorAll('script,style,nav,header,footer,aside,form,iframe').forEach(el=>el.remove());const root=doc.querySelector('article')??doc.querySelector('main')??doc.body;root.querySelectorAll('p,h1,h2,h3,li,br').forEach(el=>el.append('\n'));const text=root.textContent?.replace(/[ \t]+/g,' ').replace(/\n\s*\n/g,'\n\n').trim();if(!text)throw new Error(t('ტექსტი ვერ მოიძებნა'));onImport(text);}catch(e){setError(e instanceof Error?e.message:t('სტატია ვერ ჩაიტვირთა'));}finally{setBusy(false);}}}>
    <div className="flex gap-2"><Input type="url" aria-label={t('სტატიის მისამართი')} placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)} required className="min-w-0 flex-1"/><Button type="submit" variant="outline" size="icon" title={t('სტატიის შემოტანა')} aria-label={t('სტატიის შემოტანა')} disabled={busy}>{busy?<Loader2 className="animate-spin"/>:<Link2/>}</Button></div>{error&&<p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </form>;
}
