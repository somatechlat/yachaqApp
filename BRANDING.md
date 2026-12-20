# YACHAQ.AI — Design tokens

Extracted from https://www.yachaq.ai on 2026-12-15. Source snapshot: `branding/yachaq.html`.
The mobile/desktop app uses these exactly. Do not invent new colours or typefaces.

## Product name

The app is called **Yachaq** (that casing) in all human-facing strings: store
listing, home-screen label, about screen, notifications, accessibility labels,
and any prose where the app refers to itself.

The *wordmark* keeps the site's lockup and its uppercase styling:
`YACHAQ` in ink + `.AI` in `brand`, uppercase, tight tracking. The wordmark is
type, not an image.

Do not call it "Agent Zero Mobile", "AgentZeroApp", or "YACHAQ Agent" anywhere.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `brand` | `#FF4D00` | Primary. CTAs, accents, links, scroll thumb, text selection |
| `ink` | `#050505` | Text on light, background on dark |
| `white` | `#FFFFFF` | Background on light, text on dark |
| `cardLight` | `#f5f5f5` | Card fill, light mode |
| `cardDark` | `#141418` | Card fill, dark mode (opaque panel/sheet surface — sheets must not be see-through) |
| `borderLight` | `rgba(0,0,0,0.05)` | Hairline borders, light |
| `borderDark` | `rgba(255,255,255,0.08)` | Hairline borders, dark |
| `mutedLight` | `#555555` / `#666666` | Secondary text, light |
| `mutedDark` | `rgba(255,255,255,0.55)` | Secondary text, dark |
| `surfaceAlt` | `#fafafa` | FAQ / inset panels, light |

Dark mode is first-class: `background #050505`, text `#ffffff`.

## Type

| Role | Family | Weights |
| --- | --- | --- |
| Display / headings | **Geist** | 400, 700, 900 |
| Body / UI | **Inter** | 400, 500, 600, 700, 900 |
| Code / mono | **JetBrains Mono** | 400, 700 |

Load from Google Fonts (`Inter`, `JetBrains Mono`) and the Geist woff2 files at
`https://cdn.jsdelivr.net/npm/geist-font@1.0.1/fonts/geist-sans/`.

## Type scale (mobile, `html` base is 85%)

| Style | Spec |
| --- | --- |
| Hero display | Geist 900, `clamp(3rem, 12vw, 10rem)`, line-height `0.85`, tracking `-0.06em`, UPPERCASE |
| Section heading | Geist 900, ~2rem mobile, tracking `-0.04em`, UPPERCASE |
| Card heading | Inter/Geist 900, `1rem–1.25rem`, tracking `-0.02em`, UPPERCASE |
| Body | Inter 400/500, `0.95rem–1rem`, line-height `1.65` |
| Lead paragraph | Inter 700, `1.25rem–2.25rem`, line-height `1.05`, tracking `-0.01em` |
| Eyebrow / label | Inter 900, `10–11px`, UPPERCASE, tracking `0.2em–0.5em` |
| Pill / badge | Inter 900, `10–11px`, UPPERCASE, tracking `0.12em`, radius `999px` |

## Shape and space

- Radii: cards `1rem` (16px) / `1.25rem` (20px) for plan cards; buttons and badges `999px`.
- Eyebrow pattern: a `4rem` horizontal rule in `brand`, then the label.
- Indent block: `padding-left: clamp(1.5rem, 5vw, 4rem)` with `border-left: 1px solid currentColor`.
- Cards: hairline border, hover/press fill `brand` with all inner text turning `#fff`.
- Section rhythm: large, generous vertical padding; content max width `1440px`, gutter `1.5rem`.
- Scrollbar: `4px` wide, thumb `#FF4D00`, radius `10px`.
- Selection: background `#FF4D00`, text `#FFFFFF`.

## Logo

| File | Size | Use |
| --- | --- | --- |
| `branding/logo-yachaq.png` | 823×852 RGBA | App icon source, splash |
| `branding/logo-yachaq-clean.png` | 814×860 RGBA | Hero / onboarding on coloured background |
| `branding/og-image.png` | 1200×630 RGB | Store listing / share card |

Wordmark is set in type, not an image: `YACHAQ` in ink + `.AI` in `brand`, both
uppercase with tight tracking.

## Motion

Transitions `0.25s–0.3s ease`. Card hover fill `0.3s`. Menu fade-in `0.25s`.
Keep it restrained — the site is confident, not busy.

## Voice

Spanish (Ecuador) first, English second. Uppercase display type. Short, declarative
sentences. No exclamation marks.
