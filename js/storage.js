const KEYS = {
  USERS: "users",
  TOKEN: "token",
  DRAFTS: "drafts",
  BOOKINGS: "bookings",
};

export function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export function getUsers() {
  const users = readStorage(KEYS.USERS, []);
  return Array.isArray(users) ? users : [];
}

export function saveUsers(users) {
  writeStorage(KEYS.USERS, users);
}

export function ensureSeedUsers(seedUsers) {
  const existing = getUsers();
  const byEmail = new Set(existing.map((u) => String(u.email).toLowerCase()));
  let changed = false;

  for (const user of seedUsers) {
    const email = String(user.email).toLowerCase();
    if (!byEmail.has(email)) {
      existing.push(user);
      byEmail.add(email);
      changed = true;
    }
  }

  if (changed || existing.length === 0) {
    saveUsers(existing);
  }
  return existing;
}

export function getSession() {
  const session = readStorage(KEYS.TOKEN, null);
  if (!session || typeof session !== "object" || !session.token || !session.userId) {
    return null;
  }
  return session;
}

export function createSession(userId) {
  const token =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const session = { token, userId };
  writeStorage(KEYS.TOKEN, session);
  return session;
}

export function clearSession() {
  try {
    localStorage.removeItem(KEYS.TOKEN);
  } catch {
  }
}

export function getCurrentUser() {
  const session = getSession();
  if (!session) return null;
  return getUsers().find((u) => Number(u.id) === Number(session.userId)) || null;
}

export function getAllDrafts() {
  const drafts = readStorage(KEYS.DRAFTS, []);
  return Array.isArray(drafts) ? drafts : [];
}

export function getUserDrafts(userId) {
  return getAllDrafts().filter((d) => Number(d.userId) === Number(userId));
}

export function saveDrafts(drafts) {
  writeStorage(KEYS.DRAFTS, drafts);
}

export function addDraft(draft) {
  const drafts = getAllDrafts();
  drafts.push(draft);
  saveDrafts(drafts);
  return drafts;
}

export function removeDraft(draftId, userId) {
  const drafts = getAllDrafts().filter(
    (d) => !(d.id === draftId && Number(d.userId) === Number(userId))
  );
  saveDrafts(drafts);
  return drafts;
}

export function clearUserDrafts(userId) {
  const drafts = getAllDrafts().filter((d) => Number(d.userId) !== Number(userId));
  saveDrafts(drafts);
}

export function getBookings() {
  const bookings = readStorage(KEYS.BOOKINGS, []);
  return Array.isArray(bookings) ? bookings : [];
}

export function saveBookings(bookings) {
  writeStorage(KEYS.BOOKINGS, bookings);
}

export function getUserBookings(userId) {
  return getBookings().filter((b) => Number(b.userId) === Number(userId));
}

export function generateBookingNumber(bookings = getBookings()) {
  const next = bookings.length + 1;
  return `SB-${String(next).padStart(4, "0")}`;
}
