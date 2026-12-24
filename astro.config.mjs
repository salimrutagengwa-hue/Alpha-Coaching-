import { defineConfig } from 'astro/config';
// While on GitHub Pages the site lives under /Alpha-Coaching-. When the custom domain is connected,
// set SITE to the domain and BASE to '/'.
export default defineConfig({
  site: process.env.SITE || 'https://salimrutagengwa-hue.github.io',
  base: process.env.BASE || '/Alpha-Coaching-',
  trailingSlash: 'ignore'
});
