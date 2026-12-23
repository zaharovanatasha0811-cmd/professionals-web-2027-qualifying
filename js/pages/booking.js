import { fetchSitesData } from "../api.js";
import { dateStrToUtcMs, formatDateRu, formatPrice, getNightDates } from "../calc.js";
import {
  clearUserDrafts,
  generateBookingNumber,
  getBookings,
  getUserDrafts,
  removeDraft,
  saveBookings,
} from "../storage.js";
import {
  initHeader,
  requireAuth,
  setupDialog,
  showToast,
  updateDraftsCounter,
} from "../ui.js";

const emptyEl = document.getElementById("drafts-empty");
const contentEl = document.getElementById("drafts-content");
const listEl = document.getElementById("drafts-list");
const totalEl = document.getElementById("drafts-total");
const form = document.getElementById("checkout-form");
const phoneInput = document.getElementById("booking-phone");
const phoneErr = document.getElementById("booking-phone-error");
const commentInput = document.getElementById("booking-comment");

const confirmDialog = document.getElementById("confirm-dialog");
const confirmBody = document.getElementById("confirm-body");
const confirmFooter = document.getElementById("confirm-footer");
const confirmClose = document.getElementById("confirm-close");
const confirmCancel = document.getElementById("confirm-cancel");
const confirmSubmit = document.getElementById("confirm-submit");

let currentUser = null;
let sitesMap = new Map();
let dialogApi = null;

function setPhoneError(message) {
  if (message) {
    phoneInput.setAttribute("aria-invalid", "true");
    phoneErr.textContent = message;
  } else {
    phoneInput.removeAttribute("aria-invalid");
    phoneErr.textContent = "";
  }
}

