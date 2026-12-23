import type { Block } from "./index";
const splits = [0, 25, 50, 75, 100];
export function widgetCSS(blocks: Block[]) {
  let css = "";
  const has = (kind: Block["widget"]) => blocks.some((b) => b.widget === kind);
  if (has("slider"))
    css +=
      ".flow-compare{min-width:0;margin:0;border:0;padding:0}.flow-compare label{display:inline-flex;align-items:center;min-height:44px;padding-inline:.35em;cursor:pointer}.flow-compare label:has(:checked){box-shadow:inset 0 -3px currentColor}.flow-pair{display:grid;isolation:isolate}.flow-pair>*{grid-area:1/1;min-width:0}.flow-pair img{width:100%;height:100%;object-fit:cover}.flow-pair>*+*{clip-path:inset(0 var(--cut,50%) 0 0);z-index:1}" +
      splits
        .map(
          (n) =>
            '.flow-compare:has(>label>input[value="' +
            n +
            '"]:checked)>.flow-pair{--cut:' +
            (100 - n) +
            "%}",
        )
        .join("");
  if (has("tabs"))
    css +=
      ".flow-tabs{display:flex;align-items:baseline;flex-wrap:wrap;gap:.5rem}.flow-tabs>label{padding:.5em;cursor:pointer;display:flex;gap:.3em;align-items:center}.flow-tabs>label:has(:checked){box-shadow:inset 0 -3px currentColor}.flow-tabs>label:focus-within{outline:2px solid currentColor}.flow-tabs>.flow-panel{order:1;width:100%}.flow-tabs>label:not(:has(:checked))+.flow-panel{display:none}";
  if (has("carousel"))
    css +=
      ".flow-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:1rem;overscroll-behavior-inline:contain}.flow-slide{scroll-snap-align:start;flex:0 0 100%;min-width:0}.flow-steps{display:flex;flex-wrap:wrap;gap:.4rem;margin-block:.5em}.flow-steps a{display:grid;place-items:center;min-width:44px;min-height:44px;border:1px solid currentColor;border-radius:50%}.flow-slide:target{outline:2px solid currentColor;outline-offset:-3px}";
  if (has("dialog") || has("lightbox"))
    css +=
      ".flow-dialog{max-width:min(92vw,60rem);max-height:90dvh;overflow:auto;border:0;border-radius:1rem;padding:1.5rem;color:inherit}.flow-dialog::backdrop{background:#091226a8}.flow-action{font:inherit;border-radius:.4rem;padding:.55em 1em;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer}.flow-dialog>.flow-action{display:block;margin-inline-start:auto}.flow-dialog img{max-height:72dvh;object-fit:contain}";
  return css;
}
export function widgetHTML(
  b: Block,
  blocks: Block[],
  attrs: string,
  html: (child: Block) => string,
  escape: (text: string) => string,
) {
  const direct = blocks.filter((c) => c.parent === b.id);
  const title = escape(b.label || b.text || "Information");
  const id = "flow-" + b.id;
  if (b.widget === "dialog" || b.widget === "lightbox") {
    return (
      "<div" +
      attrs +
      '><button type="button" class="flow-action" commandfor="' +
      id +
      '" command="show-modal" aria-haspopup="dialog">' +
      escape(b.text || "Open") +
      '</button><dialog class="flow-dialog" id="' +
      id +
      '" aria-label="' +
      title +
      '"><button class="flow-action" type="button" commandfor="' +
      id +
      '" command="close">Close</button>' +
      direct.map(html).join("") +
      "</dialog></div>"
    );
  }
  if (!direct.length) return;
  if (b.widget === "slider")
    return (
      "<div" +
      attrs +
      '><fieldset class="flow-compare"><legend>' +
      title +
      " · Reveal second image</legend>" +
      splits
        .map(
          (n) =>
            '<label><input type="radio" name="' +
            id +
            '" value="' +
            n +
            '"' +
            (n === 50 ? " checked" : "") +
            ">" +
            n +
            "%</label>",
        )
        .join("") +
      '<div class="flow-pair">' +
      direct.map(html).join("") +
      "</div></fieldset></div>"
    );
  if (b.widget === "tabs") {
    return (
      "<div" +
      attrs +
      ' class="flow-tabs" role="group" aria-label="' +
      title +
      '">' +
      direct
        .map((child, i) => {
          const heading = blocks.find(
            (x) => x.parent === child.id && (x.tag === "h2" || x.tag === "h3"),
          );
          const text = escape(
            child.label || heading?.text || child.text || "Panel " + (i + 1),
          );
          const panel = id + "-" + i;
          return (
            '<label><input type="radio" name="' +
            id +
            '" aria-controls="' +
            panel +
            '"' +
            (i === 0 ? " checked" : "") +
            ">" +
            text +
            '</label><div class="flow-panel" role="region" aria-label="' +
            text +
            '" id="' +
            panel +
            '">' +
            html(child) +
            "</div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  if (b.widget === "carousel") {
    const steps = direct
      .map(
        (_, i) =>
          '<a href="#' +
          id +
          "-" +
          i +
          '" aria-label="Slide ' +
          (i + 1) +
          '">' +
          (i + 1) +
          "</a>",
      )
      .join("");
    const slides = direct
      .map(
        (child, i) =>
          '<div class="flow-slide" role="group" aria-label="' +
          (i + 1) +
          " of " +
          direct.length +
          '" tabindex="-1" id="' +
          id +
          "-" +
          i +
          '">' +
          html(child) +
          "</div>",
      )
      .join("");
    return (
      "<section" +
      attrs +
      ' aria-roledescription="carousel" aria-label="' +
      title +
      '"><div class="flow-track" tabindex="0">' +
      slides +
      '</div><nav class="flow-steps" aria-label="Choose slide">' +
      steps +
      "</nav></section>"
    );
  }
}
