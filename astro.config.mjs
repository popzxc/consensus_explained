// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// Static site, no server. Widgets are plain <script> islands — no UI framework.
export default defineConfig({
  integrations: [mdx()],
});
