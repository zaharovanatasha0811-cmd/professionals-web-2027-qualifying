import { clearSession, getCurrentUser, getUserDrafts } from "./storage.js";
import { fetchAndSeedUsers } from "./api.js";

export async function initHeader() {
  await fetchAndSeedUsers();
  renderHeaderAuth();
}

export function renderHeaderAuth() {
  const container = document.getElementById("header-auth");
  if (!container) return;

  const user = getCurrentUser();
  const draftsCount = user ? getUserDrafts(user.id).length : 0;

  container.innerHTML = "";

  const draftsLink = document.createElement("a");
  draftsLink.className = "drafts-pill";
  draftsLink.href = "booking.html";
  draftsLink.setAttribute("aria-label", `Мои брони, черновиков: ${draftsCount}`);
  draftsLink.innerHTML = `<span>Мои брони</span><span class="drafts-pill__count" id="drafts-count">${draftsCount}</span>`;
  container.appendChild(draftsLink);

  if (user) {
    const nameSpan = document.createElement("span");
    nameSpan.textContent = user.name;
    nameSpan.style.fontWeight = "600";
    container.appendChild(nameSpan);

    const myBookingsLink = document.createElement("a");
    myBookingsLink.className = "btn btn--secondary";
    myBookingsLink.href = "my-bookings.html";
    myBookingsLink.textContent = "Кабинет";
    container.appendChild(myBookingsLink);

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn btn--text";
    logoutBtn.textContent = "Выйти";
    logoutBtn.addEventListener("click", () => {
      clearSession();
      showToast("Вы вышли из аккаунта", "info");
      setTimeout(() => {
        window.location.href = "index.html";
      }, 300);
    });
    container.appendChild(logoutBtn);
  } else {
    const loginLink = document.createElement("a");
    loginLink.className = "btn btn--secondary";
    loginLink.href = "login.html";
    loginLink.textContent = "Войти";
    container.appendChild(loginLink);

    const regLink = document.createElement("a");
    regLink.className = "btn btn--primary";
    regLink.href = "registration.html";
    regLink.textContent = "Регистрация";
    container.appendChild(regLink);
  }
}

export function updateDraftsCounter() {
  const user = getCurrentUser();
  const count = user ? getUserDrafts(user.id).length : 0;
  const el = document.getElementById("drafts-count");
  if (el) el.textContent = String(count);
}

export async function requireAuth() {
  await fetchAndSeedUsers();
  const user = getCurrentUser();
  if (!user) {
    window.location.replace("403.html");
    return null;
  }
  return user;
}

function getToastList() {
  let list = document.querySelector(".toast-list");
  if (!list) {
    list = document.createElement("div");
    list.className = "toast-list";
    list.setAttribute("aria-live", "polite");
    list.setAttribute("aria-atomic", "true");
    document.body.appendChild(list);
  }
  return list;
}

export function showToast(message, type = "info", duration = 3500) {
  const list = getToastList();
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.textContent = message;
  list.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, duration);
}

export function setupDialog(dialog) {
  if (!dialog) return { open: () => {}, close: () => {} };
  let lastFocused = null;

  dialog.addEventListener("close", () => {
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
    }
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      dialog.close();
    }
  });

  return {
    open() {
      lastFocused = document.activeElement;
      if (!dialog.open) dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
