# Production version snapshot

- Cloudflare Worker service: `cloud-mail`
- Active deployment version: `619d3e8d`
- Traffic allocation observed: `100%`
- Capture date: 2026-11-09 (Asia/Shanghai)

`cloudflare-production-619d3e8d.bundle.js` is the complete read-only Worker bundle exported from Cloudflare Quick Edit for the active deployment. It is the exact JavaScript artifact executed by the Worker.

Cloudflare serves the web frontend through a separate `assets` binding. Its source files are not exposed by the Worker code editor, so this snapshot preserves the deployed Worker artifact rather than claiming to reconstruct the original unbundled project sources.
