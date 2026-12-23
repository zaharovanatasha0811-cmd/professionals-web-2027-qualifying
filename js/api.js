import { ensureSeedUsers } from "./storage.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchSitesData({ simulateError = false, minDelayMs = 600 } = {}) {
  if (minDelayMs > 0) {
    await delay(minDelayMs);
  }

  if (simulateError) {
    throw new Error("Не удалось загрузить данные площадок.");
  }

  const response = await fetch("./data/sites.json");
  if (!response.ok) {
    throw new Error(`Ошибка загрузки sites.json (HTTP ${response.status})`);
  }

  const data = await response.json();
  if (!data || !Array.isArray(data.sites)) {
    throw new Error("Некорректный формат data/sites.json");
  }

  return data;
}

export async function fetchAndSeedUsers() {
  try {
    const response = await fetch("./data/users.json");
    if (!response.ok) return [];
    const users = await response.json();
    if (Array.isArray(users)) {
      return ensureSeedUsers(users);
    }
    return [];
  } catch {
    return [];
  }
}
