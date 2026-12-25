import type { Metadata } from "next";
import Link from "next/link";
import { ContactLink, LegalPage } from "@/components/layout/LegalPage";

export const metadata: Metadata = {
  title: "Confidentialité",
  description:
    "Les données que Shiori enregistre, pourquoi, qui y a accès, et comment les exporter ou les supprimer.",
  alternates: { canonical: "/confidentialite" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Confidentialité">
      <p>
        Shiori n&apos;affiche pas de publicité, ne vend aucune donnée et n&apos;utilise aucun cookie
        publicitaire.
      </p>

      <h2>Sans compte</h2>
      <p>
        Votre liste, vos notes et vos réglages restent dans votre navigateur. Effacer les données du
        site les supprime. Si vous créez un compte ou vous connectez ensuite, cette liste y est
        ajoutée.
      </p>

      <h2>Avec un compte</h2>
      <p>Ces données sont enregistrées pour faire fonctionner votre compte :</p>
      <ul>
        <li>adresse e-mail, pseudo, nom affiché, bio, images de profil ;</li>
        <li>liste, progression, notes, favoris, badges et statistiques ;</li>
        <li>amis, membres bloqués, messages privés, commentaires et notifications ;</li>
        <li>
          si vous activez les alertes de sortie : l&apos;adresse technique de votre navigateur, pour
          vous prévenir quand le site est fermé. Elle est effacée quand vous les désactivez ou vous
          déconnectez ;
        </li>
        <li>si vous le reliez : votre compte AniList ;</li>
        <li>si vous choisissez Google : le nom, l&apos;e-mail et la photo que Google transmet.</li>
      </ul>
      <p>
        Elles sont conservées tant que le compte existe. Les messages privés ne sont pas chiffrés de
        bout en bout.
      </p>

      <h2>Ce qui est public</h2>
      <p>
        Votre profil et votre activité sont publics par défaut, ainsi que vos messages dans les
        discussions d&apos;épisodes, que vous pouvez supprimer. Vous pouvez masquer votre activité,
        votre liste et vos œuvres favorites dans les <Link href="/settings#profil">réglages</Link>.
        Le pseudo, le nom affiché, l&apos;avatar, la bannière et la bio restent visibles. Un lien de
        bilan annuel n&apos;est créé que si vous le partagez ; il contient vos totaux et vos trois
        titres favoris de l&apos;année, sans votre nom.
      </p>

      <h2>Services utilisés</h2>
      <ul>
        <li>Vercel héberge le site et reçoit les données techniques de connexion (États-Unis).</li>
        <li>
          Les alertes de sortie passent par le service de notification de votre navigateur (Google,
          Apple, Mozilla ou Microsoft). Leur contenu est chiffré : il ne peut pas le lire.
        </li>
        <li>Supabase gère les comptes et la base de données (Irlande).</li>
        <li>
          Google Gemini répond dans l&apos;assistant : vos messages, votre pseudo et votre liste lui
          sont envoyés quand vous l&apos;utilisez, ainsi que votre voix si vous dictez.
          Pour limiter les abus, une empreinte non lisible de votre adresse IP est gardée deux jours
          au plus.
        </li>
        <li>
          Google Traduction et MyMemory reçoivent le texte des synopsis, sans information sur vous.
        </li>
        <li>
          Les images viennent d&apos;AniList et d&apos;autres catalogues, les bandes-annonces de
          YouTube : votre navigateur les contacte directement, ils voient donc votre adresse IP.
        </li>
      </ul>

      <h2>Cookies et mesure d&apos;audience</h2>
      <p>
        Les seuls cookies servent à garder votre session ouverte et à relier AniList. La mesure
        d&apos;audience ne pose aucun cookie : le site additionne, par jour, le nombre de premières
        visites, d&apos;ajouts, d&apos;inscriptions, de partages et de retours après sept jours. Ces
        compteurs ne contiennent ni identifiant, ni adresse IP, ni titre consulté. La date de votre
        première visite reste dans votre navigateur.
      </p>

      <h2>Vos droits</h2>
      <p>
        Vous pouvez à tout moment consulter, corriger, exporter ou supprimer vos données depuis les{" "}
        <Link href="/settings#donnees">réglages</Link>. La suppression du compte est immédiate et
        définitive. Pour toute autre demande : <ContactLink />. Vous pouvez aussi saisir la{" "}
        <a href="https://www.cnil.fr" rel="noopener noreferrer" target="_blank">
          CNIL
        </a>
        .
      </p>
    </LegalPage>
  );
}
