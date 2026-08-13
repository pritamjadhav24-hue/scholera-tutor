const statusElement = document.querySelector("#app-status");
const dependencyMessage = document.querySelector("#dependency-message");

const dependenciesReady =
  typeof window.marked !== "undefined" &&
  typeof window.katex !== "undefined" &&
  typeof window.renderMathInElement !== "undefined";

if (dependenciesReady) {
  statusElement.textContent = "Tutor workspace ready";
  dependencyMessage.textContent =
    "Marked.js and KaTeX loaded successfully. The app is ready for Phase 2.";
} else {
  statusElement.textContent = "Dependency check needed";
  dependencyMessage.textContent =
    "One or more CDN dependencies did not load. Check your internet connection and refresh the page.";
  console.warn("CDN dependency check failed.", {
    marked: typeof window.marked,
    katex: typeof window.katex,
    renderMathInElement: typeof window.renderMathInElement,
  });
}
