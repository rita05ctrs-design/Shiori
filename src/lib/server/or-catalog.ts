/** When AniList refuses the server: the small built-in catalog, dated 0 so that the browser replaces it at once. */
export async function orCatalog<T>(load: (strict: boolean) => Promise<T>): Promise<{ data: T; dataAt: number }> {
  try {
    // On Render, an answer can only be an old one kept since the build: its real age is unknown
    return { data: await load(true), dataAt: process.env.RENDER ? 0 : Date.now() };
  } catch {
    return { data: await load(false), dataAt: 0 };
  }
}
