"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { buttonStyles } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form";
import { suggestTopicLinksAction, suggestTopicsAction, type TopicSuggestState } from "./actions";

type Props = { mode: "topics"; scope: { kind: "space" | "course"; id: string } } | { mode: "matches"; resourceId: string };

/** "Suggest topics with AI" / "Find matching topics with AI", with the result in words. */
export function RunSuggestions(props: Props) {
  const [state, action, pending] = useActionState<TopicSuggestState, FormData>(props.mode === "topics" ? suggestTopicsAction : suggestTopicLinksAction, undefined);
  return (
    <div className="space-y-2">
      <form action={action}>
        {props.mode === "topics" ? (
          <>
            <input type="hidden" name="kind" value={props.scope.kind} />
            <input type="hidden" name="id" value={props.scope.id} />
          </>
        ) : (
          <input type="hidden" name="id" value={props.resourceId} />
        )}
        <button type="submit" disabled={pending} className={buttonStyles.secondary}>
          <Sparkles className="size-4" />
          {pending ? "Asking AI…" : props.mode === "topics" ? "Suggest topics with AI" : "Find matching topics with AI"}
        </button>
      </form>
      <div aria-live="polite">{state && <FormAlert tone={state.ok ? "success" : "error"}>{state.ok ? state.data : state.error}</FormAlert>}</div>
    </div>
  );
}
