"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { EyeOff, Flag, Loader2, MessageSquare, Send, Trash2 } from "lucide-react";
import { useShiori } from "@/context/ShioriContext";
import { useTranslation } from "@/hooks/useTranslation";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { EpisodeCommentItem } from "@/types/media";

/** Hides what others say about an episode until the reader has watched it, or insists. */
export function SpoilerGate({
  watched,
  episode,
  children,
}: {
  watched: boolean;
  episode: number;
  children: React.ReactNode;
}) {
  const { tr } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  if (watched || revealed) return <>{children}</>;
  return (
    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.09] p-5 text-center space-y-3">
      <EyeOff className="w-5 h-5 text-[#9A9EAE] mx-auto" />
      <p className="text-sm text-[#D6D9E6]">
        {tr("Les discussions s'ouvrent quand vous avez vu l'épisode {n}.", { n: episode })}
      </p>
      <button
        type="button"
        onClick={() => setRevealed(true)}
        className="h-9 px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white cursor-pointer transition-colors"
      >
        {tr("Afficher quand même")}
      </button>
    </div>
  );
}

export function EpisodeDiscussion({ mediaId, episode }: { mediaId: number; episode: number }) {
  const { profile, isAuthenticated, setAuthModalOpen, toast } = useShiori();
  const { tr, tRelativeTime } = useTranslation();
  // null: loading, "off": the service does not answer
  const [comments, setComments] = useState<EpisodeCommentItem[] | "off" | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setComments(null);
    fetch(`/api/episode-comments?mediaId=${mediaId}&episode=${episode}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((data) => {
        if (!cancelled) setComments(Array.isArray(data?.comments) ? data.comments : "off");
      });
    return () => {
      cancelled = true;
    };
  }, [mediaId, episode, isAuthenticated]);

  if (comments === "off") return null;

  const failed = () =>
    toast({ title: tr("Action impossible pour le moment. Réessayez."), variant: "warning" });

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/episode-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaId, episode, body }),
      });
      if (!res.ok) throw new Error();
      const { comment } = await res.json();
      setComments((prev) => [comment, ...(Array.isArray(prev) ? prev : [])]);
      setDraft("");
    } catch {
      failed();
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/episode-comments?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return failed();
    setComments((prev) => (Array.isArray(prev) ? prev.filter((c) => c.id !== id) : prev));
  };

  const report = async (comment: EpisodeCommentItem) => {
    const res = await fetch("/api/community/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "comment",
        targetId: comment.id,
        targetUserId: comment.userId,
        reason: "other",
        details: `[media ${mediaId} · ep ${episode}] ${comment.body}`,
      }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!data?.savedToSupabase) return failed();
    setReported((prev) => [...prev, comment.id]);
    toast({ title: tr("Merci, le message a été signalé."), variant: "success" });
  };

  const isStaff = profile.role === "creator" || profile.role === "moderator";

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-mono uppercase tracking-wider text-[#9A9EAE] inline-flex items-center gap-1.5">
        <MessageSquare className="w-3.5 h-3.5 text-accent-soft" />
        <span>{tr("Discussion de l'épisode {n}", { n: episode })}</span>
      </h4>

      {profile.mode === "supabase" ? (
        <form onSubmit={send} className="flex items-end gap-2">
          <textarea
            rows={2}
            maxLength={600}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={tr("Votre message")}
            placeholder={tr("Alors, cet épisode ? Pas de spoil sur la suite.")}
            className="flex-1 px-3 py-2 rounded-xl bg-obsidian border border-white/[0.1] focus:border-accent/60 focus:outline-none text-base sm:text-sm text-white placeholder:text-[#7A7F94] resize-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label={tr("Envoyer")}
            className="w-11 h-11 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-40 text-accent-fg flex items-center justify-center cursor-pointer transition-colors"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="block text-sm font-semibold text-accent-soft hover:text-white cursor-pointer"
        >
          {tr("Connectez-vous pour participer")}
        </button>
      )}

      {comments === null ? (
        <Loader2 className="w-4 h-4 animate-spin text-[#9A9EAE]" />
      ) : comments.length === 0 ? (
        <p className="text-sm text-[#9A9EAE]">{tr("Personne n'a encore réagi. Lancez la discussion.")}</p>
      ) : (
        <ul className="space-y-2">
          {comments.map((c) => (
            <li
              key={c.id}
              className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 flex items-start gap-2.5"
            >
              <UserAvatar
                avatarUrl={c.avatarUrl}
                initials={c.displayName.slice(0, 2).toUpperCase()}
                alt={c.displayName}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {c.username ? (
                    <Link
                      href={`/profile/${encodeURIComponent(c.username)}`}
                      className="text-xs font-semibold text-white hover:text-accent-soft truncate"
                    >
                      {c.displayName}
                    </Link>
                  ) : (
                    <span className="text-xs font-semibold text-white truncate">{c.displayName}</span>
                  )}
                  <span className="text-[11px] text-[#7A7F94] shrink-0">{tRelativeTime(c.createdAt)}</span>
                </div>
                <p className="text-sm text-[#D6D9E6] mt-1 leading-relaxed whitespace-pre-wrap break-words">
                  {c.body}
                </p>
              </div>
              <div className="flex shrink-0">
                {profile.mode === "supabase" && c.userId !== profile.id && (
                  <button
                    type="button"
                    disabled={reported.includes(c.id)}
                    onClick={() => void report(c)}
                    aria-label={tr("Signaler ce message")}
                    title={tr("Signaler ce message")}
                    className="w-8 h-8 rounded-lg text-[#7A7F94] hover:text-amber-300 disabled:text-amber-300 flex items-center justify-center cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                )}
                {(c.userId === profile.id || isStaff) && (
                  <button
                    type="button"
                    onClick={() => void remove(c.id)}
                    aria-label={tr("Supprimer ce message")}
                    title={tr("Supprimer ce message")}
                    className="w-8 h-8 rounded-lg text-[#7A7F94] hover:text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