function renderDrafts() {
  const drafts = getUserDrafts(currentUser.id);
  updateDraftsCounter();

  if (drafts.length === 0) {
    emptyEl.hidden = false;
    contentEl.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  contentEl.hidden = false;

  let total = 0;
  listEl.innerHTML = "";

  for (const draft of drafts) {
    total += Number(draft.total) || 0;
    const item = document.createElement("article");
    item.className = "booking-item";

    const servicesText =
      Array.isArray(draft.services) && draft.services.length > 0
        ? draft.services.join(", ")
        : "Без доп. услуг";

    item.innerHTML = `
      <div>
        <h2 style="margin-bottom: 4px; font-size: 1.15rem;">${draft.siteTitle}</h2>
        <p style="margin: 0;">${formatDateRu(draft.checkIn)} — ${formatDateRu(draft.checkOut)} (${draft.nights} ноч., гостей: ${draft.guests})</p>
        <p style="margin: 4px 0 0; font-size: 0.9rem;">Услуги: ${servicesText}</p>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        <strong>${formatPrice(draft.total)}</strong>
        <button type="button" class="btn btn--danger" data-remove-id="${draft.id}">Удалить</button>
      </div>
    `;

    item.querySelector("[data-remove-id]").addEventListener("click", () => {
      removeDraft(draft.id, currentUser.id);
      renderDrafts();
      showToast("Черновик удалён", "info");
    });

    listEl.appendChild(item);
  }

  totalEl.textContent = formatPrice(total);
}

function hasDateConflict(draft, allBookings) {
  const site = sitesMap.get(Number(draft.siteId));
  const booked = new Set(site && Array.isArray(site.booked) ? site.booked : []);

  for (const booking of allBookings) {
    if (booking.status === "cancelled") continue;
    if (Number(booking.siteId) !== Number(draft.siteId)) continue;
    const dates = getNightDates(booking.checkIn, Number(booking.nights) || 0);
    for (const d of dates) booked.add(d);
  }

  const wanted = getNightDates(draft.checkIn, Number(draft.nights) || 0);
  return wanted.some((d) => booked.has(d));
}

function hasInternalDraftConflict(drafts) {
  const usedBySite = new Map();
  for (const draft of drafts) {
    const key = Number(draft.siteId);
    if (!usedBySite.has(key)) usedBySite.set(key, new Set());
    const set = usedBySite.get(key);
    for (const d of getNightDates(draft.checkIn, Number(draft.nights) || 0)) {
      if (set.has(d)) return true;
      set.add(d);
    }
  }
  return false;
}

function openConfirmSummary(drafts, phone, comment) {
  const total = drafts.reduce((sum, d) => sum + (Number(d.total) || 0), 0);

  confirmBody.innerHTML = `
    <div style="display: grid; gap: 10px;">
      ${drafts
        .map(
          (d) =>
            `<div class="price-breakdown__row"><span>${d.siteTitle} (${d.checkIn} — ${d.checkOut})</span><strong>${formatPrice(d.total)}</strong></div>`
        )
        .join("")}
      <div class="price-breakdown__row price-breakdown__total"><span>Итого</span><span>${formatPrice(total)}</span></div>
      <p style="margin: 0; font-size: 0.9rem;">Телефон: ${phone}</p>
      ${comment ? `<p style="margin: 0; font-size: 0.9rem;">Комментарий: ${comment}</p>` : ""}
    </div>
  `;

  confirmCancel.hidden = false;
  confirmSubmit.hidden = false;
  dialogApi.open();
}

function showBookingSuccess(created) {
  const numbers = created.map((b) => b.number).join(", ");
  confirmBody.innerHTML = `
    <p>Бронирование успешно создано!</p>
    <p><strong>Номер:</strong> ${numbers}</p>
    <p><strong>Статус:</strong> <span class="badge badge--pending">Ожидает подтверждения</span></p>
  `;
  confirmCancel.hidden = true;
  confirmSubmit.hidden = true;

  const existingLink = confirmFooter.querySelector(".js-to-bookings");
  if (!existingLink) {
    const link = document.createElement("a");
    link.className = "btn btn--primary js-to-bookings";
    link.href = "my-bookings.html";
    link.textContent = "Перейти к броням";
    confirmFooter.appendChild(link);
  }
}

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  await initHeader();

  try {
    const data = await fetchSitesData({ minDelayMs: 0 });
    sitesMap = new Map(data.sites.map((s) => [Number(s.id), s]));
  } catch (err) {
    showToast(err.message, "error");
  }

  phoneInput.value = currentUser.phone || "";
  dialogApi = setupDialog(confirmDialog);

  confirmClose.addEventListener("click", () => dialogApi.close());
  confirmCancel.addEventListener("click", () => dialogApi.close());

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const drafts = getUserDrafts(currentUser.id);
    if (drafts.length === 0) {
      showToast("Добавьте хотя бы одну площадку", "error");
      return;
    }

    const phone = phoneInput.value.trim();
    if (!/^\+7 \d{3} \d{3}-\d{2}-\d{2}$/.test(phone)) {
      setPhoneError("Введите телефон в формате +7 XXX XXX-XX-XX");
      showToast("Проверьте контактный телефон", "error");
      return;
    }
    setPhoneError("");

    const oldLink = confirmFooter.querySelector(".js-to-bookings");
    if (oldLink) oldLink.remove();

    openConfirmSummary(drafts, phone, commentInput.value.trim());
  });

  confirmSubmit.addEventListener("click", () => {
    const drafts = getUserDrafts(currentUser.id);
    const allBookings = getBookings();

    if (hasInternalDraftConflict(drafts)) {
      dialogApi.close();
      showToast("В черновиках пересекаются даты одной площадки", "error");
      return;
    }

    for (const draft of drafts) {
      if (hasDateConflict(draft, allBookings)) {
        dialogApi.close();
        showToast(
          `Даты для «${draft.siteTitle}» уже заняты. Удалите черновик и выберите другие ночи.`,
          "error",
          5000
        );
        return;
      }
    }

    const phone = phoneInput.value.trim();
    const comment = commentInput.value.trim();
    const created = [];

    for (const draft of drafts) {
      const booking = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        number: generateBookingNumber(allBookings),
        userId: currentUser.id,
        siteId: draft.siteId,
        siteTitle: draft.siteTitle,
        checkIn: draft.checkIn,
        checkOut: draft.checkOut,
        nights: draft.nights,
        guests: draft.guests,
        services: draft.services || [],
        breakdown: draft.breakdown || null,
        total: draft.total,
        phone,
        comment,
        status: "pending",
        cancelReason: "",
        createdAt: new Date().toISOString(),
        createdMs: dateStrToUtcMs(draft.checkIn),
      };
      allBookings.push(booking);
      created.push(booking);
    }

    saveBookings(allBookings);
    clearUserDrafts(currentUser.id);
    renderDrafts();
    showBookingSuccess(created);
    showToast("Бронирование оформлено", "success");
  });

  renderDrafts();
}

init();
