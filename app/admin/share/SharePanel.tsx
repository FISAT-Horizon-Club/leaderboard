"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { getCompetition, type Competition } from "@/lib/competition";
import { getSupabase } from "@/lib/supabase";

const buttonClass =
  "rounded-md border border-zinc-300 px-3 py-2 text-sm transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800";

function CopyRow({ title, help, text }: { title: string; help: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{help}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs break-all dark:border-zinc-800 dark:bg-zinc-900">
          {text}
        </code>
        <button
          type="button"
          className={buttonClass}
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => window.alert("Couldn’t copy. Select the text and copy it yourself."),
            )
          }
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

export default function SharePanel() {
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [color, setColor] = useState("#2563eb");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCompetition(getSupabase()!)
      .then(({ competition }) => {
        setCompetition(competition);
        if (competition.accent) setColor(competition.accent);
      })
      .catch((error: Error) => setError(error.message));
  }, []);

  async function saveColor(accent: string | null) {
    if (!competition) return;
    setError(null);
    setMessage(null);
    const { data, error } = await getSupabase()!
      .from("competitions")
      .update({ accent })
      .eq("id", competition.id)
      .select("id");
    if (error || data.length === 0) return setError(error?.message ?? "Nothing was saved.");
    setMessage(accent ? "Colour saved." : "Back to the normal look.");
  }

  // This page is shown only after the login check, so it always runs in the browser.
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const link = `${origin}/leaderboard`;
  const isLocal = /\/\/(localhost|127\.)/.test(origin);

  return (
    <div className="max-w-2xl space-y-8">
      {isLocal && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          The website is running on your laptop, so these links work only here. Put it online to share
          them.
        </p>
      )}

      <CopyRow title="Public link" help="Send this to participants, or let them scan the code." text={link} />
      <div className="w-fit rounded-lg bg-white p-4">
        <QRCodeSVG value={link} size={180} title="QR code for the public leaderboard" />
      </div>

      <CopyRow
        title="Put it on another website"
        help="Paste this into the event website’s HTML."
        text={`<iframe src="${origin}/embed" title="Leaderboard" width="100%" height="700" style="border:0"></iframe>`}
      />
      <CopyRow
        title="Use the data"
        help="Developers can read the rankings as JSON from here."
        text={`${origin}/api/leaderboard`}
      />

      <div className="space-y-2">
        <h2 className="text-lg font-medium">Event colour</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Used at the top of the public leaderboard{competition ? ` for ${competition.name}` : ""}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="color"
            aria-label="Event colour"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-9 w-14 rounded-md border border-zinc-300 bg-transparent dark:border-zinc-700"
          />
          <button type="button" disabled={!competition} onClick={() => saveColor(color)} className={buttonClass}>
            Save colour
          </button>
          <button type="button" disabled={!competition} onClick={() => saveColor(null)} className={buttonClass}>
            Remove
          </button>
        </div>
        {message && (
          <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
