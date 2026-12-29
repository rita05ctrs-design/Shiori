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
        Ta liste, tes notes et tes réglages restent dans ton navigateur. Effacer les données du
        site les supprime. Si tu crées un compte ou te connectes ensuite, cette liste y est
        ajoutée.
      </p>

      <h2>Avec un compte</h2>
      <p>Ces données sont enregistrées pour faire fonctionner ton compte :</p>
      <ul>
        <li>adresse e-mail, pseudo, nom affiché, bio, images de profil ;</li>
        <li>liste, progression, notes, favoris, badges et statistiques ;</li>
        <li>amis, membres bloqués, messages privés, commentaires et notifications ;</li>
        <li>
          si tu actives les alertes de sortie : l&apos;adresse technique de ton navigateur, pour
          te prévenir quand le site est fermé. Elle est effacée quand tu les désactives ou te
          déconnectes ;
        </li>
        <li>si tu le relies : ton compte AniList ;</li>
        <li>si tu choisis Google : le nom, l&apos;e-mail et la photo que Google transmet.</li>
      </ul>
      <p>
        Elles sont conservées tant que le compte existe. Les messages privés ne sont pas chiffrés de
        bout en bout.
      </p>

      <h2>Ce qui est public</h2>
      <p>
        Ton profil et ton activité sont publics par défaut, ainsi que tes messages dans les
        discussions d&apos;épisodes, que tu peux supprimer. Tu peux masquer ton activité,
        ta liste et tes œuvres favorites dans les <Link href="/settings#profil">réglages</Link>.
        Le pseudo, le nom affiché, l&apos;avatar, la bannière et la bio restent visibles. Un lien de
        bilan annuel n&apos;est créé que si tu le partages ; il contient tes totaux et tes trois
        titres favoris de l&apos;année, sans ton nom.
      </p>

      <h2>Services utilisés</h2>
      <ul>
        <li>
          Render, société américaine, héberge le site en Allemagne et reçoit les données techniques
          de connexion.
        </li>
        <li>
          Les alertes de sortie passent par le service de notification de ton navigateur (Google,
          Apple, Mozilla ou Microsoft). Leur contenu est chiffré : il ne peut pas le lire.
        </li>
        <li>Supabase gère les comptes et la base de données (Irlande).</li>
        <li>
          Google Gemini répond dans l&apos;assistant : tes messages, ton pseudo et ta liste lui
          sont envoyés quand tu l&apos;utilises, ainsi que ta voix si tu dictes.
          Pour limiter les abus, une empreinte non lisible de ton adresse IP est gardée deux jours
          au plus.
        </li>
        <li>
          Google Traduction et MyMemory reçoivent le texte des synopsis, sans information sur toi.
        </li>
        <li>
          Les images viennent d&apos;AniList et d&apos;autres catalogues, les bandes-annonces de
          YouTube : ton navigateur les contacte directement, ils voient donc ton adresse IP.
        </li>
      </ul>

      <h2>Cookies et mesure d&apos;audience</h2>
      <p>
        Les seuls cookies servent à garder ta session ouverte et à relier AniList. La mesure
        d&apos;audience ne pose aucun cookie : le site additionne, par jour, le nombre de premières
        visites, d&apos;ajouts, d&apos;inscriptions, de partages et de retours après sept jours. Ces
        compteurs ne contiennent ni identifiant, ni adresse IP, ni titre consulté. La date de ta
        première visite reste dans ton navigateur.
      </p>

      <h2>Erreurs du site</h2>
      <p>
        Quand une page rencontre une erreur, le site enregistre le message technique, la rubrique
        concernée, le type de navigateur et d&apos;appareil, la date et le nombre de fois. Ni compte,
        ni adresse IP, ni titre consulté n&apos;y sont associés, et les adresses e-mail et les liens
        sont retirés du message. Chaque erreur est effacée trente jours après sa dernière apparition.
      </p>

      <h2>Tes droits</h2>
      <p>
        Tu peux à tout moment consulter, corriger, exporter ou supprimer tes données depuis les{" "}
        <Link href="/settings#donnees">réglages</Link>. La suppression du compte est immédiate et
        définitive. Pour toute autre demande : <ContactLink />. Tu peux aussi saisir la{" "}
        <a href="https://www.cnil.fr" rel="noopener noreferrer" target="_blank">
          CNIL
        </a>
        .
      </p>
    </LegalPage>
  );
}
