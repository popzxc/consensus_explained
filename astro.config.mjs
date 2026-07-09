// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// Static site, no server. Widgets are plain <script> islands — no UI framework.
export default defineConfig({
  site: 'https://popzxc.github.io',
  base: process.env.GITHUB_ACTIONS ? '/consensus_explained' : '/',
  integrations: [mdx()],
});
