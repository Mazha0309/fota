# FOTA (Femboys On The Air) Rules v2.1

## 1. General

- Name: Femboys On The Air, abbreviated FOTA
- Call: `CQ FOTA`
- Nature: an informal, community-run activity, not affiliated with any official organization
- **Dress code is completely free, but a bit of flair is encouraged**: skirts, thigh-highs, JK, suits, and outdoor shells are all welcome. See Section 8 for bonus points
- No identity disclosure or photos required. All "vibe points" are self-reported on the honor system
- If someone asks what the F stands for: "Femboys — mostly Friendly"

## 2. Roles

| Role | Definition |
|---|---|
| Activator | Operator setting up a station and making contacts from within a FOTA site |
| Hunter | Operator who completes a contact with an activator. If also activating another FOTA site at the same time, the contact can be logged as Park-to-Park |
| Spotter | Anyone who posts or respots an activator's frequency and mode on the Spot board (any signed-in user, no contact required) |

## 3. Site Types and Reference Numbers

A FOTA site is an outdoor place open to the public, where radio operation is legal, and which is not indoors at home.

| Type | Code | Description |
|---|---|---|
| Park | `F-PARK` | Public green spaces and parks |
| Summit | `F-SUMMIT` | Elevation gain ≥ 150 m |
| Water | `F-WATER` | Within 25 m of a lake, river, sea, or shoreline |
| Street | `F-STREET` | Plazas, pedestrian streets, sidewalks |
| Balcony | `F-BALCONY` | Own balcony or rooftop; points halved |

- Reference format: `FOTA-<country code>-<number>`, e.g. `FOTA-CN-0001`
- Each site is registered once, with name, coordinates, and type
- If a site is registered more than once, the earliest entry stands
- Sites are registered and removed by admins only; reference numbers are globally unique
- The activator and all equipment must be within the site boundary; do not operate from private property

## 4. Eligible QSOs

A QSO counts only when:

1. Both operators use callsigns they legally hold under local regulations and exchange full callsigns;
2. Signal reports (RST) are exchanged;
3. The activator gives the FOTA reference of the site;
4. **Land repeaters are not allowed**: contacts via land repeaters earn no points (satellite contacts are allowed);
5. **Relays are prohibited**: no third party may relay callsigns, signal reports, or site references;
6. **Fully automated QSOs are prohibited**: each contact must be made directly by both operators; you cannot work yourself;
7. **Duplicate rule**: the same activator, hunter, site, band, mode, and UTC date counts only once.

**Optional vibe item (mutual, voluntary)**: exchange today's outfit main color (a color name or hex code works). If completed, that QSO earns +1 vibe point. If the other station declines, just say `no dress code`.

Any mode is welcome (SSB / CW / FM / FT8 / FT4, etc.) as long as local regulations and band plans are respected. FOTA is not a contest, so WARC bands are allowed.

**Example exchange (vibe edition):**

```
Activator: CQ FOTA, this is BG7XXX portable at FOTA-CN-0123, listening.
Hunter:    BG7XXX, this is BG1YYY, you're 59.
Activator: BG1YYY, you're 59. Today's main color?
Hunter:    Pink, with white trim. 73!
```

**Park-to-Park (P2P)**: if the hunter is also activating another FOTA site at the same time, a valid QSO with the activator can be logged as P2P. Tick P2P and enter your own site reference when logging the hunter QSO to earn +1 bonus point and count toward the P2P achievement. The two site references must differ.

## 5. Activation Rules

- A minimum of **10 valid QSOs** counts as one complete activation; fewer earn no points.
- One activation must take place within a **single UTC day** and at a **single site**; every QSO in the submitted log must share the same `QSO_DATE`, equal to the activation date.
- Multiple outings at the same site on the same UTC day are **combined**: merge them into one log. A user may submit only one activation per site per UTC day.
- Operation must take place within the site boundary; one operator may activate multiple sites in one day, each with its own 10 QSOs and separate submission.
- Portable power earns bonus points; mains power is allowed but earns no bonus.
- Antennas are unrestricted. **A homebrew antenna (clothes-drying rack included) earns +1 bonus**, provided it actually works.
- Completing an activation in **non-everyday attire** (skirt, thigh-highs, JK, etc., optional) earns **+2 vibe points**, on the honor system, no photo required.
- **A log is mandatory**: submit and upload it on the website. ADIF (`.adi/.adif`) and CSV (`.csv/.txt`) are accepted, max 1 MB per file. QSO count, deduplication and dates are taken from the website's log parser.
  - Required ADIF fields: `CALL`, `QSO_DATE` (UTC), `TIME_ON` (UTC), `BAND`, `MODE` (or `SUBMODE`)
  - Required CSV header columns: `CALL`, `QSO_DATE`, `TIME_ON`, `MODE`, and `BAND` or `FREQ` (MHz is mapped to a band automatically)
  - Duplicate QSOs (same call / mode / UTC date / band / park) are removed automatically; logs with future dates or your own callsign are rejected
