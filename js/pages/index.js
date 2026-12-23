import { findNextNewMoon, formatDateRu } from "../calc.js";
import { initHeader } from "../ui.js";

initHeader();

const moonDateEl = document.getElementById("next-new-moon-date");
const moonIllumEl = document.getElementById("next-new-moon-illum");

if (moonDateEl && moonIllumEl) {
  const next = findNextNewMoon();
  if (next) {
    moonDateEl.textContent = formatDateRu(next.dateStr);
    moonIllumEl.textContent = `Освещённость Луны: ${next.illuminationRounded}%`;
  }
}
