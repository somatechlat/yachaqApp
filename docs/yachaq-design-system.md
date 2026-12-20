# Yachaq — Design System

**Standard: sober, precise, 2026.** Premium software, not a demo. Restraint over
decoration. Every element must have a reason to exist.

This document is binding for every screen. Where it disagrees with a habit or a
component library default, this document wins.

---

## 0. Creative direction — the signature moves

Simple, but unmistakable. These eight moves are what make the app recognisable at a
glance. Use them; do not add more decoration on top of them.

1. **The hairline grid.** Thin vertical rules at 25% / 50% / 75% running through the
   hero and onboarding screens at 8% opacity — straight from yachaq.ai's hero. They
   turn a plain background into an engineered surface. Nothing else does this.
2. **Cropped display type.** Hero words are set in Geist 900 uppercase at ~44dp with
   −1.8 tracking, and are allowed to run to the very edge of the gutter and be
   cropped by the screen edge. Big type behaving confidently is the identity.
3. **The single orange thread.** Each screen carries exactly one accent element —
   a rule, a numeral, an active dot, a progress line. One. It is what the eye lands
   on, and it makes the restraint read as deliberate rather than plain.
4. **Numerals as art.** Where the product shows a count (chats, files, sources,
   devices), the number is set in Geist 900 brand orange with tight tracking and the
   label underneath in 11px uppercase tertiary. Borrowed from yachaq.ai's stat row.
   Data becomes the visual interest.
5. **The indent block.** Body copy that matters is set with `padding-left: 16dp` and
   a 1dp hairline on its left edge. A quiet editorial device, used sparingly.
6. **Card fill on press.** The one interaction people will remember: the card turns
   solid orange and its text goes white. Reserve it — no other element may fill.
7. **Wordmark, not icon, in chrome.** The header uses the type lockup
   `YACHAQ` in ink + `.AI` in orange. Never a generic app icon in the nav bar.
8. **Quiet motion.** Everything animates on `cubic-bezier(0.2, 0, 0, 1)` and nothing
   lasts more than 320ms. The screen settles; it never performs.

What we deliberately do **not** do: gradients on cards, glassmorphism, drop shadows
bigger than 8dp, coloured glows, emoji, illustration for its own sake, more than two
display headings per screen, or orange used as a background for ordinary content.

---

## 1. Principles

1. **One accent, used sparingly.** Orange is a signal, not a theme. If everything is
   orange, nothing is. Target: accent covers under ~8% of any screen's pixels.
2. **Structure before ornament.** Alignment, spacing and type carry the hierarchy.
   Decoration is the last resort, not the first.
3. **Calm surfaces.** No gradients on cards. No drop shadows larger than 8dp. No
   glassmorphism. No glow. Depth comes from hairlines and value, not blur.
4. **Density with air.** Information-dense where the user works (settings, files),
   spacious where the user reads (onboarding, empty states).
5. **Motion is functional.** It explains what changed. If an animation does not
   answer "where did that come from?", cut it.
6. **Native conventions.** Respect safe areas, platform back gestures, large titles,
   haptics and Dynamic Type. It should feel at home on iOS and Android.

---

## 2. Colour

Full tokens: `BRANDING.md`. The rules here govern *use*.

### Light
| Role | Value |
| --- | --- |
| Canvas | `#FFFFFF` |
| Surface raised | `#FAFAFA` |
| Surface card | `#F5F5F5` |
| Hairline | `rgba(0,0,0,0.08)` |
| Text primary | `#050505` |
| Text secondary | `#666666` |
| Text tertiary | `#8A8A8A` |
| Accent | `#FF4D00` |
| On-accent | `#FFFFFF` |

### Dark
| Role | Value |
| --- | --- |
| Canvas | `#050505` |
| Surface raised | `#0E0E0E` |
| Surface card | `rgba(255,255,255,0.03)` |
| Hairline | `rgba(255,255,255,0.08)` |
| Text primary | `#FFFFFF` |
| Text secondary | `rgba(255,255,255,0.62)` |
| Text tertiary | `rgba(255,255,255,0.38)` |
| Accent | `#FF4D00` |
| On-accent | `#FFFFFF` |

### Semantic
| Role | Light | Dark |
| --- | --- | --- |
| Success | `#1F7A4D` | `#4ADE80` |
| Warning | `#A15C00` | `#FBBF24` |
| Danger | `#C02626` | `#F87171` |
| Info | `#1F5FA8` | `#7AB0FF` |

