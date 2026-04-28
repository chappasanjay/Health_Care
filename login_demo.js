const DB_NAME = "carebuddy_login_demo";
const DB_VERSION = 1;

const SESSION_KEY = "carebuddyLoginDemoSession";

const homeView = document.getElementById("homeView");
const authView = document.getElementById("authView");
const appView = document.getElementById("appView");

const homeLoginBtn = document.getElementById("homeLoginBtn");
const homeSignupBtn = document.getElementById("homeSignupBtn");

const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

const switchToSignupBtn = document.getElementById("switchToSignupBtn");
const switchToLoginBtn = document.getElementById("switchToLoginBtn");

const noticeEl = document.getElementById("notice");

const welcomeTitle = document.getElementById("welcomeTitle");
const welcomeSubtitle = document.getElementById("welcomeSubtitle");

const logoutBtn = document.getElementById("logoutBtn");

function showNotice(msg) {
  noticeEl.textContent = msg;
  noticeEl.classList.add("show");
}

function clearNotice() {
  noticeEl.textContent = "";
  noticeEl.classList.remove("show");
}

function normalizeIdentifier(raw) {
  const s = (raw || "").trim();
  if (!s) return null;

  if (s.includes("@")) {
    const email = s.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return { login: email, loginType: "email" };
  }

  // mobile: digits only (+ allowed as leading)
  const cleaned = s.replace(/\s+/g, "");
  let mobile = cleaned;
  if (mobile.startsWith("+")) {
    mobile = "+" + mobile.slice(1).replace(/[^\d]/g, "");
  } else {
    mobile = mobile.replace(/[^\d]/g, "");
  }

  if (mobile.length < 8) return null;
  return { login: mobile, loginType: "mobile" };
}

function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return "u_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("users")) {
        const store = db.createObjectStore("users", { keyPath: "id" });
        store.createIndex("by_login", "login", { unique: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(storeName, value, db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGetByLogin(login, db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("users", "readonly");
    const idx = tx.objectStore("users").index("by_login");
    const req = idx.get(login);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAll(storeName, db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function setView(view) {
  homeView.classList.add("hidden");
  authView.classList.add("hidden");
  appView.classList.add("hidden");

  if (view === "home") homeView.classList.remove("hidden");
  if (view === "auth") authView.classList.remove("hidden");
  if (view === "app") appView.classList.remove("hidden");
}

function setAuthMode(mode) {
  clearNotice();
  if (mode === "login") {
    authTitle.textContent = "Sign In";
    authSubtitle.textContent = "Use email or mobile + password.";
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
    // focus UX
    const el = document.getElementById("identifier");
    if (el) el.focus();
  } else {
    authTitle.textContent = "Create Account";
    authSubtitle.textContent = "Your password will be stored on this device.";
    loginForm.classList.add("hidden");
    signupForm.classList.remove("hidden");
    const el = document.getElementById("signupIdentifier");
    if (el) el.focus();
  }
  setView("auth");
}

let db;

async function ensureDb() {
  if (db) return db;
  db = await openDb();
  return db;
}

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setSession(user) {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ id: user.id, login: user.login, loginType: user.loginType })
  );
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function renderAppHome(user) {
  welcomeTitle.textContent = `Welcome, ${user.login}`;
  welcomeSubtitle.textContent = "Demo app area (no reminders yet).";
  setView("app");
}

homeLoginBtn.addEventListener("click", () => setAuthMode("login"));
homeSignupBtn.addEventListener("click", () => setAuthMode("signup"));

switchToSignupBtn.addEventListener("click", () => setAuthMode("signup"));
switchToLoginBtn.addEventListener("click", () => setAuthMode("login"));

logoutBtn.addEventListener("click", () => {
  clearSession();
  setView("home");
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearNotice();
  try {
    const identifier = document.getElementById("identifier").value;
    const password = document.getElementById("password").value;

    const normalized = normalizeIdentifier(identifier);
    if (!normalized) return showNotice("Enter a valid email or mobile number.");
    if (!password) return showNotice("Enter password.");

    const localDb = await ensureDb();
    const user = await dbGetByLogin(normalized.login, localDb);
    if (!user) return showNotice("No account found for this email/mobile.");

    if (typeof user.passwordPlain !== "string" || user.passwordPlain !== password) {
      return showNotice("Incorrect password.");
    }

    setSession(user);
    renderAppHome(user);
    e.target.reset();
  } catch (err) {
    console.error(err);
    showNotice("Login error. Please try again.");
  }
});

signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearNotice();
  try {
    const identifier = document.getElementById("signupIdentifier").value;
    const password = document.getElementById("signupPassword").value;
    const confirm = document.getElementById("signupPasswordConfirm").value;

    const normalized = normalizeIdentifier(identifier);
    if (!normalized) return showNotice("Enter a valid email or mobile number.");
    if (!password) return showNotice("Password cannot be empty.");
    if (password !== confirm) return showNotice("Passwords do not match.");

    const localDb = await ensureDb();
    const existing = await dbGetByLogin(normalized.login, localDb);
    if (existing) return showNotice("Account already exists for this email/mobile.");

    const userRecord = {
      id: randomId(),
      login: normalized.login,
      loginType: normalized.loginType,
      passwordPlain: password,
      createdAt: Date.now()
    };

    await dbPut("users", userRecord, localDb);
    setSession(userRecord);
    renderAppHome(userRecord);
    e.target.reset();
  } catch (err) {
    console.error(err);
    showNotice("Signup error. Please try again.");
  }
});

// Startup
(async function start() {
  // Always show home first.
  setView("home");

  const session = getSession();
  if (!session) return;

  try {
    const localDb = await ensureDb();
    const user = await dbGetByLogin(session.login, localDb);
    if (!user || user.id !== session.id) {
      clearSession();
      return setView("home");
    }
    renderAppHome(user);
  } catch (err) {
    console.error("Session check failed:", err);
    clearSession();
    setView("home");
  }
})();

