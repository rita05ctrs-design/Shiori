import type { Metadata } from "next";
import { ForYouClient } from "@/components/media/ForYouClient";

export const metadata: Metadata = {
  title: "Faits pour toi",
  description: "Les animés qui ont le plus de chances de te plaire, d'après ta liste et tes notes.",
  alternates: { canonical: "/pour-toi" },
};

export default function ForYouPage() {
  return <ForYouClient />;
}
