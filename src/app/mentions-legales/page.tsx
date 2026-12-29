import type { Metadata } from "next";
import { ContactLink, LegalPage } from "@/components/layout/LegalPage";

export const metadata: Metadata = {
  title: "Mentions légales",
  description: "Éditeur, hébergeur et sources des données du site Shiori.",
  alternates: { canonical: "/mentions-legales" },
};

export default function LegalNoticePage() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur</h2>
      <p>
        Shiori est un projet indépendant, édité à titre non professionnel par un particulier sous le
        pseudonyme 6t79. Son identité est tenue à disposition par l&apos;hébergeur du site.
      </p>
      <p>
        Pour toute question ou demande de retrait : <ContactLink />.
      </p>

      <h2>Hébergement</h2>
      <p>
        Site : Render Services, Inc., 525 Brannan Street, Suite 300, San Francisco, CA 94107,
        États-Unis (
        <a href="https://render.com" rel="noopener noreferrer" target="_blank">
          render.com
        </a>
        ).
      </p>
      <p>
        Comptes et listes : Supabase, base de données située en Irlande (
        <a href="https://supabase.com" rel="noopener noreferrer" target="_blank">
          supabase.com
        </a>
        ).
      </p>

      <h2>Contenus et sources</h2>
      <p>
        Les fiches proviennent principalement d&apos;AniList, complétées par d&apos;autres bases
        publiques. Les titres, affiches et résumés appartiennent à leurs ayants droit. Shiori
        n&apos;héberge aucun épisode ni chapitre : le site renvoie vers des plateformes externes.
      </p>
      <p>Les synopsis sont traduits automatiquement et peuvent contenir des erreurs.</p>

      <h2>Contenus des membres</h2>
      <p>
        Chaque membre est responsable de ce qu&apos;il publie. Un contenu peut être signalé depuis la
        communauté, ou avec le contact ci-dessus.
      </p>
    </LegalPage>
  );
}