- Logs must be submitted and uploaded **within 14 days** after the activation. Deleting an activation also revokes the hunter credits generated automatically from its log.
- Posting a spot or schedule on the Spot board in advance is recommended.

## 6. Hunter Rules

- Completing a valid QSO with an active FOTA station earns hunter points.
- The same activator, site, band, mode, and UTC date counts only once.
- Hunters do not need to report a site reference, but **sharing today's main color is welcome**.
- Hunters may optionally upload a log when logging a QSO (ADIF `.adi/.adif` / CSV / TXT, max 1 MB per file).
- **Auto credit from activator logs**: once an activator's log is parsed, QSOs whose callsigns match registered users automatically credit those hunters +1 point each (no color or P2P bonus). Hunters can later self-log color / P2P / a log file to upgrade that record; it is never double-counted.
- **Park-to-Park**: if the hunter is also activating another FOTA site, tick P2P and enter their own site reference for +1 bonus point on that QSO.

## 7. Spots and Schedules

- A spot defaults to **30 minutes** on the Spot board; you can choose 30 minutes / 1 hour / 2 hours / 4 hours when posting, and it expires automatically afterwards.
- Any signed-in user may spot or respot (extend by 30 minutes) any FOTA activator, even without having worked them. Short remarks like "59 in …" are welcome.
- Activators can mark their own spot QRT (take it down) at any time.
- **Scheduled activations** may be posted up to 60 days in advance (site, start time, expected duration, band, mode, comment); they disappear from the list once their end time has passed.

## 8. Points

| Item | Points |
|---|---|
| Complete an activation (≥10 QSOs) | 10 |
| Each valid QSO (both sides) | 1 |
| Main color exchanged during the QSO (optional, mutual) | +1 bonus |
| Park-to-Park (hunter is also activating another FOTA site) | +1 bonus |
| Non-everyday attire for the activation | +2 bonus |
| Activating a summit or water site | +5 bonus |
| Portable power throughout | +3 bonus |
| Homebrew antenna | +1 bonus |
| Balcony activation | Points above are halved |

## 9. Awards and Achievements

### FOTA Points Tiers

| Tier | Name | Community nickname | Requirement |
|---|---|---|---|
| Bronze | FOTA Bronze | Beginner Skirt | 50 points |
| Silver | FOTA Silver | Thigh-Highs | 200 points |
| Gold | FOTA Gold | Lace Trim | 500 points and ≥10 sites activated |
| Platinum | FOTA Platinum | Skirt Freedom | 1500 points, ≥30 sites activated, with ≥1 summit and ≥1 water site |

### Achievement Badges

Achievements are cumulative across all time (no yearly reset). Progress is shown under "Achievement Badges" on the dashboard.

| Badge | Requirement |
|---|---|
| Site check-in · Activator | Unique sites activated: 10 Park Stroller / 20 Thigh-High Explorer / 30 Summit Signal / 40 Lakeside Splash / 50 Skirt Freedom / 75 Legendary Ham |
| Site check-in · Hunter | Unique sites hunted: 10 Pileup Rookie / 20 Wave Hunter / 30 Site Regular / 40 Signal Catcher / 50 Airwave Gourmet / 75 Legendary Listener |
| Park-to-Park visits | P2P QSOs: 1 First Visit / 10 Visit Regular / 25 Visit Royalty |
| Rover runs | Unique sites activated in one UTC day: 5 Rover Kitten / 10 Rover Fox / 15 Rover Demon |
| Resident Regular | Activate the same site 20 times in total |

- FOTA also names an annual **FOTA Top Hunter** — the hunter with the most unique sites worked in the year (community honour).
- Official tier names are Bronze / Silver / Gold / Platinum; nicknames are community slang and are not printed on certificates (or only in a corner).

## 10. Special Events

- **Double Points Month**: every June, all QSO points ×2 (subject to community announcements).
- **Dress-up Day**: one day each year when the +2 non-everyday attire bonus doubles to +4 (still voluntary).
- **Best Dressed Award**: annual community vote with voluntary photo submissions; the winner earns the "Most Photogenic Ham of the Year" title.
- **Drenched Chicken Medal** (unofficial): complete 3 activations in the rain consecutively — pure bragging rights.

## 11. Code of Conduct

1. Follow local radio regulations. Do not operate from railways, airports, private property, military zones, or other prohibited areas.
2. Keep contacts polite and concise in the amateur radio tradition. Do not comment on others' callsigns, accents, gear, or outfits.
3. Logs must be truthful. No fabricated, relayed, or script-farmed contacts; violators forfeit their results.
4. **Black stockings don't ground — lay down a ground radial.**
5. Keep thigh-highs and coaxial cable separate.
6. A closet is not a site; don't set up a Yagi in there.

## 12. Miscellaneous

- The FOTA community reserves the right of final interpretation; revisions are announced in the community.
- Just for fun within the community; certificates are commemorative only.
