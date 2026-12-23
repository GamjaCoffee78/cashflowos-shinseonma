# READ THIS FIRST — two people share this repo

Okmaya is run by **two owners, each with their own Claude Code session and their
own Telegram bot**, working on this one repo at the same time. On 2026-09-19 the
two sessions silently did the same job twice and renamed each other's bot. This
file exists so that stops happening.

## The shared things (change these only on purpose)

| Shared | Detail |
| --- | --- |
| **Supabase** | **NOT shared — verified 2026-09-19.** (Correction 2026-09-20: this project is `qritrqnaojkhzcepgwpr`, inside the org `Seonma AI Org`, which Project Settings shows as having **1 member** — the owner. The note below calling it "the deputy's Supabase account" looks wrong; treat it as unverified.) This deployment reads a DIFFERENT Supabase project from `cashflowos-seonhwa`. Proof: her project `cfuybrmybakzelftumwu` holds 138 Instagram `content` rows and her app renders all 138, while this app's Content tab shows 0. Her only other project (`bjequzxigjuntameerzl`) has no tables, so this app's database lives in an account she cannot see. **Never assume a data change here is visible there, or the reverse.** |
| **This repo** | `GamjaCoffee78/cashflowos-shinseonma`. Both sessions push to `main`. |
| **Vercel crons** | Hobby allows **2 slots, once-per-day granularity**. Spending a slot is a shared decision. |

There are also **two deployments**: `cashflowos-shinseonma` (Okmaya, the current
one, team build) and `cashflowos-seonhwa` (the personal one). They have SEPARATE
databases — a data change in one is invisible in the other.

## Who owns what (as of 2026-09-19)

- **Seonhwa** — Instagram/content, and the morning-brief schedule.
- **Her husband** — the money side: real sales/bank figures, `scripts/import.mjs`,
  `scripts/purge-demo.mjs`, and the task-reminder cron.

Work inside your own area. Before changing something in the other person's area,
say so in your reply so the owner can decide — don't just do it.

## Decisions already made — don't silently reverse these

0a. **Money is reported from 2026-01-01** (`abang/config.ts` → `moneyFrom`;
   `MONEY_FROM` in Vercel overrides). The database still holds the full
   Sep-2024 history — the Dashboard, the Cash In / Cash Out tabs and the 08:15
   brief just window it, through the single `inMoneyWindow()` in
   `lib/records.ts`. Figures are therefore RM1,306,292.78 in / RM796,652.52 out
   / RM509,640.26 net, NOT the lifetime 3,006,300.83. Don't "fix" a tab back to
   all-time — change `moneyFrom` in one place instead. Only cash_in/cash_out are
   windowed; the funnel, leads, content and tasks are not.

0. **The dashboard shows the OWNER figures, Kitchen Service included**
   (`okmaya_owner_v5_fix`, not `okmaya_staff_v5_fix`). Cash in RM3,006,300.83,
   cash out RM1,870,728.82, net RM1,135,572.01 — which is the owner sheet's own
   NET PROFIT row. Kitchen Service (RM1,008,231.60) is marked "owner only —
   confidential" in the sheet, and the owner decided on 2026-09-19 that staff
   may see it in the app and in the 08:15 group brief. Don't strip it back out.
   Rows carry `meta.source = 'okmaya_owner_v5_fix'`; the earlier staff import is
   removed by `npm run purge:source -- okmaya_staff_v5_fix --yes`.
   Note the sheet's expenditure EXCLUDES the RM561,325.81 of partner
   distributions ("does not affect P&L"), so the app matches the sheet, not the
   bank.

1. **The morning brief runs at 08:15 Malaysia time** (`15 0 * * *` UTC in
   `vercel.json`). Chosen deliberately: it staggers this brief behind the 08:00
   content-ideas ping on the *other* deployment so the two don't land together.
   The branch `claude/relaxed-lovelace-79o5xp` moves it back to `0 1 * * *` (9am)
   — that part must not be merged as-is. Hobby's 1-hour cron window means the
   actual send time drifts; don't "fix" that by changing the schedule.
   Keep the reasoning HERE, never as a `"//"` key in `vercel.json` — Vercel
   rejects unknown top-level properties and every deploy fails with
   *"Invalid request: should NOT have additional property `//`"*. That broke
   deploys on 2026-09-19 twice.
