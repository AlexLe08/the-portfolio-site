"use client";

import type { ContentFormState } from "@/app/admin/content/actions";
import { SaveStatus } from "@/components/SaveStatus";
import { type SaveAction, useSaveAction } from "@/lib/use-save-action";

type Props = {
  // updateContent bound to this key.
  action: SaveAction<ContentFormState>;
  contentKey: string;
  description: string;
  value: string;
  fallback: string;
  // False when the key has no row yet and the site shows the fallback.
  isSet: boolean;
  // A setting with fixed values: radio buttons instead of a text field.
  options?: readonly { value: string; label: string }[];
};

// One form per key, matching PUT /content/{key}: each save stands alone,
// so a failure can never leave it unclear which values were saved.
export function ContentField({ action, contentKey, description, value, fallback, isSet, options }: Props) {
  const { state, pending, onSubmit } = useSaveAction(action);
  const id = `content-${contentKey.replaceAll(".", "-")}`;
  const markdown = contentKey.endsWith("intro");
  const multiline = markdown || fallback.length > 60;

  // After a save the page isn't re-fetched, so compare against what was
  // just saved rather than the value the page loaded with.
  const saved = state && "saved" in state ? state.saved : undefined;
  const current = saved ?? value;
  const builtIn = options ? "built-in setting" : "built-in text";
  const notes = [];
  if (!isSet && saved === undefined) {
    notes.push(`Not saved yet: the site uses this ${builtIn}.`);
  } else if (current !== fallback) {
    notes.push(`Differs from the ${builtIn} in lib/content.ts, which applies during outages. Update it there too.`);
  }
  const describedBy = notes.length ? `${id}-notes` : undefined;
  const heading = (
    <>
      <span className="content-field__key">{contentKey}</span> {description}
      {markdown && " (markdown)"}
    </>
  );

  return (
    <form onSubmit={onSubmit} className="content-field">
      {options ? (
        // Arrow keys move between the radios, which share the field's name.
        <fieldset className="form-choices" aria-describedby={describedBy}>
          <legend className="form-label">{heading}</legend>
          {options.map((option) => (
            <div className="form-check" key={option.value}>
              <input
                type="radio"
                id={`${id}-${option.value}`}
                name="value"
                value={option.value}
                required
                defaultChecked={value === option.value}
              />
              <label htmlFor={`${id}-${option.value}`}>{option.label}</label>
            </div>
          ))}
        </fieldset>
      ) : (
        <>
          <label htmlFor={id} className="form-label">
            {heading}
          </label>
          {multiline ? (
            <textarea
              id={id}
              name="value"
              required
              rows={markdown ? 6 : 3}
              defaultValue={value}
              aria-describedby={describedBy}
              className="form-input form-textarea"
            />
          ) : (
            <input
              id={id}
              name="value"
              required
              defaultValue={value}
              aria-describedby={describedBy}
              className="form-input"
            />
          )}
        </>
      )}
      {notes.length > 0 && (
        <p id={`${id}-notes`} className="form-help">
          {notes.join(" ")}
        </p>
      )}

      <SaveStatus state={state} pending={pending} />

      <div className="form-actions">
        <button type="submit" className="form-button" disabled={pending}>
          {pending ? "Saving…" : "Save"}
          <span className="visually-hidden"> {contentKey}</span>
        </button>
      </div>
    </form>
  );
}
