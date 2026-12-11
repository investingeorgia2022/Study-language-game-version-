# LinguaVision — Vercel-ზე და საკუთარ დომეინზე გაშვების სახელმძღვანელო

## 1. Supabase მიგრაციების გაშვება (0000 → 0016)

შენს არსებულ Supabase პროექტში უნდა იყოს გაშვებული `supabase/migrations/` საქაღალდეში არსებული **17-ვე ფაილი** რიგითობის ზუსტი დაცვით (`20260101000000` ... `20260101001600`):

- **ვარიანტი A (Supabase CLI):**
  ```bash
  supabase link --project-ref YOUR_PROJECT_ID
  supabase db push
  ```
- **ვარიანტი B (Supabase Dashboard → SQL Editor):**
  თუ ბაზაში უკვე გაშვებული გაქვს `0000`–`0014`, აუცილებლად გაუშვი ბოლო ორი ახალი მიგრაცია:
  1. `supabase/migrations/20260101001500_reading_circles_hardening.sql`
  2. `supabase/migrations/20260101001600_user_vocab_and_progress_sync.sql`
- ბოლოს გაუშვი `supabase/verification/02_post_migration_verify.sql` (read-only) და დარწმუნდი, რომ **38-ვე ცხრილი** ჩანს `rls_enabled = true`.

---

## 2. Vercel-ში პროექტის დამატება და Environment Variables

1. ატვირთე პროექტი GitHub/GitLab/Bitbucket რეპოზიტორიში და Vercel-ში აირჩიე **Add New → Project**.
2. Build კონფიგურაცია ავტომატურად აიღება `vercel.json`-დან (`VERCEL=1 npm run build`, Output: `.vercel/output`).
3. **Settings → Environment Variables**-ში (Production + Preview) დაამატე:

| ცვლადი | საიდან ავიღოთ | დანიშნულება |
|---|---|---|
| `SITE_URL` | `https://შენი-დომეინი.com` | Canonical URL, OpenGraph, `sitemap.xml`, `robots.txt` |
| `APP_URL` | `https://შენი-დომეინი.com` | სერვერული URL რეზოლუცია |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | კლიენტის Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API (`anon public`) | საჯარო Supabase გასაღები |
| `VITE_SUPABASE_PROJECT_ID` | Supabase Project Ref ID | პროექტის იდენტიფიკატორი |
| `SUPABASE_URL` | იგივე, რაც `VITE_SUPABASE_URL` | სერვერული Auth/DB |
| `SUPABASE_PUBLISHABLE_KEY` | იგივე, რაც `VITE_SUPABASE_PUBLISHABLE_KEY` | JWT ვერიფიკაცია |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API (`service_role`, მხოლოდ სერვერი!) | მისიების და პასპორტის სერვერული RPC |
| `GEMINI_API_KEY` | Google AI Studio API Key | AI მასწავლებელი, გაკვეთილები, თარგმანი, გამოთქმა |
| `AI_SETTINGS_ENCRYPTION_KEY` | 32+ ბაიტიანი შემთხვევითი სტრიქონი (`openssl rand -hex 32`) | მომხმარებლის API გასაღებების დაშიფვრა |
| `ADMIN_EMAILS` | შენი ელფოსტა (არასავალდებულო) | ადმინ-პარამეტრებზე წვდომა |

---

## 3. შენი დომეინის მიბმა Vercel-ზე (DNS)

1. Vercel → **Settings → Domains** → ჩაწერე `yourdomain.com` და `www.yourdomain.com`.
2. შენი დომეინის რეგისტრატორის DNS პანელში (GoDaddy, Namecheap, Cloudflare, Domenebi.ge და სხვ.) დაამატე Vercel-ის ნაჩვენები ჩანაწერები:
   - Root დომეინი (`@`): **Type `A`**, Value: `76.76.21.21`
   - `www` ქვედომეინი: **Type `CNAME`**, Value: `cname.vercel-dns.com`
3. (Cloudflare-ის შემთხვევაში, სანამ Vercel SSL სერტიფიკატს გასცემს, Proxy დააყენე *DNS Only / ნაცრისფერ ღრუბელზე*.)

---

## 4. Supabase Auth და Google OAuth დომეინის მორგება

1. Supabase → **Authentication → URL Configuration**:
   - **Site URL**: `https://შენი-დომეინი.com`
   - **Redirect URLs**: დაამატე:
     - `https://შენი-დომეინი.com/**`
     - `https://www.შენი-დომეინი.com/**`
2. თუ ჩართული გაქვს **Google Sign-In**:
   - Google Cloud Console → Credentials → შენი OAuth Client:
     - **Authorized JavaScript origins**: `https://შენი-დომეინი.com`
     - **Authorized redirect URIs**: `https://<YOUR_PROJECT_ID>.supabase.co/auth/v1/callback`

---

## 5. გაშვების შემდგომი შემოწმება

გაშვების შემდეგ გახსენი ბრაუზერში:
- `https://შენი-დომეინი.com/` — მთავარი გვერდი
- `https://შენი-დომეინი.com/robots.txt` — უნდა აჩვენოს `Sitemap: https://შენი-დომეინი.com/sitemap.xml`
- `https://შენი-დომეინი.com/sitemap.xml` — ყველა საჯარო როუტი შენი დომეინით
- `https://შენი-დომეინი.com/og-cover.jpg` — OpenGraph ქავერი სოციალური ქსელებისთვის
