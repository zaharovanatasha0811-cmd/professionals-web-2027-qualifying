import {
  dateStrToUtcMs,
  formatDateRu,
  formatPrice,
  getTodayDateStr,
} from "../calc.js";
import { getBookings, getUserBookings, saveBookings } from "../storage.js";
import { initHeader, requireAuth, setupDialog, showToast } from "../ui.js";

const STATUS_LABELS = {
  pending: "Ожидает подтверждения",
  confirmed: "Подтверждена",
  cancelled: "Отменена",
  completed: "Завершена",
};

const filtersEl = document.getElementById("status-filters");
const emptyEl = document.getElementById("bookings-empty");
const listEl = document.getElementById("bookings-list");

const detailsDialog = document.getElementById("details-dialog");
const detailsClose = document.getElementById("details-close");
const detailsBody = document.getElementById("details-body");
const payBtn = document.getElementById("btn-pay-booking");
const cancelOpenBtn = document.getElementById("btn-cancel-booking");

const cancelDialog = document.getElementById("cancel-dialog");
const cancelClose = document.getElementById("cancel-close");
const cancelDismiss = document.getElementById("cancel-dismiss");
const cancelForm = document.getElementById("cancel-form");
const cancelReasonInput = document.getElementById("cancel-reason");
const cancelReasonErr = document.getElementById("cancel-reason-error");

let currentUser = null;
let activeFilter = "all";
let selectedBookingId = null;
let detailsApi = null;
let cancelApi = null;

function applyAutoStatusTransitions() {
  const today = getTodayDateStr();
  const bookings = getBookings();
  let changed = false;

  for (const booking of bookings) {
    if (booking.status === "confirmed" && booking.checkOut < today) {
      booking.status = "completed";
      changed = true;
    } else if (booking.status === "pending" && booking.checkIn < today) {
      booking.status = "cancelled";
      booking.cancelReason = "Истёк срок подтверждения";
      changed = true;
    }
  }

  if (changed) {
    saveBookings(bookings);
  }
}

function hoursUntilCheckIn(checkInStr) {
  const targetMs = dateStrToUtcMs(checkInStr);
  const nowMs = Date.now();
  return (targetMs - nowMs) / 3600000;
}

function renderBookings() {
  const allUserBookings = getUserBookings(currentUser.id).sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );

  const filtered =
    activeFilter === "all"
      ? allUserBookings
      : allUserBookings.filter((b) => b.status === activeFilter);

  if (filtered.length === 0) {
    listEl.innerHTML = "";
    emptyEl.hidden = false;
    return;
  }

  emptyEl.hidden = true;
  listEl.innerHTML = "";

  for (const booking of filtered) {
    const item = document.createElement("article");
    item.className = "booking-item";

    item.innerHTML = `
      <div>
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 6px; flex-wrap: wrap;">
          <strong>${booking.number}</strong>
          <span class="badge badge--${booking.status}">${STATUS_LABELS[booking.status] || booking.status}</span>
        </div>
        <h2 style="margin-bottom: 4px; font-size: 1.15rem;">${booking.siteTitle}</h2>
        <p style="margin: 0;">${formatDateRu(booking.checkIn)} — ${formatDateRu(booking.checkOut)}</p>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        <strong>${formatPrice(booking.total)}</strong>
        <button type="button" class="btn btn--secondary" data-details-id="${booking.id}">Детали</button>
      </div>
    `;

    item.querySelector("[data-details-id]").addEventListener("click", () => {
      openDetails(booking.id);
    });

    listEl.appendChild(item);
  }
}

