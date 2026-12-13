"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ResourceTile } from "@/components/library/resource-tile";
import { Markdown } from "@/components/markdown";
import { buttonStyles } from "@/components/ui/button-styles";
import { FieldMessage, FormAlert, inputStyles, TextAreaField, TextField } from "@/components/ui/form";
import { formKey } from "@/lib/action-result";
import { formatBytes } from "@/lib/file-types";
import { DESCRIPTION_MAX_LENGTH, LIBRARY_FILE_ACCEPT, LIBRARY_MAX_FILE_BYTES, RESOURCE_TYPE_LABELS, NOTE_MAX_LENGTH, RESOURCE_TYPES, type ResourceTypeName } from "@/lib/resources";
import { cn } from "@/lib/utils";
import { linkResourceAction, quickCaptureAction, saveResourceAction, type LibraryFormState, type QuickCaptureState } from "./actions";

export type ResourceValues = { type: string; title: string; url: string; author: string; description: string };
export type TargetGroup = { label: string; options: { value: string; label: string }[] };

const URL_HINT: Record<ResourceTypeName, string> = {
  LINK: "The page's web address.",
  YOUTUBE: "A link to one video, for example https://youtu.be/…",
  BOOK: "Optional, for example where to buy or read it.",
  COURSE: "The course's web address.",
  NOTE: "",
  FILE: "",
  OTHER: "Optional.",
};

const choice =
  "relative flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/**
 * Add or edit a Library entry. The fields shown follow the chosen type; the
 * server applies the same rules again (ResourceFormSchema), so hiding a field
 * here is only a convenience. Links to spaces/courses are chosen when adding.
 */
