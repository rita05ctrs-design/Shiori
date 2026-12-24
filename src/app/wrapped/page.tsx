import type { Metadata } from "next";
import { WrappedPageClient } from "@/components/stats/WrappedPageClient";

export const metadata: Metadata = {
  title: "Ton année en animés et mangas",
  description:
    "Ton bilan de l'année : épisodes vus, genres préférés et titres marquants, dans une image à partager. Gratuit et sans compte.",
  alternates: { canonical: "/wrapped" },
};

export default function WrappedPage() {
  return <WrappedPageClient />;
}
