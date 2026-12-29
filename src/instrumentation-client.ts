import { reportError } from "@/lib/report-error";

window.addEventListener("error", (event) => {
  // Extensions and scripts of other sites are not ours
  if (event.filename && !event.filename.startsWith(location.origin)) return;
  reportError("script", event.error ?? event.message, location.pathname);
});
window.addEventListener("unhandledrejection", (event) => {
  reportError("script", event.reason, location.pathname);
});