export function ResourceForm({
  id,
  initial,
  linkGroups,
  preselected = [],
  returnTo,
  cancelHref,
  activityId,
}: {
  id?: string;
  initial: ResourceValues;
  linkGroups?: TargetGroup[];
  preselected?: string[];
  returnTo?: string;
  cancelHref: string;
  /** Set when writing a note from a journal entry: the note is attached to it. */
  activityId?: string;
}) {
  const [state, action, pending] = useActionState<LibraryFormState, FormData>(saveResourceAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const v = { ...initial, links: preselected.join(","), ...(state && !state.ok ? state.values : {}) };
  return <Fields key={formKey(state)} {...{ id, v, action, pending, state, errors, linkGroups, returnTo, cancelHref, activityId }} />;
}

function Fields({
  id,
  v,
  action,
  pending,
  state,
  errors,
  linkGroups,
  returnTo,
  cancelHref,
  activityId,
}: {
  id?: string;
  activityId?: string;
  v: ResourceValues & { links: string };
  action: (fd: FormData) => void;
  pending: boolean;
  state: LibraryFormState;
  errors?: Record<string, string[] | undefined>;
  linkGroups?: TargetGroup[];
  returnTo?: string;
  cancelHref: string;
}) {
  const [type, setType] = useState<ResourceTypeName>((RESOURCE_TYPES as readonly string[]).includes(v.type) ? (v.type as ResourceTypeName) : "LINK");
  const [fileError, setFileError] = useState<string | null>(null);
  const checked = new Set(v.links ? v.links.split(",") : []);
  const isFile = type === "FILE";
  const showUrl = type !== "NOTE" && !isFile;
  const showAuthor = type === "BOOK" || type === "COURSE";
  // An uploaded file keeps its type; a typed entry can't become a file.
  const editingFile = !!id && v.type === "FILE";
  const choices = id ? RESOURCE_TYPES.filter((t) => t !== "FILE") : RESOURCE_TYPES;
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {activityId && <input type="hidden" name="activityId" value={activityId} />}
      {state && !state.ok && <FormAlert tone="error">{state.error}</FormAlert>}

      {editingFile ? (
        <input type="hidden" name="type" value="FILE" />
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">What are you saving?</legend>
          <div className="flex flex-wrap gap-2">
            {choices.map((t) => (
              <label key={t} className={choice}>
                <input type="radio" name="type" value={t} defaultChecked={type === t} onChange={() => setType(t)} className="sr-only" />
                <ResourceTile type={t} size="sm" />
                {RESOURCE_TYPE_LABELS[t]}
              </label>
            ))}
          </div>
          <FieldMessage id="resource-type" errors={errors?.type} />
        </fieldset>
      )}

      {isFile && !id && (
        <div className="space-y-1.5">
          <label htmlFor="resource-file" className="block text-sm font-medium">
            Choose a file
          </label>
          <input
            id="resource-file"
            name="file"
            type="file"
            accept={LIBRARY_FILE_ACCEPT}
            required
            aria-invalid={fileError || errors?.file ? true : undefined}
            aria-describedby={fileError || errors?.file ? "resource-file-error" : "resource-file-hint"}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              setFileError(f && f.size > LIBRARY_MAX_FILE_BYTES ? `That file is ${formatBytes(f.size)}. The limit is 20 MB.` : null);
            }}
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-surface-muted"
          />
          <FieldMessage
            id="resource-file"
            errors={fileError ? [fileError] : errors?.file}
            hint="PDF, Word (.docx), PNG, JPEG, WebP, plain text (.txt) or Markdown (.md), up to 20 MB. Only you can open it. The text of PDFs, Word, text and Markdown files is read without AI."
          />
        </div>
      )}

      {showUrl && (
        <TextField
          label="Web address"
          name="url"
          id="resource-url"
          type="url"
          inputMode="url"
          defaultValue={v.url}
          maxLength={2000}
          required={type === "LINK" || type === "COURSE" || type === "YOUTUBE"}
          errors={errors?.url}
          hint={URL_HINT[type]}
        />
      )}
      <TextField
        label="Title"
        name="title"
        id="resource-title"
        defaultValue={v.title}
        maxLength={200}
        required={!isFile && (!showUrl || type === "BOOK" || type === "OTHER")}
        errors={errors?.title}
        hint={isFile ? "Leave it empty to use the file's name." : showUrl ? "Leave it empty to use the web address. CoursePilot doesn't open the page to look up its title." : undefined}
      />
      {showAuthor && (
        <TextField label={type === "BOOK" ? "Author" : "Provider"} name="author" id="resource-author" defaultValue={v.author} maxLength={150} errors={errors?.author} hint="Optional." />
      )}
      {type === "NOTE" ? (
        <NoteEditor defaultValue={v.description} errors={errors?.description} />
      ) : (
        <TextAreaField
          label="Description"
          name="description"
          id="resource-description"
          defaultValue={v.description}
          rows={3}
          maxLength={DESCRIPTION_MAX_LENGTH}
          errors={errors?.description}
          hint="Optional. Why it's useful, or what to read first."
        />
      )}

      {linkGroups && linkGroups.some((g) => g.options.length > 0) && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Link it to</legend>
          <p className="text-xs text-muted-foreground">Optional. You can add or remove links later on the entry&apos;s page, including links to topics.</p>
          {linkGroups
            .filter((g) => g.options.length > 0)
            .map((g) => (
              <div key={g.label} className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">{g.label}</p>
                <div className="flex flex-wrap gap-2">
                  {g.options.map((o) => (
                    <label key={o.value} className={choice}>
                      <input type="checkbox" name="link" value={o.value} defaultChecked={checked.has(o.value)} className="size-4 accent-[var(--primary)]" />
                      {o.label}
                    </label>
                  ))}
                </div>
              </div>
            ))}
        </fieldset>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={pending || (isFile && !!fileError)} className={buttonStyles.primary}>
          {pending ? (isFile && !id ? "Uploading…" : "Saving…") : id ? "Save changes" : isFile ? "Upload to Library" : "Save to Library"}
        </button>
        <Link href={cancelHref} className={buttonStyles.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

const tab =
  "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-sm";

/**
 * A note's text in Markdown, with a preview (H4, ADR-040). The textarea stays
 * in the form while the preview shows, so what is saved is always what was typed.
 */
function NoteEditor({ defaultValue, errors }: { defaultValue: string; errors?: string[] }) {
  const [text, setText] = useState(defaultValue);
  const [preview, setPreview] = useState(false);
  const invalid = !!errors?.length;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label htmlFor="resource-description" className="block text-sm font-medium">
          Note
        </label>
        <div className="flex gap-1 rounded-lg bg-surface-muted p-1">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={tab}>
            Write
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={tab}>
            Preview
          </button>
        </div>
      </div>
      <textarea
        id="resource-description"
        name="description"
        rows={14}
        maxLength={NOTE_MAX_LENGTH}
        value={text}
        onChange={(e) => setText(e.target.value)}
        hidden={preview}
        className={cn(inputStyles, "font-mono text-[0.8125rem] leading-relaxed")}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? "resource-description-error" : "resource-description-hint"}
      />
      {preview && (
        <section aria-label="Preview of the note" className="min-h-40 rounded-lg border border-border bg-surface p-4">
          {text.trim() ? <Markdown>{text}</Markdown> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
        </section>
      )}
      <FieldMessage
        id="resource-description"
        errors={errors}
        hint="Markdown works: # heading, **bold**, *italic*, - list, 1. list, `code`, [link](https://…), > quote and tables. Pictures show as links. Up to 50,000 characters."
      />
    </div>
  );
}

export function LinkTargetForm({ resourceId, groups }: { resourceId: string; groups: TargetGroup[] }) {
  const [state, action, pending] = useActionState<LibraryFormState, FormData>(linkResourceAction, undefined);
  const errors = state && !state.ok ? (state.fieldErrors?.target ?? [state.error]) : undefined;
  return (
    <form key={formKey(state)} action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
      <input type="hidden" name="resourceId" value={resourceId} />
      <div className="min-w-0 flex-1 space-y-1.5">
        <label htmlFor="link-target" className="block text-sm font-medium">
          Link to
        </label>
        <select id="link-target" name="target" defaultValue="" className={inputStyles} aria-invalid={errors ? true : undefined} aria-describedby={errors ? "link-target-error" : undefined}>
          <option value="">Choose a space, course or topic</option>
          {groups
            .filter((g) => g.options.length > 0)
            .map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
        </select>
        <FieldMessage id="link-target" errors={errors} />
      </div>
      <button type="submit" disabled={pending} className={cn(buttonStyles.secondary, "sm:mt-7")}>
        {pending ? "Linking…" : "Link"}
      </button>
      {state?.ok && (
        <p role="status" className="text-xs text-success sm:mt-9">
          Linked.
        </p>
      )}
    </form>
  );
}

/** The dashboard's Quick Capture box (L6). Saves straight to the Library and confirms in place. */
export function QuickCaptureForm() {
  const [state, action, pending] = useActionState<QuickCaptureState, FormData>(quickCaptureAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors?.text : undefined;
  const saved = state?.ok ? state.data : null;
  return (
    <form key={formKey(state)} action={action} className="space-y-2" noValidate>
      <label htmlFor="quick-capture" className="sr-only">
        Paste a link or type a title
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="quick-capture"
          name="text"
          type="text"
          inputMode="url"
          autoComplete="off"
          maxLength={2000}
          defaultValue={state && !state.ok ? (state.values?.text ?? "") : ""}
          placeholder="Paste a link or type a title"
          aria-invalid={errors ? true : undefined}
          aria-describedby={errors ? "quick-capture-error" : "quick-capture-hint"}
          className={inputStyles}
        />
        <button type="submit" disabled={pending} className={cn(buttonStyles.primary, "shrink-0")}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      <FieldMessage id="quick-capture" errors={errors} hint={saved ? undefined : "Links and YouTube videos are recognised. Anything else is kept as text you can sort out later."} />
      {saved && (
        <p role="status" className="text-sm">
          <span className="text-success">Saved to your Library{saved.type === "YOUTUBE" ? " as a video" : saved.type === "LINK" ? " as a link" : ""}:</span>{" "}
          <Link href={`/library/${saved.id}`} className="font-medium text-primary hover:underline">
            {saved.title}
          </Link>
          <span className="text-muted-foreground"> · </span>
          <Link href={`/library/${saved.id}/edit`} className="text-primary hover:underline">
            Add details
          </Link>
        </p>
      )}
    </form>
  );
}