function openDetails(bookingId) {
  const booking = getUserBookings(currentUser.id).find((b) => b.id === bookingId);
  if (!booking) return;
  selectedBookingId = booking.id;

  const servicesText =
    Array.isArray(booking.services) && booking.services.length > 0
      ? booking.services.join(", ")
      : "Без доп. услуг";

  const breakdownRows = [];
  if (booking.breakdown) {
    breakdownRows.push(
      `<div class="price-breakdown__row"><span>Проживание</span><span>${formatPrice(booking.breakdown.baseTotal)}</span></div>`
    );
    if (booking.breakdown.darkSkySurcharge > 0) {
      breakdownRows.push(
        `<div class="price-breakdown__row"><span>Надбавка «тёмное небо» +15%</span><span>+${formatPrice(booking.breakdown.darkSkySurcharge)}</span></div>`
      );
    }
    if (booking.breakdown.discount > 0) {
      breakdownRows.push(
        `<div class="price-breakdown__row"><span>Скидка −10%</span><span>−${formatPrice(booking.breakdown.discount)}</span></div>`
      );
    }
    if (booking.breakdown.telescopeTotal > 0) {
      breakdownRows.push(
        `<div class="price-breakdown__row"><span>Аренда телескопа</span><span>${formatPrice(booking.breakdown.telescopeTotal)}</span></div>`
      );
    }
    if (booking.breakdown.guideTotal > 0) {
      breakdownRows.push(
        `<div class="price-breakdown__row"><span>Гид-астроном</span><span>${formatPrice(booking.breakdown.guideTotal)}</span></div>`
      );
    }
    if (booking.breakdown.transferTotal > 0) {
      breakdownRows.push(
        `<div class="price-breakdown__row"><span>Трансфер</span><span>${formatPrice(booking.breakdown.transferTotal)}</span></div>`
      );
    }
  }
  breakdownRows.push(
    `<div class="price-breakdown__row price-breakdown__total"><span>Итого</span><span>${formatPrice(booking.total)}</span></div>`
  );

  detailsBody.innerHTML = `
    <div style="display: grid; gap: 10px;">
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <strong>${booking.number}</strong>
        <span class="badge badge--${booking.status}">${STATUS_LABELS[booking.status]}</span>
      </div>
      <p style="margin: 0;"><strong>Площадка:</strong> ${booking.siteTitle}</p>
      <p style="margin: 0;"><strong>Даты:</strong> ${formatDateRu(booking.checkIn)} — ${formatDateRu(booking.checkOut)} (${booking.nights} ноч.)</p>
      <p style="margin: 0;"><strong>Гостей:</strong> ${booking.guests}</p>
      <p style="margin: 0;"><strong>Услуги:</strong> ${servicesText}</p>
      ${booking.comment ? `<p style="margin: 0;"><strong>Комментарий:</strong> ${booking.comment}</p>` : ""}
      ${booking.status === "cancelled" && booking.cancelReason ? `<p style="margin: 0;"><strong>Причина отмены:</strong> ${booking.cancelReason}</p>` : ""}
      <div class="price-breakdown">${breakdownRows.join("")}</div>
    </div>
  `;

  if (booking.status === "pending") {
    payBtn.disabled = false;
    payBtn.title = "";
  } else {
    payBtn.disabled = true;
    payBtn.title = "Оплата доступна только для броней в статусе «Ожидает подтверждения»";
  }

  const canStatusCancel = booking.status === "pending" || booking.status === "confirmed";
  const hoursLeft = hoursUntilCheckIn(booking.checkIn);
  if (canStatusCancel && hoursLeft >= 48) {
    cancelOpenBtn.disabled = false;
    cancelOpenBtn.title = "";
  } else {
    cancelOpenBtn.disabled = true;
    cancelOpenBtn.title = !canStatusCancel
      ? "Эту бронь нельзя отменить в текущем статусе"
      : "Отмена возможна не позднее чем за 48 часов до заезда";
  }

  detailsApi.open();
}

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;

  await initHeader();
  applyAutoStatusTransitions();

  detailsApi = setupDialog(detailsDialog);
  cancelApi = setupDialog(cancelDialog);

  detailsClose.addEventListener("click", () => detailsApi.close());
  cancelClose.addEventListener("click", () => cancelApi.close());
  cancelDismiss.addEventListener("click", () => cancelApi.close());

  filtersEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    activeFilter = btn.dataset.status;

    filtersEl.querySelectorAll("button[data-status]").forEach((b) => {
      b.className = b === btn ? "btn btn--primary" : "btn btn--secondary";
    });
    renderBookings();
  });

  payBtn.addEventListener("click", () => {
    const bookings = getBookings();
    const target = bookings.find(
      (b) => b.id === selectedBookingId && Number(b.userId) === Number(currentUser.id)
    );
    if (!target || target.status !== "pending") return;

    target.status = "confirmed";
    saveBookings(bookings);
    detailsApi.close();
    renderBookings();
    showToast(`Бронь ${target.number} подтверждена`, "success");
  });

  cancelOpenBtn.addEventListener("click", () => {
    cancelReasonInput.value = "";
    cancelReasonErr.textContent = "";
    cancelReasonInput.removeAttribute("aria-invalid");
    detailsApi.close();
    cancelApi.open();
  });

  cancelForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const reason = cancelReasonInput.value.trim();
    if (reason.length < 5) {
      cancelReasonInput.setAttribute("aria-invalid", "true");
      cancelReasonErr.textContent = "Укажите причину отмены (не менее 5 символов)";
      return;
    }
    cancelReasonInput.removeAttribute("aria-invalid");
    cancelReasonErr.textContent = "";

    const bookings = getBookings();
    const target = bookings.find(
      (b) => b.id === selectedBookingId && Number(b.userId) === Number(currentUser.id)
    );
    if (!target) return;

    target.status = "cancelled";
    target.cancelReason = reason;
    saveBookings(bookings);

    cancelApi.close();
    renderBookings();
    showToast(`Бронь ${target.number} отменена`, "info");
  });

  renderBookings();
}

init();
