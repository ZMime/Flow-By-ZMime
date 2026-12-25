import { useState, useEffect } from "react";
import { can, type Site } from "../../packages/core";
import type { Design } from "../../packages/engine/design";
import { contrast } from "../../packages/engine/seo";
import { api, useTask, Submit } from "./ui";
const palettes = [
  {
    name: "Forest",
    light: "#143427",
    paper: "#f0f8ef",
    dark: "#e7fce8",
    night: "#10271c",
  },
  {
    name: "Iris",
    light: "#39285e",
    paper: "#f9f6ff",
    dark: "#f8eeff",
    night: "#241932",
  },
  {
    name: "Clay",
    light: "#662911",
    paper: "#fff6ed",
    dark: "#ffe9d4",
    night: "#372015",
  },
];
type Colors = (typeof palettes)[number];

export default function Themes({ site, base }: { site: Site; base: string }) {
  const [design, set] = useState<Design>();
  const [palette, choose] = useState<Colors>(palettes[0]);
  const [selected, pick] = useState("");
  const [message, notify] = useState("");
  const { run, busy, error } = useTask();
  const edit = can(site.role, "edit");
  const load = () =>
    run(async () => {
      set(await api(base + "design"));
      pick("");
      notify("");
    });
  useEffect(() => {
    void load();
  }, [base]);
  const lib = design?.data;
  const choices =
    lib?.classes.filter(
      (s) =>
        !s.retired &&
        s.backgroundToken &&
        s.colorToken &&
        s.backgroundToken !== s.colorToken,
    ) ?? [];
  const current = choices.find((s) => s.id === selected);
  const valid =
    contrast(palette.light, palette.paper) >= 4.5 &&
    contrast(palette.dark, palette.night) >= 4.5;
  const show = (title: string, color: string, backgroundColor: string) => (
    <div className="listing" style={{ color, backgroundColor }}>
      <strong>
        {title} · {palette.name}
      </strong>
      <span>
        Sample text · {contrast(color, backgroundColor).toFixed(2)} to 1
      </span>
    </div>
  );
  return (
    <section>
      <div className="spread">
        <h2>Website themes</h2>
        <button disabled={busy} onClick={load}>
          Refresh themes
        </button>
      </div>
      <p>
        Pair a text color with a background for light and dark screens. Apply
        the resulting shared style to elements in the designer. Local colors
        override shared styles.
      </p>
      {error}
      {message && <p role="status">{message}</p>}
      {lib && design && (
        <>
          <label>
            Website palette
            <select
              disabled={busy}
              value={selected}
              onChange={(e) => {
                const id = e.target.value,
                  style = choices.find((s) => s.id === id);
                pick(id);
                notify("");
                if (!style) {
                  choose(palettes[0]);
                  return;
                }
                const ink = lib.tokens.find((t) => t.id === style.colorToken)!,
                  paper = lib.tokens.find(
                    (t) => t.id === style.backgroundToken,
                  )!;
                choose({
                  name: style.name,
                  light: ink.color,
                  paper: paper.color,
                  dark: ink.darkColor ?? ink.color,
                  night: paper.darkColor ?? paper.color,
                });
              }}
            >
              <option value="">
                {edit ? "New shared style" : "Preview presets"}
              </option>
              {choices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            {palettes.map((p) => (
              <button
                disabled={busy}
                key={p.name}
                onClick={() => choose({ ...p, name: current?.name ?? p.name })}
              >
                Preview {p.name}
              </button>
            ))}
          </div>
          {show("Light", palette.light, palette.paper)}
          {show("Dark", palette.dark, palette.night)}
          {edit && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                notify("");
                void run(async () => {
                  if (!valid)
                    throw Error("Choose stronger contrast in both previews.");
                  const name = palette.name.trim();
                  if (!name) throw Error("Name the shared style.");
                  if (
                    !current &&
                    (lib.classes.some((c) => c.name === name) ||
                      lib.tokens.some((t) =>
                        [name + " text", name + " background"].includes(t.name),
                      ))
                  )
                    throw Error(
                      "That style or color name already exists. Choose a different name.",
                    );
                  if (
                    !current &&
                    (lib.classes.length >= 60 || lib.tokens.length > 48)
                  )
                    throw Error(
                      "A new palette needs two available colors and one shared style.",
                    );
                  if (
                    current &&
                    !confirm(
                      "Update both color tokens everywhere they are used on this website? Published releases stay unchanged.",
                    )
                  )
                    return;
                  const colorToken = current?.colorToken ?? crypto.randomUUID(),
                    backgroundToken =
                      current?.backgroundToken ?? crypto.randomUUID();
                  const ink = { color: palette.light, darkColor: palette.dark },
                    paper = { color: palette.paper, darkColor: palette.night };
                  const tokens = current
                    ? lib.tokens.map((t) =>
                        t.id === colorToken
                          ? { ...t, ...ink }
                          : t.id === backgroundToken
                            ? { ...t, ...paper }
                            : t,
                      )
                    : [
                        ...lib.tokens,
                        { id: colorToken, name: name + " text", ...ink },
                        {
                          id: backgroundToken,
                          name: name + " background",
                          ...paper,
                        },
                      ];
                  const style = current ?? {
                    id: crypto.randomUUID(),
                    name,
                    colorToken,
                    backgroundToken,
                    style: {},
                    tablet: {},
                    mobile: {},
                  };
                  set(
                    await api(base + "design", {
                      version: design.version,
                      data: {
                        ...lib,
                        classes: current
                          ? lib.classes
                          : [...lib.classes, style],
                        tokens,
                      },
                    }),
                  );
                  pick(style.id);
                  choose({ ...palette, name });
                  notify(
                    "Saved " + name + " in this website’s design library.",
                  );
                });
              }}
            >
              <fieldset disabled={busy}>
                {!current && (
                  <label>
                    Shared style name
                    <input
                      required
                      maxLength={65}
                      value={palette.name}
                      onChange={(e) =>
                        choose({ ...palette, name: e.target.value })
                      }
                    />
                  </label>
                )}
                <div className="row">
                  {(
                    [
                      ["light", "Light text"],
                      ["paper", "Light background"],
                      ["dark", "Dark text"],
                      ["night", "Dark background"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="color"
                        value={palette[key]}
                        onChange={(e) =>
                          choose({ ...palette, [key]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                </div>
                {!valid && (
                  <p role="alert">
                    The text and background need a contrast ratio of at least
                    4.5 to 1 in each preview.
                  </p>
                )}
                {current && (
                  <p>
                    Editing these colors changes all styles sharing these tokens
                    in this website’s drafts.
                  </p>
                )}
                <Submit busy={busy}>
                  {current ? "Update palette" : "Save palette"}
                </Submit>
              </fieldset>
            </form>
          )}
        </>
      )}
    </section>
  );
}
