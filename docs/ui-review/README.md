# UI review and redesign (22 Dec 2026)

**Status: the redesign in section 2 is built.** Decisions used: the name "Ankita Designs" everywhere, magenta `#C2185B` as the only main colour, Plus Jakarta Sans, and an always-dark live room.

`screenshots/` (kept out of git because of its size; re-create it with the script below) shows the finished screens, named `<screen>_<mobile|desktop>_<light|dark>.png` (390x844 and 1440x900). They use made-up local test data. Section 1 describes the UI *before* the redesign, so its file names refer to screenshots that were replaced.

## Checking the UI again
Start the site against a **local** backend, then from the repo root:

- `node docs/ui-review/shoot.mjs <output folder> http://localhost:3006` screenshots every screen and lists problems: sideways scrolling, cut-off text, low contrast, small tap targets, unnamed buttons, broken images, failed API calls and console errors.
- `SIZES=small,mobile,tablet,laptop,desktop,wide` adds sizes (360 to 1920 px), `ONLY=home,vendor*` limits the screens, and `FAIL=http://localhost:8055` makes that API fail so you can see the error states.
- Signed-in screens need a local database with the user ids listed at the top of the script.

## Where things live
| Need | File in `frontend/` |
|---|---|
| Colours, sizes, both themes | `app/globals.css`, `tailwind.config.ts` |
| Buttons, cards, status labels, empty and loading states | `components/ui/` |
| Shopper page frame | `components/layout/shopper-shell.tsx` |
| Vendor and admin page frame | `components/layout/role-shell.tsx` |
| Vendor pages, admin pages | `components/dashboard/vendor-pages.tsx`, `admin-pages.tsx` |

---

## 1. Quick review (before the redesign)

### What's good
- The building blocks are real: an end-to-end flow (feed → exhibition → live room → cart → checkout → orders), LiveKit video, OTP and Google login, bargaining, vendor onboarding and an admin console.
- Prices are calculated on the server at checkout (`order_service.py`), so a client can't change what it pays.
- There is a theme system (`ThemeProvider`, a script that applies the theme before first paint, CSS tokens) and it persists the choice. `tsc --noEmit` passes.
- The warm cream + magenta + gold palette suits the brand (sarees, jewellery, festive goods). Keep that direction.

### What's hurting the UI (ranked)

