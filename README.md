# QR Visiting Card

A zero backend static web app for creating and exporting QR code visiting cards in your browser.

## Requirements

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (declared in `packageManager`)

## Get started

Install dependencies, then start the development server:

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Build

Create a production static export:

```bash
pnpm build
```

The static site is written to `out/`. Serve that folder with any static file server, for example:

```bash
npx serve out
```

## Environment variables

Both variables are optional and read at build time.

| Name                    | Default | Purpose                                                                                                                     |
| ----------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`  | unset   | Public origin used for canonical URLs, Open Graph URLs, `sitemap.xml`, and `robots.txt` (for example `https://example.com`) |
| `NEXT_PUBLIC_BASE_PATH` | `''`    | Subpath for static hosts such as GitHub Pages (for example `/qr-visiting-card`)                                             |

When `NEXT_PUBLIC_SITE_URL` is unset, canonical and sitemap URLs are omitted cleanly.
