import React from "react";
import { DEFAULT_DONATION_URL } from "@/lib/donation";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="pt-28 pb-20 max-w-3xl mx-auto px-4 sm:px-6 text-[15px] leading-relaxed text-[#B8BCCB] [&_h2]:mt-9 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-1.5 [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2">
      <h1 className="text-3xl sm:text-4xl font-bold text-white">{title}</h1>
      {children}
      <p className="text-sm text-[#8A8FA4]">Dernière mise à jour : 24 décembre 2026.</p>
    </article>
  );
}

/** Set `NEXT_PUBLIC_CONTACT_EMAIL` to publish an address; Ko-fi messages are the fallback. */
export function ContactLink() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return email ? (
    <a href={`mailto:${email}`}>{email}</a>
  ) : (
    <a href={DEFAULT_DONATION_URL} rel="noopener noreferrer" target="_blank">
      la messagerie Ko-fi de 6t79
    </a>
  );
}
