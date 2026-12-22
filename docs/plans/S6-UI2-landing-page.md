# S6-UI2 Landing page

Goal: a public page at `/` that introduces the app to doctors and leads them to sign in (D103, D104).

## Scope
- Mockups and their source: `docs/design/landing-proposals/` (B chosen, with the hero text, gallery and left alignment of A).
- Public access to `/` only; no change to the backend, sessions or other access rules.

## Structure (`frontend/`)
| File | Role |
|---|---|
| `app/page.tsx` | Page composition; loads Newsreader |
| `components/landing/viewer.tsx` | Reads the session on the server; streams the signed-in parts |
| `components/landing/hero-slideshow.tsx` | Rotating photos and thumbnails (client) |
| `components/landing/gallery.tsx` | Picture strip: drag, swipe, arrows, arrow keys (client) |
| `components/landing/floating-header.tsx` | Fixed header frame that becomes a floating box (client) |
| `components/landing/case-walk.tsx` | The four steps of mockup B, moved sideways by scrolling (client) |
| `components/landing/principles.tsx`, `principle-samples.tsx` | Principles as a sample report sheet over the doctor's photo (D107); the two samples a visitor can try (client) |
| `components/landing/content-sections.tsx` | FAQ |
| `components/landing/landing-header.tsx`, `hero-copy.tsx`, `end-section.tsx` | Header, title or greeting, closing section |
| `lib/auth/profile.ts` | Display name shared with the account menu |

## Pictures (`frontend/public/landing/`)
App screenshots contain synthetic data only. Photos are from Unsplash (Unsplash License), by photo id:

| File | Unsplash id |
|---|---|
| `console.jpg` | 1691933880037-ce9d151ab922 |
| `doctor.jpg` | 1691935052741-c8ce0a1ef543 |
| `probe.jpg` | 1691933880096-4046bc9e2fa0 |
| `room.jpg` | 1706065264583-55f1a8549769 |
| `chambers.jpg` | 1530026454774-50cce722a1fb |
| `coat.jpg` | 1625134673337-519d4d10b313 |
| `gel.jpg` | 1691933880591-562bb3f56374 |
| `keys.jpg` | 1691933880082-8ca234497bf4 |

## Acceptance
- Logged out: `/` opens with the title and "Đăng nhập"; `/sessions` still redirects to `/login`.
- Signed in: "Xin chào, <name>" and buttons into the app; no flash of "Đăng nhập".
- Photos change every 3 seconds and never with reduced motion; no horizontal scroll at 390 px.
- Tests: `tests/landing.test.tsx`, `tests/auth-guard.test.ts`.
