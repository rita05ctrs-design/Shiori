import type { Instrumentation } from "next";
import { reportError } from "@/lib/report-error";

// Render's free plan sleeps after 15 minutes without a visit: the database job shiori-keep-awake visits the site.
export const onRequestError: Instrumentation.onRequestError = (error, request) =>
  reportError("server", error, request.path);
