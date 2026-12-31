import { palette } from "./tokens";
import { contrast } from "./color";
import colors from "../../content/art/palette.json";
import "./reference.css";
const shots = import.meta.glob<string>("../../docs/art/frames/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
document.title = "Luminous Ink Realism · Art bible";
document.body.className = "reference";
document.body.innerHTML =
  '<main><header>THE UNWRITTEN EXPANSE　 /　 ART DIRECTION</header><h1>Luminous Ink Realism</h1><p>Veilspine Reach　·　Production reference</p><h2>Colour and contrast</h2><section></section><h2>Golden Frames</h2><footer><a href="/">Return to the Reach →</a></footer></main>';
for (const name of Object.keys(palette) as (keyof typeof palette)[]) {
  const { role, rule, on } = colors[name],
    card = document.createElement("article");
  card.innerHTML =
    "<div></div><strong></strong><code></code><p></p><small></small>";
  card.querySelector("div")!.style.background = palette[name];
  card.querySelector("strong")!.textContent = role;
  card.querySelector("code")!.textContent = palette[name];
  card.querySelector("p")!.textContent = rule;
  card.querySelector("small")!.textContent =
    on
      .map((bg) => {
        const ratio = contrast(
          palette[name],
          palette[bg as keyof typeof palette],
        );
        return (
          "On " +
          bg +
          " · " +
          ratio.toFixed(2) +
          "∶1 " +
          (ratio >= 4.5 ? "AA" : "FAIL")
        );
      })
      .join("\n") || "Decorative only";
  document.querySelector("section")!.append(card);
}
for (const path of Object.keys(shots).sort()) {
  const [title, ...body] = shots[path].trim().split("\n");
  const d = document.createElement("details");
  d.innerHTML = "<summary></summary><p></p>";
  d.firstChild!.textContent = title.slice(2);
  d.lastChild!.textContent = body.join("\n").trim();
  document.querySelector("footer")!.before(d);
}