| # | Problem | Where you see it |
|---|---|---|
| 1 | **There is no single app shell.** Home, Explore, Profile and the vendor page use a 3-column social layout with a top bar. Exhibitions, Cart, Checkout and Settings have no header and no nav. Auth pages get floating **Back** and **Menu** pills. The live room is a different design again. | `07-exhibitions`, `11-cart`, `17-settings` vs `01-home` |
| 2 | **The floating Back and Menu buttons overlap content.** On Checkout, Back covers "Sign in before payment" and Menu covers the payment note. On the vendor page, Back sits on top of the sidebar. The exhibition page has its own "Back to exhibitions" button *plus* the global Back. | `12-checkout_desktop_*`, `18-vendor-public_desktop_*`, `08-exhibition-detail_desktop_*` |
| 3 | **There are three different mobile bottom navs:** Home/Explore/**Cart FAB**/Orders/Profile; Home/**Exhibitions**/Orders/Cart/**Settings**; and Home/Explore/Orders/Cart/Profile. | `01-home_mobile`, `07-exhibitions_mobile`, `12-checkout_mobile` |
| 4 | **The typography falls back to Arial.** The font stack is SF Pro only, which exists on Apple devices. Windows and Android users (most Indian shoppers) get Arial at weight 800–900, which looks crude and heavy. Pages also disagree on weights: Checkout and Settings are light, the feed is ultra-bold. | Every screenshot on this machine |
| 5 | **The brand isn't consistent.** The logo reads "AD · Social Shopping" on Home but "AE · Live Shopping \| Chat \| Order" on Login (left over from ExpoVerse). Three colours compete for "primary": magenta (nav, Enter Exhibition), coral gradient (Login, Register, Settings Login) and gold (theme toggle). | `03-login` vs `01-home`, `17-settings` |
| 6 | **Developer and test copy is visible to shoppers:** "1 available exhibitions from real backend data", "Payment integration pending", "JUST FOR TESTING", "LIVE100 −₹0" on an empty cart, and "Verified small business / Verified stall" badges on a vendor that *wasn't found*. | `07`, `11`, `12`, `18` |
| 7 | **Controls are duplicated.** Login has Customer login / Vendor login / Customer mobile OTP as three equal buttons. Register has a `user / vendor` segmented toggle *and* Customer signup / Vendor signup buttons. Exhibitions has status chips *and* an "All status" dropdown. | `03-login`, `05-register`, `07-exhibitions` |
| 8 | **Empty, loading and error states are weak.** The right rail says "Shopping is happening now" next to 0 stalls and 0 drops. "Live sellers" is an empty card with no text. The exhibition detail page sat on skeletons for 7+ s with no timeout. The live room for a missing stall still offers Add cart / Buy now and shows "Could not refresh chat. Retrying…" forever. | `01-home`, `08`, `10-live-room` |
| 9 | **Dark-mode bugs.** In the live room the active "Chat" tab is near-invisible in dark mode. The disabled "Make Payment" button uses dark text on muted magenta. `ProtectedRoute`'s loading screen is hard-coded `bg-[#F7F4EF]`, with no `dark:` variant, which breaks the AGENTS.md rule. | `10-live-room_desktop_dark`, `12-checkout_desktop_dark` |
| 10 | **Small polish issues.** Button icons wrap under the label ("Continue →", "Send sign in OTP"). The OTP placeholder `+91 98765 43210` is dark enough to look pre-filled. The category chip row is cut off with no fade. The first-run tutorial card overlaps the sidebar and points at nothing. | `03-login`, `04-login-otp`, `02-explore`, `01-home_desktop_light` |

### Code-side causes
- **Five parallel component kits:** `components/ui/app-primitives.tsx`, `components/marketplace/marketplace-ui.tsx`, `components/ui/premium.tsx`, `components/ui/aceternity.tsx`, plus local copies inside `role-pages.tsx`. Between them there are 5 empty states (`AppEmptyState`, `EmptyState`, `EmptyStateCard`, `VendorEmptyState`, `AdminEmptyState`), 3 status badges, 3 section headers, 3 product cards and 2 `DashboardStatCard`s. That duplication is why the screens drift apart.
- **`components/dashboard/role-pages.tsx` is 5,349 lines** and holds every vendor and admin page. `live-room.tsx` is 1,573 lines.
- **1,291 hard-coded `[#hex]` colours in TSX**, against 792 `dark:` classes. Theme bugs will keep coming until those become tokens.
- **Ten effect components are never imported:** aurora, beams, ripple, bento, card-spotlight, floating-dock, infinite-moving-cards, moving-border, spotlight, text-generate. `three`, `@react-three/*` and `canvas-reveal-effect` are only reachable through unused code. Both `framer-motion` and `motion` are installed.
- `lib/cart-store.ts` still has stubbed demo methods (`login`, `register`, `createExhibition` and others that throw "Use backend…").
- **Repo hygiene:** `backend/.deps/` (1,312 vendored files), `.piptmp/`, a `.zip` and `*.log` files are committed. The README still lists `admin123` / `vendor123` seed passwords. Make sure those accounts don't exist on the Render DB.

---

## 2. UI plan

The goal is one design language, one shell per audience, and every screen working in both themes at 390, 768 and 1440 px.

### Phase 0: Decide (½ day, needs your call)
1. **Name and logo.** Use "Ankita Designs" everywhere and drop "AE" and "ExpoVerse".
2. **One primary colour.** Recommended: magenta `#C2185B` for actions and active nav, gold for accents and badges only, and red `--live` only for LIVE. Coral is retired.
3. **A real web font**, loaded with `next/font` so everyone sees the same thing. Suggested: *Plus Jakarta Sans* or *Manrope* for UI, optionally a serif such as *Fraunces* for big display headings to fit the boutique feel.
4. **Live room theme.** Keep it always-dark (like Instagram or TikTok live) and record that as a deliberate exception to the AGENTS.md rule, or make it follow the theme. Recommended: always-dark.

### Phase 1: Foundations (2–3 days)
- **Tokens:** finish `globals.css` with a type scale (display, h1–h3, body, caption), a 4/8 px spacing scale and two radii (card 20, control 12). Add Tailwind aliases so pages use `bg-card`, `text-muted-foreground` and `bg-primary` instead of hex values.
- **One kit in `components/ui/`:** Button (primary, secondary, ghost, destructive; with loading and disabled), Input, Textarea, Select, SegmentedControl, Chip, Badge/StatusPill (icon + text, never colour alone), Card, SectionHeader, StatCard, EmptyState, ErrorState, Skeleton, ProductCard, VendorCard, ExhibitionCard, Sheet/Dialog.
- **Delete** the unused effect components and the `three` / `@react-three` / `motion` dependencies. Merge `premium.tsx`, `marketplace-ui.tsx` and the useful parts of `app-primitives.tsx` into the kit.
- **Codemod the hex colours** to tokens, one folder at a time.

### Phase 2: Shells (2 days)
| Shell | Used by | Layout |
|---|---|---|
| **Shopper** | `/`, `/explore`, `/exhibitions`, `/exhibition/[id]`, `/v/*`, `/p/*`, `/product/*`, `/cart`, `/checkout`, `/orders`, `/profile`, `/settings` | Desktop: top bar (logo, search, theme, cart, account) + left nav. The right "discovery rail" is only on feed pages. Mobile: top bar + **one** bottom nav (Home · Explore · Events · Cart · Profile). Back sits in the page header, not floating. |
| **Auth** | `/login`, `/login/otp`, `/register*` | A centred card with the logo above and a "← Back to shop" text link. No floating Menu. |
| **Live** | `/live/[stallId]` | Full-bleed video with an overlay header and a right rail (desktop) or bottom sheet (mobile). Always dark. |
| **Workspace** | `/vendor/*`, `/admin/*` | Persistent sidebar, page title bar and content area. Split `role-pages.tsx` into one file per page as part of this. |

Then remove `GlobalBackButton` and `GlobalSidebar` from `app/layout.tsx`.

### Phase 3: Screens (4–6 days, in this order)
1. **Login / Register.** Use one segmented control, *Customer | Seller*, with email+password or phone OTP underneath. Put Google login at the top for customers. Remove the duplicate signup buttons. Keep the icon inline with the button label.
2. **Home feed.** Stories row → posts. When there are no posts, show "Upcoming events" and "Popular vendors" instead of a single empty card. The right rail should hide counts that are 0 and change its copy when nothing is live.
3. **Exhibitions list and detail.** Use one filter (chips) and drop the dropdown. Put the search in the shopper top bar. Cards show banner, dates, live/scheduled badge and vendor count. The detail page gets one back control and loading → error/retry after ~8 s.
4. **Live room.** If the stall is missing, show a full-screen "This stall isn't live" with a link to the exhibition, and no buy buttons. The chat input reads "Sign in to chat" and opens login. Fix the dark tab contrast. Give the pinned product card a real image placeholder.
5. **Cart / Checkout.** Use the shopper shell. Show a step indicator (Address → Payment → Review). Hide the coupon row until a coupon applies. Replace "Payment integration pending" with the actual options, or with "Cash on delivery" until a gateway exists. When logged out, show only the sign-in card, not the disabled form.
6. **Profile / Settings.** Merge them: Profile has tabs for Orders, Saved vendors and Settings, and the theme toggle uses the primary colour.
7. **Vendor public page.** Show the verification badges only when the vendor is verified, and a proper 404 when they're not found.
8. **Vendor and Admin dashboards.** Move them to the Workspace shell, using the shared StatCard, table, EmptyState and Badge. I need a login to screenshot these, see below.

### Phase 4: States and copy (1 day)
- Remove every dev or test string. A grep list for the strings named in §1 #6 is a good start.
- Every data view gets loading (skeleton), empty (icon + one line + action), error (message + Retry) and timeout states.
- Delete or rename the "test 1" exhibition on the live DB before demos.

### Phase 5: QA (ongoing)
- Re-run `shoot.mjs` after each phase and compare against these baselines.
- Check every page at 390, 768 and 1440 in light and dark, plus keyboard focus rings and the 4.5:1 contrast ratio on all text, including disabled buttons.

**Rough total:** about 2–3 weeks for one developer. Phases 1 and 2 bring the biggest visible improvement per hour.
