import {
  addDays,
  dateStrToUtcMs,
  formatDateUtc,
  getMoonInfo,
  getNightDates,
  getTodayDateStr,
} from "./calc.js";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function createCalendar({
  prevBtn,
  nextBtn,
  monthLabel,
  gridEl,
  bookedDates,
  onSelectRange,
  onInvalidRange,
}) {
  const todayStr = getTodayDateStr();
  const now = new Date();
  const minYear = now.getFullYear();
  const minMonth = now.getMonth();

  let currentYear = minYear;
  let currentMonth = minMonth;
  let startDate = null;
  let endDate = null;

  function getMonthOffset(year, month) {
    return (year - minYear) * 12 + (month - minMonth);
  }

  function isRangeAvailable(fromStr, toStr) {
    const startMs = dateStrToUtcMs(fromStr);
    const endMs = dateStrToUtcMs(toStr);
    const nights = Math.round((endMs - startMs) / 86400000);
    if (nights < 1) return false;
    const dates = getNightDates(fromStr, nights);
    return dates.every((d) => d > todayStr && !bookedDates.has(d));
  }

  function render() {
    const offset = getMonthOffset(currentYear, currentMonth);
    if (prevBtn) prevBtn.disabled = offset <= 0;
    if (nextBtn) nextBtn.disabled = offset >= 12;

    const labelDate = new Date(Date.UTC(currentYear, currentMonth, 1));
    const monthText = labelDate.toLocaleDateString("ru-RU", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    if (monthLabel) {
      monthLabel.textContent = monthText.charAt(0).toUpperCase() + monthText.slice(1);
    }

    gridEl.innerHTML = "";

    for (const wd of WEEKDAYS) {
      const span = document.createElement("span");
      span.className = "calendar__weekday";
      span.textContent = wd;
      span.setAttribute("aria-hidden", "true");
      gridEl.appendChild(span);
    }

    const firstDayUtc = new Date(Date.UTC(currentYear, currentMonth, 1));
    const jsWeekday = firstDayUtc.getUTCDay();
    const emptySlots = (jsWeekday + 6) % 7;

    for (let i = 0; i < emptySlots; i += 1) {
      const empty = document.createElement("span");
      empty.setAttribute("aria-hidden", "true");
      gridEl.appendChild(empty);
    }

    const daysInMonth = new Date(Date.UTC(currentYear, currentMonth + 1, 0)).getUTCDate();

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = formatDateUtc(new Date(Date.UTC(currentYear, currentMonth, day)));
      const moon = getMoonInfo(dateStr);
      const isPast = dateStr <= todayStr;
      const isToday = dateStr === todayStr;
      const isBooked = bookedDates.has(dateStr);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "calendar__day";
      btn.dataset.date = dateStr;

      if (isToday) btn.classList.add("calendar__day--today");
      if (isPast) btn.classList.add("calendar__day--past");
      if (isBooked) btn.classList.add("calendar__day--booked");
      if (moon.isNewMoon && !isPast && !isBooked) {
        btn.classList.add("calendar__day--new-moon");
      }

      if (dateStr === startDate || dateStr === endDate) {
        btn.classList.add("calendar__day--selected");
      } else if (startDate && endDate && dateStr > startDate && dateStr < endDate) {
        btn.classList.add("calendar__day--in-range");
      }

      if (isPast || isBooked) {
        btn.disabled = true;
      }

      const statusText = isBooked
        ? "занята"
        : isPast
        ? "прошедшая дата"
        : moon.isNewMoon
        ? "новолуние"
        : "свободна";
      const tooltip = `${dateStr} — Луна ${moon.illuminationRounded}%, ${statusText}`;
      btn.title = tooltip;
      btn.setAttribute("aria-label", tooltip);

      btn.innerHTML = `<span>${day}</span><span aria-hidden="true">${moon.icon}</span>`;

      btn.addEventListener("click", () => handleSelect(dateStr));
      gridEl.appendChild(btn);
    }
  }

  function handleSelect(dateStr) {
    if (!startDate || (startDate && endDate)) {
      startDate = dateStr;
      endDate = null;
      render();
      if (onSelectRange) onSelectRange(startDate, 1);
      return;
    }

    if (dateStr <= startDate) {
      startDate = dateStr;
      endDate = null;
      render();
      if (onSelectRange) onSelectRange(startDate, 1);
      return;
    }

    const startMs = dateStrToUtcMs(startDate);
    const endMs = dateStrToUtcMs(dateStr);
    const nights = Math.round((endMs - startMs) / 86400000);

    if (nights > 7) {
      startDate = null;
      endDate = null;
      render();
      if (onInvalidRange) onInvalidRange("Можно выбрать от 1 до 7 ночей");
      return;
    }

    if (!isRangeAvailable(startDate, dateStr)) {
      startDate = null;
      endDate = null;
      render();
      if (onInvalidRange) onInvalidRange("Выбранный диапазон содержит недоступную или занятую ночь");
      return;
    }

    endDate = dateStr;
    render();
    if (onSelectRange) onSelectRange(startDate, nights);
  }

  function setRange(checkIn, nights) {
    if (!checkIn || !nights || nights < 1) {
      startDate = null;
      endDate = null;
      render();
      return;
    }
    const checkout = addDays(checkIn, nights);
    startDate = checkIn;
    endDate = checkout;
    const [y, m] = checkIn.split("-").map(Number);
    const offset = getMonthOffset(y, m - 1);
    if (offset >= 0 && offset <= 12) {
      currentYear = y;
      currentMonth = m - 1;
    }
    render();
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      if (getMonthOffset(currentYear, currentMonth) <= 0) return;
      currentMonth -= 1;
      if (currentMonth < 0) {
        currentMonth = 11;
        currentYear -= 1;
      }
      render();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      if (getMonthOffset(currentYear, currentMonth) >= 12) return;
      currentMonth += 1;
      if (currentMonth > 11) {
        currentMonth = 0;
        currentYear += 1;
      }
      render();
    });
  }

  render();

  return {
    setRange,
    clear() {
      startDate = null;
      endDate = null;
      render();
    },
  };
}
