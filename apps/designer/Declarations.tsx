import { useState } from "react";
import type { Style } from "../../packages/engine";
import { declarations } from "../../packages/engine/declarations";

export function Declarations({
  apply,
}: {
  apply: (changes: Style) => boolean;
}) {
  const [source, set] = useState("");
  const [saved, done] = useState(false);
  const parsed = declarations(source);
  return (
    <details>
      <summary>Paste CSS declarations</summary>
      <p>
        Apply styles to this element at the current breakpoint. Check contrast,
        visibility and layout before publishing. Selectors, external resources
        and scripts are blocked.
      </p>
      <label>
        CSS declarations
        <textarea
          rows={5}
          maxLength={4096}
          spellCheck={false}
          placeholder="padding: 12px; color: #234567;"
          value={source}
          onChange={(e) => {
            set(e.target.value);
            done(false);
          }}
        />
      </label>
      {parsed.error && <small role="alert">{parsed.error}</small>}
      {parsed.rows.length > 0 && (
        <pre
          aria-label="Validated declarations"
          style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
        >
          {parsed.rows.map(([key, v]) => (
            <span key={key}>
              <strong>{key}</strong>: <em>{v}</em>;{"\n"}
            </span>
          ))}
        </pre>
      )}
      <button
        type="button"
        disabled={!parsed.value}
        onClick={() => {
          if (parsed.value && apply(parsed.value)) {
            set("");
            done(true);
          }
        }}
      >
        Apply CSS
      </button>
      {saved && <small role="status">Styles applied to the draft.</small>}
    </details>
  );
}

import { parseHead, type HeadTags } from "../../packages/engine/head";
export function HeadEditor({
  value,
  apply,
}: {
  value?: HeadTags;
  apply: (tags: HeadTags) => boolean;
}) {
  const original = Object.entries(value ?? {})
    .map(
      ([name, content]) =>
        '<meta name="' + name + '" content="' + content + '">',
    )
    .join("\n");
  const [source, set] = useState(original);
  const parsed = parseHead(source);
  return (
    <details>
      <summary>Page head metadata</summary>
      <p>
        One meta tag per line. Use author, application-name, theme-color
        (six-digit hex) or color-scheme (light, dark or both). Changes affect
        browser appearance and can expose author names publicly. Scripts and
        external resources are blocked.
      </p>
      <label>
        Head tags
        <textarea
          rows={5}
          spellCheck={false}
          placeholder={'<meta name="theme-color" content="#245872">'}
          maxLength={1024}
          value={source}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {parsed ? (
        <pre
          aria-label="Validated metadata"
          style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
        >
          {Object.entries(parsed).map(([k, v]) => (
            <span key={k}>
              {"<meta name="}
              <strong>"{k}"</strong>
              {" content="}
              <em>"{v}"</em>
              {">\n"}
            </span>
          ))}
        </pre>
      ) : (
        <small role="alert">
          Check the tag format, names and values. Use each name once.
        </small>
      )}
      <button
        type="button"
        disabled={!parsed || original === source}
        onClick={() => parsed && apply(parsed)}
      >
        Apply metadata
      </button>
    </details>
  );
}