2. **The bot persona is `🐱 Abang`**, matching the Telegram bot this app actually
   sends from: **AI Abang (@Alabang_bot)**, the husband's bot. It was briefly
   renamed to "Gamja" on 2026-09-19 and reverted the same day — Gamja
   (**@GamjaAI_bot**) is the *other* owner's bot and belongs to the separate
   `cashflowos-seonhwa` deployment, so signing this app's messages "Gamja" was
   wrong. Change the persona only with the owners' agreement; it appears in
   `app/api/cron-daily/route.ts`, `abang/config.ts`, `agents/registry.ts` and
   `lib/bot-actions.ts`.
3. **The demo/seed rows are already gone.** The database was wiped and reloaded on
   2026-09-19. `supabase/schema.sql` must not re-seed demo rows.
4. **Halal status tab (Hui Yee, 2026-10-27).** `/halal-status` tracks the latest
   JAKIM certificate expiry of 11 products (list in `lib/halal.ts`, rows are
   `category='halal'`). It adds two things to the 08:15 cron run, without
   changing its schedule or using the second cron slot: the MYeHALAL directory
   check (`lib/halal-check.ts`, also on 🔄 Sync now), and a 🕌 section in
   Hui Yee's private Today digest (Mondays: renewals due within 3 months; any
   day: what the check found). Nothing goes to the OMY group brief.
   Since 2026-10-29 the check also ADDS any Okmaya product it finds that isn't
   tracked (row `meta.discovered`, named from the English half of the directory
   name); `HALAL_IGNORED` in `lib/halal.ts` lists products the owner doesn't want.
5. **Website tab (2026-12-22).** `/website` shows okmayaofficial.com orders from
   Shopify (`lib/shopify.ts`, rows are `category='shopify_order'`). READ ONLY —
   never add a store write. It does not feed Cash In or the Dashboard totals
   (those come from the owner sheet), and it has no line in the 08:15 brief. The
   Ecomm tab DOES include it (see 6).
6. **Ecomm runs on live orders (owner's call, 2026-12-22).** From 2026-01-01
   `/ecomm-sales` adds up the orders behind the Shopee MY, Shopee SG, TikTok Shop
   and Website tabs, NOT the owner sheet; earlier years still use the sheet.
   Amounts are what the owner RECEIVES after charges (`lib/payouts.ts`: real
   payouts in `meta.net`, the rest estimated) and Shopee SG is converted at a
   fixed rate (`abang/config.ts` → `ecomm`), so Ecomm no longer matches Cash In. Cash In,
   Sellers and the Dashboard still follow the sheet.
7. **Costing tab (2026-12-22) opens with its own password, and its figures are never in git.**
   This repo is PUBLIC. Every cost, price and fee sits in one private `records`
   row (`category='costing'`); `meta.owners` lists who may save and set
   the password; anyone signed in who knows the password can look (owner's call,
   2026-12-23). The password is stored scrambled in `meta.lock`. Keep
   `'costing'` in `HEAVY_CATEGORIES` (`lib/records.ts`): that is what keeps it
   out of Abang's answers and the group brief, which pass along a row's whole `meta`.

## Rules for touching the database

- **Never blanket-delete `records`.** Delete by explicit id or exact title, the way
  `scripts/purge-demo.mjs` does. `scripts/reset-data.mjs` does NOT do this — it
  deletes every row (`id=gte.0`) in `records`, `agent_actions`, `agent_runs` and
  `bot_memory`. Running it destroys the other owner's work, so ask first.
- **Back up before any destructive change** and say where the backup is.
- **Out of date as of 2026-09-20.** This database now DOES hold content rows: the
  08:15 brief rendered `6,648,045 Views`, which `getFunnel()` derives only from
  `content` rows' `meta.views` in THIS database, and Abang's summary named the
  lunch box reel by title. Re-check before relying on the old claim that the 138
  `instagram_import` rows exist only in the other deployment.

## Before you push

Run `git fetch && git log --oneline main..origin/main`. If the other session moved
`main`, rebase — don't force-push, and don't touch branches you didn't create.