Rules:
- Accent is never used for large fills except the one hero panel and primary CTAs.
- Semantic colour never carries meaning alone — always pair with an icon and text.
- All text meets **WCAG AA** (4.5:1 body, 3:1 large). Verified, not assumed.
- Pressed states darken ~6% lightness; disabled is 38% opacity of the content colour,
  never a different hue.

---

## 3. Typography

Geist (display) · Inter (UI/body) · JetBrains Mono (code). Loaded per `BRANDING.md`.
Base unit: `dp` at a 360dp-wide reference.

| Style | Family / weight | Size | Line | Tracking | Case |
| --- | --- | --- | --- | --- | --- |
| Display XL | Geist 900 | 44 | 42 | −1.8 | UPPER |
| Display L | Geist 900 | 32 | 31 | −1.2 | UPPER |
| Title 1 | Geist 700 | 24 | 30 | −0.5 | UPPER |
| Title 2 | Inter 800 | 19 | 25 | −0.3 | UPPER |
| Headline | Inter 700 | 16 | 22 | −0.2 | as written |
| Body | Inter 400 | 15 | 23 | 0 | as written |
| Body strong | Inter 600 | 15 | 23 | 0 | as written |
| Callout | Inter 400 | 13 | 18 | 0 | as written |
| Label | Inter 800 | 11 | 14 | **+1.8** | UPPER |
| Caption | Inter 500 | 11 | 15 | +0.2 | as written |
| Code | JetBrains Mono 400 | 13 | 20 | 0 | as written |
| Code strong | JetBrains Mono 700 | 13 | 20 | 0 | as written |

Rules:
- **Only two display headings per screen.** More means the hierarchy failed.
- Labels (11px / +1.8 tracking / uppercase) are the signature. Use them for section
  eyebrows, field labels and metadata — never for sentences.
- Never centre body copy. Centring is for hero and empty-state text only.
- Tabular figures for any number that changes in place (token counts, sizes, times).
- All type supports Dynamic Type to 120% without clipping or overlap.

---

## 4. Space, shape, elevation

**Spacing scale (dp):** `3 · 6 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56 · 72`
Nothing off-scale. Screen gutters: **20dp**. Section gaps: 32dp.

**Radius:** hairline dividers `0` · inputs `10` · cards `16` · large cards/hero `20` ·
pills & buttons `999`.

**Borders:** always **0.5–1dp hairline** at the hairline token. Never a 2dp border.

**Elevation** (light only; dark uses borders and value):
| Level | Use | Shadow |
| --- | --- | --- |
| 0 | Flat sections, dividers | none |
| 1 | Cards at rest | `0 1dp 2dp rgba(0,0,0,0.04)` |
| 2 | Modals, sheets, sticky bars | `0 4dp 12dp rgba(0,0,0,0.08)` |
| 3 | FAB, transient overlays | `0 8dp 24dp rgba(0,0,0,0.12)` |

Nothing above level 3. No coloured shadows, no glows.

---

## 5. Components

### Button
Heights: primary/secondary **48dp**, compact **36dp**, all pill radius. Padding
24dp horizontal on primary. Label uses the 11px Label style (uppercase, +1.8).

| Variant | Rest | Pressed | Disabled |
| --- | --- | --- | --- |
| Primary | `accent` fill, on-accent text | `accent` 88% | 38% opacity |
| Secondary | transparent, 1dp hairline border, primary text | hairline fills 6% | 38% |
| Ghost | transparent, accent text | accent 12% tint | 38% |
| Danger | transparent, semantic-danger text + border | danger 10% tint | 38% |

Press: scale `0.98`, 90ms. Minimum touch target 44×44dp always.

### Card (`cardBrand` — the signature element)
Surface card fill, 1dp hairline, radius 16, padding 20. Internal hierarchy: optional
label eyebrow → title → body → trailing affordance.

**Interaction is the brand moment:** on press the fill becomes `accent`, the hairline
disappears, and every child (title, body, label) turns `on-accent`. 220ms,
`cubic-bezier(0.2, 0, 0, 1)`. On release, 260ms ease-out back to rest. Nothing else
in the app uses this fill behaviour — it is reserved.

