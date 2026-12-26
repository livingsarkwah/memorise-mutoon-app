# Prompt for Claude Code (VS Code)

Setup: unzip this kit, put the folder `memorise-brand-kit-v2` in the root of the memorize-app repo (or drag it into the VS Code explorer), open Claude Code in that repo, then paste everything below the line.

---

Apply the new Memorise brand to this app. The brand kit is in `./memorise-brand-kit-v2/`. Read `memorise-brand-kit-v2/brand/style-guide.md` first; it is the source of truth for names, colours, fonts and rules.

Work on a new branch called `brand-memorise`. Do not push, and do not touch the Supabase, Dexie schema or content JSON files. Start by reading the repo (package.json, index.html, vite config, the PWA manifest, src/ui/styles.css, src/app/config.ts, and where progress is shown on the Home and Statistics screens) and tell me your plan in a few lines before changing anything.

1. Name. The product name is now "Memorise" (with an s). Change it in everything users see: index.html title and meta, the PWA manifest name and short_name, the header, the About and Settings text, the README title, and any store listing text in the repo. Leave the repo name, package name and code identifiers alone. Search the whole repo for "Memorize" and "memorize" and list what you left alone and why.

2. Icons and theme colour. Replace the favicon and PWA icons with the files in `memorise-brand-kit-v2/pwa/` (favicon.svg, favicon-32.png, icon-192.png, icon-512.png, icon-maskable-512.png) in the project's public folder, and make the manifest and index.html point to them. Set `theme-color` and the manifest `background_color` to #12302E. If an `android/` folder or Capacitor config exists, tell me what would need updating but do not change it.

3. Design tokens. Copy `tokens/brand.css` into the project and import it once at the app entry. Map the existing CSS variables in src/ui/styles.css onto the new tokens (--bg, --surface, --text, --text-muted, --line, --accent, --link) so existing components pick up the new palette in light and dark mode without being rewritten. Gold (#F2B632) is for shapes only, never for body text on a light background. Keep Figtree for body and Amiri for Arabic. Add Bricolage Grotesque 500, 600 and 700 for headings and the name, self-hosted from the font files or the fontsource package so the app still works offline. Check that dark mode works and that text contrast stays readable.

4. The mark. Add `app/SunMark.tsx` and `app/Wordmark.tsx` from the kit under src/ui/brand/. Use them like this:
   - Header or top bar: SunMark (size 28) beside Wordmark.
   - Home, on each text card: replace the progress bar with SunMark, with lit = Math.round(learned / total * 12) and base set to var(--mark-base). Keep a plain-text label such as "3 of 12 parts memorised" beside it, so progress never depends on colour.
   - Statistics: the same SunMark, larger, per text.
   - Launch or splash screen: stacked mark with the name.
   - When a text is fully memorised, all twelve rays are gold. This is the only place that happens.
   - Never rotate, spin or pulse the mark, and never use it as a loading indicator. Use an ordinary loader for loading states.
   - Where only one colour is possible, use the `flat` prop.
   If "learned" and "total" are not available in the data layer as parts, tell me what the closest existing figure is and use that.

5. Do not redo the screens. Keep the current layout and the 3-tab structure. Only the brand, colours, fonts and progress mark change in this pass.

6. Checks. Run the typecheck, the tests and the production build, and fix what you broke. Run the app and look at Home, Statistics, Settings and the Player in light and dark mode. Open the built PWA's manifest and confirm the icons load. Then give me a short summary: files changed, anything you left alone, and anything that needs my decision. Commit in small commits on the branch. Do not invent any text, taglines or claims that are not in the style guide.
