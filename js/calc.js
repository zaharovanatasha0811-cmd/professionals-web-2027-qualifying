const SYNODIC_MONTH = 29.530588853;
const MS_PER_DAY = 86400000;

export function dateStrToUtcMs(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatDateUtc(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, days) {
  const ms = dateStrToUtcMs(dateStr) + days * MS_PER_DAY;
  return formatDateUtc(new Date(ms));
}

export function getNightDates(checkInStr, nights) {
  const dates = [];
  for (let i = 0; i < nights; i += 1) {
    dates.push(addDays(checkInStr, i));
  }
  return dates;
}

export function getMoonInfo(dateStr) {
  const timestampMs = dateStrToUtcMs(dateStr);
  const jd = timestampMs / MS_PER_DAY + 2440587.5;
  const age = (((jd - 2451550.1) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const illumination = ((1 - Math.cos((2 * Math.PI * age) / SYNODIC_MONTH)) / 2) * 100;
  const isNewMoon = illumination <= 10;

  let icon = "🌑";
  if (age < 1.85) icon = "🌑";
  else if (age < 5.53) icon = "🌒";
  else if (age < 9.22) icon = "🌓";
  else if (age < 12.91) icon = "🌔";
  else if (age < 16.61) icon = "🌕";
  else if (age < 20.30) icon = "🌖";
  else if (age < 23.99) icon = "🌗";
  else if (age < 27.68) icon = "🌘";

  return {
    age,
    illumination,
    illuminationRounded: Math.round(illumination),
    isNewMoon,
    icon,
  };
}

export function findNextNewMoon(startDateStr = getTodayDateStr()) {
  let best = null;
  for (let i = 0; i <= 35; i += 1) {
    const dateStr = addDays(startDateStr, i);
    const info = getMoonInfo(dateStr);
    if (!best || info.illumination < best.illumination) {
      best = { dateStr, ...info };
    }
    if (i > 0 && best.illumination <= 2 && info.illumination > best.illumination) {
      break;
    }
  }
  return best;
}

export function calculateBookingPrice({
  site,
  extras,
  checkIn,
  nights,
  guests,
  useTelescope = false,
  useGuide = false,
  useTransfer = false,
}) {
  const nightDates = getNightDates(checkIn, nights);
  let baseTotal = 0;
  let darkSkySurcharge = 0;
  let newMoonNights = 0;

  for (const dateStr of nightDates) {
    baseTotal += site.price;
    const moon = getMoonInfo(dateStr);
    if (moon.isNewMoon) {
      newMoonNights += 1;
      darkSkySurcharge += site.price * 0.15;
    }
  }

  const lodgingBeforeDiscount = baseTotal + darkSkySurcharge;
  const discount = nights >= 4 ? lodgingBeforeDiscount * 0.1 : 0;
  const lodgingTotal = lodgingBeforeDiscount - discount;

  const telescopeAvailable = site.telescope_price !== null && site.telescope_price > 0;
  const telescopeTotal = useTelescope && telescopeAvailable ? site.telescope_price * nights : 0;
  const guideTotal = useGuide ? extras.guide.price : 0;
  const transferTotal = useTransfer ? extras.transfer.price * guests : 0;

  const total = Math.round(lodgingTotal + telescopeTotal + guideTotal + transferTotal);

  return {
    nightDates,
    newMoonNights,
    baseTotal: Math.round(baseTotal),
    darkSkySurcharge: Math.round(darkSkySurcharge),
    discount: Math.round(discount),
    lodgingTotal: Math.round(lodgingTotal),
    telescopeTotal: Math.round(telescopeTotal),
    guideTotal: Math.round(guideTotal),
    transferTotal: Math.round(transferTotal),
    total,
  };
}

export function formatPrice(value) {
  return `${Math.round(value).toLocaleString("ru-RU")} ₽`;
}

export function formatDateRu(dateStr) {
  const ms = dateStrToUtcMs(dateStr);
  return new Date(ms).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
