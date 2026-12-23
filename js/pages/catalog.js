import { fetchSitesData } from "../api.js";
import { formatPrice } from "../calc.js";
import { initHeader } from "../ui.js";

const form = document.getElementById("catalog-filters");
const searchInput = document.getElementById("filter-search");
const bortleSelect = document.getElementById("filter-bortle");
const priceInput = document.getElementById("filter-price");
const priceValue = document.getElementById("filter-price-value");
const telescopeInput = document.getElementById("filter-telescope");
const sortSelect = document.getElementById("filter-sort");
const resetBtn = document.getElementById("filter-reset");
const countEl = document.getElementById("catalog-count");
const stateEl = document.getElementById("catalog-state");
const gridEl = document.getElementById("catalog-grid");
const template = document.getElementById("site-card-template");
const filtersDetails = document.getElementById("filters-details");

let allSites = [];

function syncDetailsViewport() {
  if (!filtersDetails) return;
  if (window.innerWidth <= 768) {
    filtersDetails.open = false;
  } else {
    filtersDetails.open = true;
  }
}

function getFiltersFromForm() {
  const types = Array.from(form.querySelectorAll('input[name="type"]:checked')).map(
    (el) => el.value
  );
  return {
    q: searchInput.value.trim(),
    bortle: Number(bortleSelect.value) || 5,
    maxPrice: Number(priceInput.value) || 9000,
    types,
    telescope: telescopeInput.checked,
    sort: sortSelect.value || "price-asc",
  };
}

function applyFiltersToForm(params) {
  searchInput.value = params.get("q") || "";
  bortleSelect.value = params.get("bortle") || "5";
  const maxPrice = params.get("maxPrice") || "9000";
  priceInput.value = maxPrice;
  priceValue.textContent = formatPrice(Number(maxPrice));
  telescopeInput.checked = params.get("telescope") === "1";
  sortSelect.value = params.get("sort") || "price-asc";

  const selectedTypes = new Set((params.get("type") || "").split(",").filter(Boolean));
  form.querySelectorAll('input[name="type"]').forEach((el) => {
    el.checked = selectedTypes.has(el.value);
  });
}

function writeFiltersToUrl(filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.bortle < 5) params.set("bortle", String(filters.bortle));
  if (filters.maxPrice < 9000) params.set("maxPrice", String(filters.maxPrice));
  if (filters.types.length > 0) params.set("type", filters.types.join(","));
  if (filters.telescope) params.set("telescope", "1");
  if (filters.sort !== "price-asc") params.set("sort", filters.sort);

  const query = params.toString();
  const url = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState(null, "", url);
}

function showState(html) {
  gridEl.innerHTML = "";
  stateEl.innerHTML = html;
  stateEl.hidden = false;
}

function hideState() {
  stateEl.hidden = true;
  stateEl.innerHTML = "";
}

function renderSites() {
  const filters = getFiltersFromForm();
  writeFiltersToUrl(filters);

  let filtered = allSites.filter((site) => {
    if (filters.q && !site.title.toLowerCase().includes(filters.q.toLowerCase())) {
      return false;
    }
    if (site.bortle > filters.bortle) return false;
    if (site.price > filters.maxPrice) return false;
    if (filters.types.length > 0 && !filters.types.includes(site.type)) return false;
    if (filters.telescope && site.telescope_price === null) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (filters.sort === "price-desc") return b.price - a.price;
    if (filters.sort === "title-asc") return a.title.localeCompare(b.title, "ru");
    if (filters.sort === "bortle-asc") return a.bortle - b.bortle || a.price - b.price;
    return a.price - b.price;
  });

  countEl.textContent = `Найдено площадок: ${filtered.length}`;

  if (filtered.length === 0) {
    showState(
      `<div class="state-box"><h2>Ничего не найдено</h2><p>Попробуйте изменить параметры фильтра.</p></div>`
    );
    return;
  }

  hideState();
  gridEl.innerHTML = "";
  const fragment = document.createDocumentFragment();

  for (const site of filtered) {
    const node = template.content.cloneNode(true);
    const img = node.querySelector(".site-card__img");
    img.src = site.image;
    img.alt = site.title;

    const badge = node.querySelector(".site-card__badge");
    badge.className = `badge badge--bortle-${site.bortle} site-card__badge`;
    badge.textContent = `Бортль ${site.bortle}`;

    node.querySelector(".site-card__title").textContent = site.title;
    node.querySelector(".site-card__region").textContent = site.region;
    node.querySelector(".site-card__altitude").textContent = `Высота: ${site.altitude} м`;
    node.querySelector(".site-card__price").textContent = `от ${formatPrice(site.price)}/ночь`;

    const more = node.querySelector(".site-card__more");
    more.href = `site.html?id=${site.id}`;
    const book = node.querySelector(".site-card__book");
    book.href = `site.html?id=${site.id}#booking-form`;

    fragment.appendChild(node);
  }

  gridEl.appendChild(fragment);
}

async function loadCatalog(simulateError = false) {
  showState(
    `<div class="state-box"><div class="loader"></div><p>Загрузка площадок…</p></div>`
  );
  countEl.textContent = "Загрузка…";

  try {
    const data = await fetchSitesData({ simulateError, minDelayMs: 600 });
    allSites = data.sites;
    renderSites();
  } catch (err) {
    countEl.textContent = "Ошибка загрузки";
    showState(
      `<div class="state-box"><h2>Ошибка загрузки</h2><p>${err.message}</p><button type="button" class="btn btn--primary" id="retry-btn">Повторить</button></div>`
    );
    const retryBtn = document.getElementById("retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        const params = new URLSearchParams(window.location.search);
        params.delete("error");
        const query = params.toString();
        window.history.replaceState(
          null,
          "",
          query ? `${window.location.pathname}?${query}` : window.location.pathname
        );
        loadCatalog(false);
      });
    }
  }
}

initHeader();
syncDetailsViewport();
window.addEventListener("resize", syncDetailsViewport);

const initialParams = new URLSearchParams(window.location.search);
applyFiltersToForm(initialParams);

priceInput.addEventListener("input", () => {
  priceValue.textContent = formatPrice(Number(priceInput.value));
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  renderSites();
});

form.addEventListener("change", () => {
  renderSites();
});

searchInput.addEventListener("input", () => {
  renderSites();
});

resetBtn.addEventListener("click", () => {
  setTimeout(() => {
    priceValue.textContent = formatPrice(9000);
    renderSites();
  }, 0);
});

loadCatalog(initialParams.get("error") === "1");
