import React from "react";
import type { Metadata } from "next";
import { CommunityClient } from "@/components/social/CommunityClient";

export const metadata: Metadata = {
  title: "Communauté & Activité",
  description:
    "Suis en temps réel l'activité des membres Shiori, découvre les profils publics, leurs Voice Actors favoris et échange par commentaires.",
  alternates: { canonical: "/community" },
};

export default function CommunityPage() {
  return <CommunityClient />;
}
