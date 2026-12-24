# Future Nostalgia: website and admin

Two products that share one database.

| | What it is | Made in |
|---|---|---|
| **Website** | Public pages: home, services, work, journal, campaign pages, studio, start a project, legal | `dist/site` |
| **Admin** | Private: enquiries, leads, AI drafts to approve, orders, team plan, website content | `dist/admin` |
| **Preview** | Both with sample data. Needs no accounts. Open `dist/preview/index.html` through any local web server | `dist/preview` |

`node build.mjs` makes all three. It needs Node 20 or later and installs nothing.

## Put it live

1. **Supabase.** Create a project in a UK or EU region. Install its command-line tool, then run `supabase login`, `supabase link` and `supabase db push`.
2. **Sign-in.** In Supabase, open Authentication. Turn off public sign-ups, set the Site URL to your admin address, and invite your own email.
3. **Keys.** Copy `supabase/.env.example` to `supabase/.env`, fill it in and run `supabase secrets set --env-file supabase/.env`. Then run `supabase functions deploy`. Keep `.env` private.
   - Claude key: writes the AI drafts.
   - Resend key: sends email. Verify your domain there first.
   - `SITE_ORIGIN` and `APP_ORIGIN`: your exact web addresses, starting with https.
4. **config.json.** Add your Supabase URL, publishable key and website address. Nothing in this file is secret. The build stops if you paste a secret key by mistake.
5. **Admin hosting.** Put this folder in a private Git repository. In Netlify or Cloudflare Pages, make a site from it: build command `node build.mjs`, publish folder `dist/admin`. Use an address such as `admin.yourdomain.com`.
6. **Workspace ID.** Sign in to the admin, open Setup and copy the ID into `workspace` in config.json.
7. **Website hosting.** Make a second site from the same repository, publish folder `dist/site`, on your main domain. Create a build link (Netlify: build hook, Cloudflare: deploy hook), save it as `DEPLOY_HOOK_URL` and run the secrets command again. **Update website** in the admin uses it.
8. **Daily agents (optional).** Edit the two values in `supabase/schedule.sql` and run it in the SQL editor.
9. **Replies by email.** Forward replies to the `inbound-mail` function. The top of that file shows the format. Until then, paste replies into the lead.
10. **Bot check (optional).** Make a Cloudflare Turnstile widget. Put its site key in config.json and its secret in `supabase/.env`.

## Before you launch

- Send a real brief from the live website and check that it arrives, you are alerted, and the receipt comes through.
- Have the Privacy, Cookies and Terms pages checked by a qualified adviser. They carry a draft notice and stay out of search engines until you tick the box under Website, Legal pages.
- Add your own work. The Work section stays off the website until you publish something.
- Read the service pages. They make promises such as a reply within 2 working days.

## Rules built in

- A person approves every message to a lead. The agents only write drafts.
- Someone who sends a brief can be answered. They get marketing only if they ticked the box.
- The website receives only published items and public settings. Visitors cannot read the database.
- A client project needs the client's permission ticked before it can be published.
- The form allows 5 briefs an hour from one connection and 200 a day in total.

## Checks

```
npm install
npm test                 # agents, database access rules, pages
npm run test:functions   # server functions, with stand-ins for Claude, Resend and Turnstile
npm run test:pages       # website and admin in a real browser (needs Playwright)
```

Starting copy: `src/site/content.mjs`. Page layouts: `src/site/render.mjs`. Admin additions: `src/admin/studio.js`.
