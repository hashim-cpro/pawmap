// Splits [data-w] headline words into letter spans so they "hop" like the
// logo, and switches to render mode for export: ?s=N shows only canvas N.
document.querySelectorAll("[data-w]").forEach((el) => {
  const text = el.textContent;
  el.setAttribute("aria-label", text);
  el.innerHTML = [...text]
    .map((c) => `<span aria-hidden="true">${c === " " ? "&nbsp;" : c}</span>`)
    .join("");
});

const s = new URLSearchParams(location.search).get("s");
if (s) {
  document.body.classList.add("render");
  const canvases = document.querySelectorAll(".canvas");
  const el = canvases[Number(s) - 1];
  if (el) el.classList.add("on");
}
