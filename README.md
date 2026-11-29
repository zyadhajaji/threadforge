<div align="center">

<h1>ThreadForge</h1>

<p><strong>An open-source mockup editor for clothing brands.<br />Put your design on a garment, try every colorway, export the lot. In the browser, no accounts.</strong></p>

<p>
  <a href="https://github.com/zyadhajaji/threadforge/actions/workflows/ci.yml">
    <img src="https://github.com/zyadhajaji/threadforge/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <img src="https://img.shields.io/badge/Next.js-14-black?logo=next.js" alt="Next.js 14" />
  <img src="https://img.shields.io/badge/TypeScript-5-blue?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-38bdf8?logo=tailwindcss" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
</p>

<img src="docs/images/demo.gif" alt="ThreadForge editor: add a design, switch garment colors, open the export dialog" width="860" />

</div>

> The brand in every screenshot and in the GIF, **Low Tide Club**, is a fictional demo brand. The logo and graphic were made for this repo.

---

## Try it in 30 seconds

```bash
git clone https://github.com/zyadhajaji/threadforge.git
cd threadforge/apps/web
npm install
npm run dev
```

Open [http://localhost:3000/dashboard/mockups](http://localhost:3000/dashboard/mockups). There is nothing to configure. With no `.env.local`, ThreadForge starts in **demo mode**: no sign-in, no database, and everything you make is stored in your browser's `localStorage`.

Requires Node.js 20+.

---

## Screenshots

**Editor.** Image and text layers are clipped to the garment's print area; the garment recolors live.

<img src="docs/images/editor.png" alt="The ThreadForge editor with a streetwear graphic on a forest green oversized tee" />

**Mockups.** Every mockup gets a preview thumbnail, saved automatically as you edit.

<img src="docs/images/mockups.png" alt="Grid of eight mockups on different garments and colors" />

**New mockup.** Pick one of 8 garment templates and one of 10 colors.

<img src="docs/images/new-mockup.png" alt="New mockup dialog with the garment template picker and color swatches" />

**All colorways in one export.** One design, every garment color, downloaded as a zip of PNGs (shown here as a contact sheet of the exported files).

<img src="docs/images/colorways.png" alt="Eight exported colorways of the same tee design" />

**Brand kits.** A logo and a color palette per label.

<img src="docs/images/brands.png" alt="Brands page with two brand kits showing logos and color palettes" />

---

## Features

What works today, in demo mode:

- **Mockup editor** (Fabric.js 5): upload PNG, JPG or SVG designs, or add text (6 fonts, size, bold/italic, alignment, color). Move, scale, rotate, set opacity, reorder and hide layers, duplicate, delete.
- **Print-area clipping.** Designs are clipped to each template's print area, so they stay where a printer would put them.
- **Garment recolor** with 10 colors; fabric shading is preserved.
- **Undo / redo**, zoom, and **autosave**. Reopen a mockup and your canvas is restored.
- **Export** the current mockup as PNG or WebP at 1x, 2x or 3x, or use **Export all colorways** to download every selected garment color as a zip.
- **8 garment templates:** classic tee (front, back), oversized tee, pullover hoodie, crewneck sweatshirt, long sleeve tee, tank top, tote bag. They are original vector illustrations, not photos.
- **Brand kits:** name, description, logo and color palette per brand; assign a mockup to a brand.

Written but **needs your keys** (full-stack mode, see below): Clerk auth, Postgres via Prisma, Cloudinary uploads, a Stripe webhook handler. This path is **untested** end to end.

---

## Use it as a SaaS starter

Besides the demo, the repo contains a full-stack setup you can build on. It is switched on when a Clerk publishable key is present (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`); otherwise the app falls back to demo mode (see [`apps/web/src/lib/demo.ts`](apps/web/src/lib/demo.ts)). Set `NEXT_PUBLIC_DEMO_MODE=true` to force demo mode even when keys are set.

```bash
cp .env.example apps/web/.env.local   # fill in DATABASE_URL, Clerk, Cloudinary, Stripe, Resend
cd apps/web
npx prisma migrate dev
npx prisma db seed
npm run dev
```

What is in place:

| Piece | Status |
|---|---|
| Prisma schema: User, Brand, Template, Mockup, Collection, Export, Subscription | Written |
| Clerk auth on dashboard and API routes | Written, untested |
| REST routes: `/api/mockups`, `/api/mockups/[id]`, `/api/brands`, `/api/upload` (Cloudinary) | Written, untested |
| Stripe webhook handler at `/api/webhooks/stripe`, plan limits in `src/lib/stripe.ts` | Written, untested |
| Clerk webhook to create the `User` row on sign-up | Not built |
| Stripe Checkout / billing page | Not built |

All variables are listed in [`.env.example`](.env.example). If you try this path and hit a problem, an issue or PR is very welcome.

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router), TypeScript 5 |
| Styling | Tailwind CSS, shadcn/ui (Radix) |
| Canvas editor | Fabric.js 5 |
| Demo storage | Browser `localStorage` |
| Database / ORM | PostgreSQL, Prisma 5 (full-stack mode) |
| Auth | Clerk (full-stack mode) |
| Images | Cloudinary (full-stack mode) |
| Payments | Stripe webhooks (full-stack mode) |
| Validation | Zod |
| CI | GitHub Actions: lint, typecheck, build |

Project layout, API conventions and design rules are documented in [`CLAUDE.md`](CLAUDE.md).

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run build       # production build
```

---

## Roadmap

Done:

- [x] Zero-config demo mode
- [x] Canvas editor with print-area clipping, recolor, undo/redo, autosave
- [x] PNG / WebP export, all-colorways zip
- [x] Brand kits (palette, logo)
- [x] 8 garment templates

Not built yet:

- [ ] Collections / lookbooks
- [ ] Settings and Stripe Checkout billing flow
- [ ] Clerk webhook (user sync)
- [ ] PDF export
- [ ] More templates (hats, joggers, jackets, shorts, dresses exist as categories in the data model but have no artwork)
- [ ] Dark mode toggle
- [ ] Shareable lookbook links
- [ ] Shopify and Printful / Printify integrations
- [ ] AI-assisted design placement
- [ ] Hosted live demo

---

## Contributing

Pull requests are welcome. For larger changes, open an issue first.

1. Fork the repo and create a branch: `git checkout -b feat/your-feature`
2. Run `npm run typecheck && npm run lint` in `apps/web`
3. Commit following the [commit convention](CLAUDE.md#commit-conventions)
4. Open a pull request

---

## License

[MIT](LICENSE)

<sub>Built with [Forge Skills](https://github.com/zyadhajaji/forge-skills), the author's design-quality skill set.</sub>
