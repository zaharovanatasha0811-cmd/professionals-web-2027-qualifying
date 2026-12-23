import { fetchSitesData } from "../api.js";
import {
  addDays,
  calculateBookingPrice,
  formatPrice,
  getNightDates,
  getTodayDateStr,
} from "../calc.js";
import { createCalendar } from "../calendar.js";
import { addDraft, getBookings, getCurrentUser } from "../storage.js";
import { initHeader, showToast, updateDraftsCounter } from "../ui.js";

const breadcrumbEl = document.getElementById("breadcrumb-title");
const titleEl = document.getElementById("site-title");
const regionEl = document.getElementById("site-region");
const bortleEl = document.getElementById("site-bortle");
const galleryEl = document.getElementById("site-gallery");
const lightboxesEl = document.getElementById("site-lightboxes");
const descEl = document.getElementById("site-description");
const specsEl = document.getElementById("site-specs");
const equipEl = document.getElementById("site-equipment");
const seasonSpringEl = document.getElementById("season-spring");
const seasonSummerEl = document.getElementById("season-summer");
const seasonAutumnEl = document.getElementById("season-autumn");

const calPrev = document.getElementById("cal-prev");
const calNext = document.getElementById("cal-next");
const calLabel = document.getElementById("cal-month-label");
const calGrid = document.getElementById("cal-grid");

const form = document.getElementById("booking-form");
const checkInInput = document.getElementById("check-in");
const checkInErr = document.getElementById("check-in-error");
const nightsInput = document.getElementById("nights");
const nightsErr = document.getElementById("nights-error");
const guestsInput = document.getElementById("guests");
const guestsErr = document.getElementById("guests-error");
const telescopeInput = document.getElementById("extra-telescope");
const telescopeLabel = document.getElementById("extra-telescope-label");
const telescopeText = document.getElementById("extra-telescope-text");
const guideInput = document.getElementById("extra-guide");
const transferInput = document.getElementById("extra-transfer");
const breakdownEl = document.getElementById("price-breakdown");

let currentSite = null;
let extrasData = null;
let bookedDates = new Set();
let calendarApi = null;

function setError(input, el, message) {
  if (!input || !el) return;
  if (message) {
    input.setAttribute("aria-invalid", "true");
    el.textContent = message;
  } else {
    input.removeAttribute("aria-invalid");
    el.textContent = "";
  }
}

function getAllBookedDatesForSite(site) {
  const set = new Set(Array.isArray(site.booked) ? site.booked : []);
  const bookings = getBookings();
  for (const b of bookings) {
    if (Number(b.siteId) !== Number(site.id)) continue;
    if (b.status === "cancelled") continue;
    const dates = getNightDates(b.checkIn, Number(b.nights) || 0);
    for (const d of dates) set.add(d);
  }
  return set;
}

