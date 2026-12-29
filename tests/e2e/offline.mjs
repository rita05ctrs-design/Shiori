const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const { hostname } = new URL(input instanceof Request ? input.url : input);
  if (hostname === "localhost" || hostname === "127.0.0.1") return real(input, init);
  return new Response("{}", { status: 403 });
};
