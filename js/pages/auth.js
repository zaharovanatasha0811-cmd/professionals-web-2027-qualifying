import { fetchAndSeedUsers } from "../api.js";
import { createSession, getUsers, saveUsers } from "../storage.js";
import { initHeader, showToast } from "../ui.js";

function setFieldError(input, errorEl, message) {
  if (!input || !errorEl) return;
  if (message) {
    input.setAttribute("aria-invalid", "true");
    errorEl.textContent = message;
  } else {
    input.removeAttribute("aria-invalid");
    errorEl.textContent = "";
  }
}

function initRegistration() {
  const form = document.getElementById("registration-form");
  if (!form) return;

  const nameInput = document.getElementById("reg-name");
  const emailInput = document.getElementById("reg-email");
  const phoneInput = document.getElementById("reg-phone");
  const passInput = document.getElementById("reg-password");
  const agreeInput = document.getElementById("reg-agree");

  const nameErr = document.getElementById("reg-name-error");
  const emailErr = document.getElementById("reg-email-error");
  const phoneErr = document.getElementById("reg-phone-error");
  const passErr = document.getElementById("reg-password-error");
  const agreeErr = document.getElementById("reg-agree-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    await fetchAndSeedUsers();
    const users = getUsers();

    let valid = true;

    const name = nameInput.value.trim();
    if (!name) {
      setFieldError(nameInput, nameErr, "Введите имя");
      valid = false;
    } else if (!/^[А-ЯЁA-Z]/.test(name)) {
      setFieldError(nameInput, nameErr, "Имя должно начинаться с заглавной буквы");
      valid = false;
    } else {
      setFieldError(nameInput, nameErr, "");
    }

    const email = emailInput.value.trim().toLowerCase();
    if (!email) {
      setFieldError(emailInput, emailErr, "Введите e-mail");
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError(emailInput, emailErr, "Некорректный формат e-mail");
      valid = false;
    } else if (users.some((u) => String(u.email).toLowerCase() === email)) {
      setFieldError(emailInput, emailErr, "Пользователь с таким e-mail уже существует");
      valid = false;
    } else {
      setFieldError(emailInput, emailErr, "");
    }

    const phone = phoneInput.value.trim();
    if (!phone) {
      setFieldError(phoneInput, phoneErr, "Введите номер телефона");
      valid = false;
    } else if (!/^\+7 \d{3} \d{3}-\d{2}-\d{2}$/.test(phone)) {
      setFieldError(phoneInput, phoneErr, "Формат: +7 XXX XXX-XX-XX");
      valid = false;
    } else {
      setFieldError(phoneInput, phoneErr, "");
    }

    const password = passInput.value;
    if (!password) {
      setFieldError(passInput, passErr, "Введите пароль");
      valid = false;
    } else if (
      password.length < 3 ||
      !/[a-zа-яё]/.test(password) ||
      !/[A-ZА-ЯЁ]/.test(password) ||
      !/\d/.test(password)
    ) {
      setFieldError(passInput, passErr, "Минимум 3 символа: строчная, заглавная буква и цифра");
      valid = false;
    } else {
      setFieldError(passInput, passErr, "");
    }

    if (!agreeInput.checked) {
      setFieldError(agreeInput, agreeErr, "Необходимо согласиться с правилами площадки");
      valid = false;
    } else {
      setFieldError(agreeInput, agreeErr, "");
    }

    if (!valid) {
      showToast("Проверьте правильность заполнения полей", "error");
      return;
    }

    const nextId = users.reduce((max, u) => Math.max(max, Number(u.id) || 0), 0) + 1;
    users.push({ id: nextId, name, email, phone, password });
    saveUsers(users);

    window.location.href = "login.html?registered=1";
  });
}

function initLogin() {
  const form = document.getElementById("login-form");
  if (!form) return;

  const emailInput = document.getElementById("login-email");
  const passInput = document.getElementById("login-password");
  const emailErr = document.getElementById("login-email-error");
  const passErr = document.getElementById("login-password-error");
  const generalErr = document.getElementById("login-error");
  const successBox = document.getElementById("login-success");

  const params = new URLSearchParams(window.location.search);
  if (params.get("registered") === "1" && successBox) {
    successBox.hidden = false;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (generalErr) generalErr.hidden = true;

    let valid = true;
    const email = emailInput.value.trim().toLowerCase();
    const password = passInput.value;

    if (!email) {
      setFieldError(emailInput, emailErr, "Введите e-mail");
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError(emailInput, emailErr, "Некорректный формат e-mail");
      valid = false;
    } else {
      setFieldError(emailInput, emailErr, "");
    }

    if (!password) {
      setFieldError(passInput, passErr, "Введите пароль");
      valid = false;
    } else {
      setFieldError(passInput, passErr, "");
    }

    if (!valid) return;

    await fetchAndSeedUsers();
    const user = getUsers().find(
      (u) => String(u.email).toLowerCase() === email && u.password === password
    );

    if (!user) {
      if (generalErr) generalErr.hidden = false;
      showToast("Неверный e-mail или пароль", "error");
      return;
    }

    createSession(user.id);
    showToast(`Добро пожаловать, ${user.name}!`, "success");

    const returnUrl = params.get("return");
    const target = returnUrl && !returnUrl.startsWith("http") ? returnUrl : "index.html";
    setTimeout(() => {
      window.location.href = target;
    }, 300);
  });
}

initHeader();
initRegistration();
initLogin();