function renderSeasonList(el, items) {
  if (!el) return;
  const list = Array.isArray(items) ? items : [];
  el.innerHTML = `<ul>${list.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function renderSite(site, extras) {
  document.title = `${site.title} — Звёздный приют`;
  breadcrumbEl.textContent = site.title;
  titleEl.textContent = site.title;
  regionEl.textContent = site.region;
  bortleEl.className = `badge badge--bortle-${site.bortle}`;
  bortleEl.textContent = `Бортль ${site.bortle}`;
  descEl.textContent = site.description;

  const images = Array.isArray(site.gallery) && site.gallery.length ? site.gallery : [site.image];
  galleryEl.innerHTML = images
    .map(
      (src, i) =>
        `<a class="gallery-item" href="#photo-${i + 1}"><img class="gallery-item__img" src="${src}" alt="${site.title} — фото ${i + 1}" width="400" height="300" ${i > 1 ? 'loading="lazy"' : ""}></a>`
    )
    .join("");

  lightboxesEl.innerHTML = images
    .map(
      (src, i) =>
        `<div class="lightbox" id="photo-${i + 1}"><div class="lightbox__content"><a class="btn btn--secondary lightbox__close" href="#gallery" aria-label="Закрыть">✕</a><img class="lightbox__img" src="${src}" alt="${site.title} — увеличенное фото ${i + 1}" width="900" height="600" loading="lazy"></div></div>`
    )
    .join("");

  specsEl.innerHTML = `
    <tr><th>Координаты</th><td>${site.coordinates.lat}, ${site.coordinates.lon}</td></tr>
    <tr><th>Высота</th><td>${site.altitude} м</td></tr>
    <tr><th>Класс неба</th><td>${site.bortle}</td></tr>
    <tr><th>Ясных ночей в году</th><td>${site.clear_nights}</td></tr>
    <tr><th>Температура</th><td>${site.temperature_c.min} °C … ${site.temperature_c.max} °C</td></tr>
    <tr><th>Вместимость</th><td>до ${site.capacity} гостей</td></tr>
  `;

  if (Array.isArray(site.telescopes) && site.telescopes.length > 0) {
    equipEl.innerHTML = `
      <table class="data-table equipment-table">
        <thead>
          <tr>
            <th>Телескоп</th>
            <th>Апертура</th>
            <th>Фокусное расстояние</th>
            <th>Аренда / ночь</th>
          </tr>
        </thead>
        <tbody>
          ${site.telescopes
            .map(
              (t) => `
            <tr>
              <td data-label="Телескоп">${t.title}</td>
              <td data-label="Апертура">${t.aperture_mm} мм</td>
              <td data-label="Фокусное расстояние">${t.focal_length_mm} мм</td>
              <td data-label="Аренда / ночь">${formatPrice(t.price)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  } else {
    equipEl.innerHTML = `<p>На этой площадке аренда телескопов недоступна — возьмите оптику с собой.</p>`;
  }

  renderSeasonList(seasonSpringEl, site.seasons?.spring);
  renderSeasonList(seasonSummerEl, site.seasons?.summer);
  renderSeasonList(seasonAutumnEl, site.seasons?.autumn_winter);

  guestsInput.max = String(site.capacity);
  const today = getTodayDateStr();
  checkInInput.min = addDays(today, 1);
  checkInInput.max = addDays(today, 365);

  if (site.telescope_price !== null && site.telescope_price > 0) {
    telescopeInput.disabled = false;
    telescopeText.textContent = `Аренда телескопа (${formatPrice(site.telescope_price)} / ночь)`;
    telescopeLabel.title = "";
  } else {
    telescopeInput.checked = false;
    telescopeInput.disabled = true;
    telescopeText.textContent = "Аренда телескопа (недоступно)";
    telescopeLabel.title = "На этой площадке нет телескопа в аренду";
  }

  const guideSpan = guideInput.nextElementSibling;
  if (guideSpan && extras?.guide) {
    guideSpan.textContent = `${extras.guide.title} (${formatPrice(extras.guide.price)})`;
  }
  const transferSpan = transferInput.nextElementSibling;
  if (transferSpan && extras?.transfer) {
    transferSpan.textContent = `${extras.transfer.title} (${formatPrice(extras.transfer.price)} / гость)`;
  }
}

function validateForm() {
  const today = getTodayDateStr();
  const minDate = addDays(today, 1);
  const maxDate = addDays(today, 365);
  let valid = true;

  const checkIn = checkInInput.value;
  if (!checkIn) {
    setError(checkInInput, checkInErr, "Выберите дату заезда");
    valid = false;
  } else if (checkIn < minDate || checkIn > maxDate) {
    setError(checkInInput, checkInErr, `Дата заезда: от ${minDate} до ${maxDate}`);
    valid = false;
  } else {
    setError(checkInInput, checkInErr, "");
  }

  const nights = Number(nightsInput.value);
  if (!Number.isInteger(nights) || nights < 1 || nights > 7) {
    setError(nightsInput, nightsErr, "Укажите от 1 до 7 ночей");
    valid = false;
  } else {
    setError(nightsInput, nightsErr, "");
  }

  const guests = Number(guestsInput.value);
  if (!Number.isInteger(guests) || guests < 1 || guests > currentSite.capacity) {
    setError(guestsInput, guestsErr, `От 1 до ${currentSite.capacity} гостей`);
    valid = false;
  } else {
    setError(guestsInput, guestsErr, "");
  }

  if (valid) {
    const dates = getNightDates(checkIn, nights);
    if (dates.some((d) => bookedDates.has(d))) {
      setError(checkInInput, checkInErr, "В выбранном диапазоне есть занятая ночь");
      valid = false;
    }
  }

  return valid;
}

function updatePriceBreakdown() {
  if (!currentSite || !extrasData) return;

  const checkIn = checkInInput.value;
  const nights = Number(nightsInput.value);
  const guests = Number(guestsInput.value);

  if (!checkIn || nights < 1 || nights > 7 || guests < 1 || guests > currentSite.capacity) {
    breakdownEl.innerHTML = `
      <div class="price-breakdown__row"><span>Проживание</span><span>—</span></div>
      <div class="price-breakdown__row price-breakdown__total"><span>Итого</span><span>—</span></div>
    `;
    return;
  }

  const calc = calculateBookingPrice({
    site: currentSite,
    extras: extrasData,
    checkIn,
    nights,
    guests,
    useTelescope: telescopeInput.checked,
    useGuide: guideInput.checked,
    useTransfer: transferInput.checked,
  });

  const rows = [
    `<div class="price-breakdown__row"><span>Проживание (${nights} ноч.)</span><span>${formatPrice(calc.baseTotal)}</span></div>`,
  ];

  if (calc.darkSkySurcharge > 0) {
    rows.push(
      `<div class="price-breakdown__row"><span>Надбавка «тёмное небо» +15% (${calc.newMoonNights} ноч.)</span><span>+${formatPrice(calc.darkSkySurcharge)}</span></div>`
    );
  }
  if (calc.discount > 0) {
    rows.push(
      `<div class="price-breakdown__row"><span>Скидка за 4+ ночи (−10%)</span><span>−${formatPrice(calc.discount)}</span></div>`
    );
  }
  if (calc.telescopeTotal > 0) {
    rows.push(
      `<div class="price-breakdown__row"><span>Аренда телескопа</span><span>${formatPrice(calc.telescopeTotal)}</span></div>`
    );
  }
  if (calc.guideTotal > 0) {
    rows.push(
      `<div class="price-breakdown__row"><span>Гид-астроном</span><span>${formatPrice(calc.guideTotal)}</span></div>`
    );
  }
  if (calc.transferTotal > 0) {
    rows.push(
      `<div class="price-breakdown__row"><span>Трансфер</span><span>${formatPrice(calc.transferTotal)}</span></div>`
    );
  }

  rows.push(
    `<div class="price-breakdown__row price-breakdown__total"><span>Итого</span><span>${formatPrice(calc.total)}</span></div>`
  );

  breakdownEl.innerHTML = rows.join("");
}

async function init() {
  await initHeader();

  const params = new URLSearchParams(window.location.search);
  const siteId = Number(params.get("id"));

  if (!siteId) {
    window.location.replace("404.html");
    return;
  }

  try {
    const data = await fetchSitesData({ minDelayMs: 0 });
    const site = data.sites.find((s) => Number(s.id) === siteId);
    if (!site) {
      window.location.replace("404.html");
      return;
    }

    currentSite = site;
    extrasData = data.extras;
    bookedDates = getAllBookedDatesForSite(site);

    renderSite(site, data.extras);

    calendarApi = createCalendar({
      prevBtn: calPrev,
      nextBtn: calNext,
      monthLabel: calLabel,
      gridEl: calGrid,
      bookedDates,
      onSelectRange(checkIn, nights) {
        checkInInput.value = checkIn;
        nightsInput.value = String(nights);
        validateForm();
        updatePriceBreakdown();
      },
      onInvalidRange(message) {
        checkInInput.value = "";
        showToast(message, "error");
        updatePriceBreakdown();
      },
    });

    const syncCalendar = () => {
      if (validateForm()) {
        calendarApi.setRange(checkInInput.value, Number(nightsInput.value));
      } else {
        calendarApi.clear();
      }
      updatePriceBreakdown();
    };

    checkInInput.addEventListener("change", syncCalendar);
    nightsInput.addEventListener("input", syncCalendar);
    guestsInput.addEventListener("input", () => {
      validateForm();
      updatePriceBreakdown();
    });
    telescopeInput.addEventListener("change", updatePriceBreakdown);
    guideInput.addEventListener("change", updatePriceBreakdown);
    transferInput.addEventListener("change", updatePriceBreakdown);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validateForm()) {
        showToast("Исправьте ошибки в форме бронирования", "error");
        return;
      }

      const user = getCurrentUser();
      if (!user) {
        const returnUrl = `site.html?id=${currentSite.id}`;
        window.location.href = `login.html?return=${encodeURIComponent(returnUrl)}`;
        return;
      }

      const checkIn = checkInInput.value;
      const nights = Number(nightsInput.value);
      const guests = Number(guestsInput.value);
      const checkOut = addDays(checkIn, nights);

      const calc = calculateBookingPrice({
        site: currentSite,
        extras: extrasData,
        checkIn,
        nights,
        guests,
        useTelescope: telescopeInput.checked,
        useGuide: guideInput.checked,
        useTransfer: transferInput.checked,
      });

      const services = [];
      if (telescopeInput.checked && currentSite.telescope_price) {
        services.push("Аренда телескопа");
      }
      if (guideInput.checked) services.push(extrasData.guide.title);
      if (transferInput.checked) services.push(extrasData.transfer.title);

      addDraft({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: user.id,
        siteId: currentSite.id,
        siteTitle: currentSite.title,
        checkIn,
        checkOut,
        nights,
        guests,
        services,
        breakdown: calc,
        total: calc.total,
      });

      updateDraftsCounter();
      showToast("Ночи добавлены в черновик брони", "success");
    });

    updatePriceBreakdown();
  } catch (err) {
    showToast(err.message, "error");
  }
}

init();
