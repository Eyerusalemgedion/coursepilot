"use client";

import { useActionState } from "react";
import { ExternalLink, Send } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form";
import { createLinkCodeAction, unlinkTelegramAction, type LinkCodeState } from "./actions";

type Props = {
  configured: boolean;
  botUsername: string | null;
  link: { username: string | null; linkedAt: string } | null;
};

// Settings > Connected sources > Telegram. Shows the real state only: not set
// up on this server, not linked, or linked (with how to stop).
export function TelegramCard({ configured, botUsername, link }: Props) {
  const [state, action, pending] = useActionState<LinkCodeState, FormData>(createLinkCodeAction, undefined);

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <Send className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Telegram</h3>
          <p className="text-sm text-muted-foreground">
            Forward announcements from your channels and groups to the CoursePilot bot. It only sees what you send it, never your chats.
          </p>
        </div>
      </div>

      {!configured ? (
        <p className="text-sm text-muted-foreground">Not available yet: Telegram isn&rsquo;t set up on this CoursePilot server.</p>
      ) : link ? (
        <div className="space-y-2">
          <p className="text-sm">
            <span className="font-medium text-success">Linked</span>
            {link.username ? ` as @${link.username}` : ""} since {link.linkedAt}. Forward messages to{" "}
            <a href={`https://t.me/${botUsername}`} className="font-medium text-primary hover:underline" rel="noopener noreferrer" target="_blank">
              @{botUsername}<span className="sr-only"> (opens Telegram)</span>
            </a>
            .
          </p>
          <form action={unlinkTelegramAction}>
            <button type="submit" className={buttonStyles.secondary}>Unlink Telegram</button>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}
          {state?.ok ? (
            <div className="space-y-2 rounded-lg bg-surface-muted p-3 text-sm">
              <p>Open the bot and press Start. The link works once, for {state.data.minutes} minutes.</p>
              <a href={state.data.link} className={buttonStyles.primary} rel="noopener noreferrer" target="_blank">
                <ExternalLink className="size-4" />
                Open @{state.data.botUsername}<span className="sr-only"> (opens Telegram)</span>
              </a>
              <p className="text-muted-foreground">
                Or send the bot this message: <code className="rounded bg-surface px-1 py-0.5 text-foreground">{state.data.command}</code>
              </p>
              <p className="text-muted-foreground">After the bot says &ldquo;Linked&rdquo;, reload this page.</p>
            </div>
          ) : (
            <form action={action}>
              <button type="submit" disabled={pending} className={buttonStyles.primary}>
                {pending ? "Creating link…" : "Link Telegram"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
