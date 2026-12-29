const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const canvas = document.querySelector("#world");
const button = document.querySelector("#motion");

document.querySelector("#year").textContent = new Date().getFullYear();

// The words are readable straight away. The 3D world arrives when it's ready.
try {
  const { createScene } = await import("./scene.js");
  await document.fonts.ready;
  const world = await createScene(canvas, { still, full: new URLSearchParams(location.search).has("full") });
  root.classList.add("live");
  let paused = still;
  const label = () => { button.textContent = paused ? "Play motion" : "Pause motion"; };
  button.hidden = false; label();
  button.addEventListener("click", () => { paused = !paused; world.pause(paused); label(); });
} catch (error) {
  console.warn("Showing the still version", error);
  root.classList.add("no-world");
}
