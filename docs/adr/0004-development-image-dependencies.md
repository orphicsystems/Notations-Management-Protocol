# ADR-0004: Omit optional native image processing

Status: implemented for development.

The specified Wrangler/Miniflare tools depend on Sharp. Its optional native binary packages include LGPL components and are not needed by this application: no image transformation or Images binding is used.

The workspace omits `@img/sharp-*` optional packages. It retains Sharp's permissive JavaScript wrapper and Cloudflare's tools, whose image support is loaded lazily. Runtime and tool license checks remain unchanged; unsupported licenses still fail. Worker runtime tests and builds must pass without these native packages. Adding an Images binding requires revisiting this dependency choice.
