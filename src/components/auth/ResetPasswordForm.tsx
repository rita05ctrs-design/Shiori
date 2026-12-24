"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/** Reached from the reset e-mail: `/auth/callback` has already opened the session. */
export function ResetPasswordForm() {
  const { openAuthModal } = useShiori();
  const { tr } = useTranslation();
  const [state, setState] = useState<"checking" | "ready" | "expired" | "done">("checking");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setState("expired");
      return;
    }
    supabase.auth
      .getUser()
      .then(({ data }) => setState(data.user ? "ready" : "expired"))
      .catch(() => setState("expired"));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (!updateError) setState("done");
      else if (updateError.code === "same_password")
        setError(tr("Choisissez un mot de passe différent de l'ancien."));
      else setError(tr("Mot de passe refusé. Essayez-en un plus long ou redemandez un lien."));
    } catch {
      setError(tr("Connexion impossible. Réessayez."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-36 pb-24 max-w-md mx-auto px-4">
      <h1 className="text-3xl font-bold text-white">{tr("Nouveau mot de passe")}</h1>

      <div role="status" className="mt-3 text-sm text-[#A3A7B8] leading-relaxed">
        {state === "checking" && tr("Vérification du lien...")}
        {state === "expired" &&
          tr("Ce lien a expiré ou a été ouvert dans un autre navigateur. Demandez-en un nouveau.")}
        {state === "done" && tr("Mot de passe enregistré. Vous êtes connecté.")}
      </div>

      {state === "ready" && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <label htmlFor="new-password" className="block text-sm text-[#C8CCE0]">
            {tr("Mot de passe (6 caractères minimum)")}
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-11 px-4 rounded-xl bg-[#08090E] border border-white/[0.14] text-base text-white focus:outline-none focus:border-accent"
          />
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-60 text-accent-fg text-sm font-semibold cursor-pointer"
          >
            {tr("Enregistrer le mot de passe")}
          </button>
        </form>
      )}

      {state === "expired" && (
        <button
          type="button"
          onClick={() => openAuthModal("signin")}
          className="mt-5 h-11 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold cursor-pointer"
        >
          {tr("Demander un nouveau lien")}
        </button>
      )}
      {state === "done" && (
        <Link
          href="/library"
          className="mt-5 inline-flex items-center h-11 px-5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-sm font-semibold"
        >
          {tr("Voir ma liste")}
        </Link>
      )}
    </div>
  );
}
