/** Behind Render's proxy, `request.url` says localhost: redirects must use the public address. */
export function siteOrigin(request: Request): string {
  return process.env.RENDER_EXTERNAL_URL ?? new URL(request.url).origin;
}