### Input
48dp tall, radius 10, hairline border, 14dp horizontal padding. Focus: 1dp accent
border + 2dp accent ring at 18% opacity. Error: semantic-danger border + 12dp
helper text. Label sits above the field as a Label style, 8dp gap. Never use
placeholder text as the only label.

Secret fields render the server placeholder (`************` / `****PSWD****` / `***`)
and round-trip it unchanged. Never reveal a stored value.

### List row / settings row
56dp standard, 44dp dense. Leading icon 20dp in tertiary colour. Trailing: value +
chevron, or a switch. Dividers inset 20dp from the leading edge, hairline. Section
headers use the Label style with 24dp above / 10dp below.

### Toggle / switch
Track 44×26dp, thumb 22dp with level-1 shadow. On = accent. Animation 180ms.

### Badge / pill
24dp tall, radius 999, 10dp horizontal padding, Label style at 10px. Use tints
(semantic at 12% fill + full-strength text), never solid loud fills.

### Chat message
User: accent-tinted bubble, right-aligned, radius 18 with 4dp tail corner.
Agent: surface card, left-aligned, same radius. Max bubble width 82%.
Streaming shows a 3-dot pulse in tertiary colour, never a spinner.
Code blocks use JetBrains Mono in a raised surface with a copy affordance.

### Empty / loading / error states
- **Empty:** one illustration or icon at 64dp, a Title 2, one line of body, one
  primary action. Never an empty grey box.
- **Loading:** skeleton blocks matching the real content's shape, shimmer at 8%
  opacity over 1.2s. Never a bare spinner for content areas.
- **Error:** semantic-danger icon + plain-language cause + one recovery action.
  Never show a raw status code or Python traceback.

### Sheet / modal
Drag handle 36×4dp in tertiary. Radius 20 top corners. Level-2 shadow. Backdrop
`rgba(0,0,0,0.4)` light / `rgba(0,0,0,0.6)` dark. Destructive actions are never
primary — always a second, clearly-labelled confirmation.

---

## 6. Layout & navigation

- Tab bar: 64dp + safe area, 4 items maximum, 22dp icons, 10px Label text.
  Active = accent icon + text; inactive = tertiary. Hairline top border, level-2
  shadow. No filled pill behind the active tab.
- Top bar: 52dp, large-title collapse on scroll for list screens.
- Safe areas respected top and bottom on every screen, including modals.
- Grid: 4 columns, 20dp gutters, 16dp gaps. Cards span 4 columns; feature pairs span 2.
- Long file paths, URLs and hashes truncate in the middle (`co…nf`), never the end.
- Landscape and tablet: two-column master/detail rather than stretching one column.

---

## 7. Motion

| Interaction | Duration | Easing |
| --- | --- | --- |
| Fill / colour change | 220ms | `cubic-bezier(0.2,0,0,1)` |
| Press in | 90ms | ease-out |
| Press out | 260ms | ease-out |
| Screen push | 320ms | `cubic-bezier(0.32,0.72,0,1)` |
| Sheet present | 300ms | same |
| List reorder / add | 240ms | ease-out |
| Skeleton shimmer | 1200ms loop | linear |

Rules: no animation over 320ms for navigation. No parallax. No bounce except
haptic-confirmed success. `prefers-reduced-motion` → all transitions become 0ms
opacity swaps; nothing is hidden or delayed.

---

## 8. Accessibility & polish

- Dynamic Type to 120% with no clipping, overlap or truncation of controls.
- Every interactive element ≥44×44dp.
- VoiceOver/TalkBack labels on all icon-only buttons; live regions for chat
  streaming and async status.
- Haptics: light on toggle and selection, medium on primary action success,
  error notification on destructive failure. Never on scroll or typing.
- Full contrast pass in both themes; verified numerically, not by eye.
- Biometric unlock for the app at launch when enabled — never in a screenshot.
- Localisation-ready: no hardcoded strings, no concatenated sentences, Spanish
  (Ecuador) first-class alongside English.

---

## 9. The bar

A screen ships when:

1. Every colour, size, space and radius is a token from this document.
2. Light and dark both look intentional.
3. Empty, loading, error and success states all exist and are designed.
4. It is readable at 120% Dynamic Type and in landscape.
5. No dead affordances, no lorem ipsum, no placeholder art.
6. It looks like it belongs to the same product as yachaq.ai.
