let meds = [];
let doses = [];
const todayEl = document.getElementById("today-list");
const weeklyEl = document.getElementById("weekly-list");
const homeShellEl = document.getElementById("home-shell");
const authShellEl = document.getElementById("auth-shell");
const appShellEl = document.getElementById("app-shell");
const userSessionEl = document.getElementById("user-session");
const userEmailDisplayEl = document.getElementById("user-email-display");
const authModeLoginEl = document.getElementById("auth-mode-login");
const authModeSignupEl = document.getElementById("auth-mode-signup");
const toSignupBtnEl = document.getElementById("to-signup-btn");
const toLoginBtnEl = document.getElementById("to-login-btn");
const homeLoginBtnEl = document.getElementById("home-login-btn");
const homeSignupBtnEl = document.getElementById("home-signup-btn");
const authNoticeEl = document.getElementById("auth-notice");
const AUTH_KEY = "carebuddyCurrentUser";
let uiBootstrapped = false;
let dbInitialized = false;
let currentUser = null;
const reminderTimers = new Map(); // doseId -> timeout handle

// Default UI state: home visible, auth/app hidden.
if (homeShellEl) homeShellEl.classList.remove("hidden");
if (authShellEl) authShellEl.classList.add("hidden");
if (appShellEl) appShellEl.classList.add("hidden");
if (userSessionEl) userSessionEl.classList.add("hidden");
if (authModeLoginEl) authModeLoginEl.classList.remove("hidden");
if (authModeSignupEl) authModeSignupEl.classList.add("hidden");

function showAuthNotice(msg) {
  if (!authNoticeEl) return;
  authNoticeEl.textContent = msg;
  authNoticeEl.classList.remove("hidden");
  authNoticeEl.classList.add("show");
}

function clearAuthNotice() {
  if (!authNoticeEl) return;
  authNoticeEl.textContent = "";
  authNoticeEl.classList.add("hidden");
  authNoticeEl.classList.remove("show");
}

bootstrapAuth();

function bootstrapAuth() {
  hookAuthUi();
  // Always start from home page first on load.
  showHomeView();
}

async function tryAutoLogin(savedUser) {
  try {
    await ensureDb();
    const userFromDb = await getUserByLogin(savedUser.login);
    if (!userFromDb || userFromDb.id !== savedUser.id) {
      localStorage.removeItem(AUTH_KEY);
      currentUser = null;
      showHomeView();
      return;
    }
    await loginUser(userFromDb, false);
  } catch (err) {
    console.error("Auto-login failed, showing login screen:", err);
    try {
      localStorage.removeItem(AUTH_KEY);
    } catch {}
    currentUser = null;
    showHomeView();
  }
}

function hookAuthUi() {
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const logoutBtn = document.getElementById("logout-btn");

  if (homeLoginBtnEl) {
    homeLoginBtnEl.addEventListener("click", () => showAuthView("login"));
  }

  if (homeSignupBtnEl) {
    homeSignupBtnEl.addEventListener("click", () => showAuthView("signup"));
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        clearAuthNotice();
        const identifier = val("login-identifier");
        const password = val("login-password");

        if (!identifier || !password) {
          showAuthNotice("Please enter email/mobile and password.");
          return;
        }

        await ensureDb();
        const normalized = normalizeLoginIdentifier(identifier);
        if (!normalized) {
          showAuthNotice("Enter a valid email or mobile number.");
          return;
        }

        const user = await getUserByLogin(normalized.login);
        if (!user) {
          showAuthNotice("No account found for this email/mobile.");
          return;
        }

        // Compare password using the storage format we have.
        // New accounts use plaintext (as requested).
        if (typeof user.passwordPlain === "string") {
          if (password !== user.passwordPlain) {
            showAuthNotice("Incorrect password.");
            return;
          }
        } else if (user.password && user.password.salt && user.password.hash) {
          // Backward compatible fallback for older hashed accounts
          const computedHash = await hashPassword(password, user.password.salt);
          if (computedHash !== user.password.hash) {
            showAuthNotice("Incorrect password.");
            return;
          }
        } else {
          showAuthNotice("This account password format is not supported. Please create a new account.");
          return;
        }

        await loginUser(user, true);
        e.target.reset();
      } catch (err) {
        console.error("Login failed:", err);
        showAuthNotice("Login error. Please try again.");
      }
    });
  }

  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        clearAuthNotice();
        const identifier = val("signup-identifier");
        const password = val("signup-password");
        const confirm = val("signup-password-confirm");

        if (!identifier || !password || !confirm) {
          showAuthNotice("Please fill in email/mobile and both password fields.");
          return;
        }

        if (password !== confirm) {
          showAuthNotice("Passwords do not match.");
          return;
        }

        if (password.length < 1) {
          showAuthNotice("Password cannot be empty.");
          return;
        }

        await ensureDb();
        const normalized = normalizeLoginIdentifier(identifier);
        if (!normalized) {
          showAuthNotice("Enter a valid email or mobile number.");
          return;
        }

        const existing = await getUserByLogin(normalized.login);
        if (existing) {
          showAuthNotice("An account already exists for this email/mobile.");
          return;
        }

        const userRecord = {
          id: crypto.randomUUID(),
          login: normalized.login,
          loginType: normalized.loginType,
          // Store password exactly as user entered (local-only app).
          passwordPlain: password,
          createdAt: Date.now()
        };

        await createUser(userRecord);
        await loginUser(userRecord, true);
        e.target.reset();
      } catch (err) {
        console.error("Signup failed:", err);
        showAuthNotice("Signup error. Please try again.");
      }
    });
  }

  if (toSignupBtnEl) {
    toSignupBtnEl.addEventListener("click", () => showAuthMode("signup"));
  }

  if (toLoginBtnEl) {
    toLoginBtnEl.addEventListener("click", () => showAuthMode("login"));
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }
}

function getSavedUser() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.id || !parsed.login) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function loginUser(user, showMessage = true) {
  currentUser = user;
  localStorage.setItem(
    AUTH_KEY,
    JSON.stringify({
      id: user.id,
      login: user.login,
      loginType: user.loginType
    })
  );
  if (userEmailDisplayEl) userEmailDisplayEl.textContent = user.login || "";
  showAppView();

  try {
    await ensureDb();
    await ensureUi();
    await refreshUserDataAndSchedule();
  } catch (err) {
    console.error("Login init failed, reverting to login screen:", err);
    try {
      localStorage.removeItem(AUTH_KEY);
    } catch {}
    currentUser = null;
    showHomeView();
    throw err;
  }

  if (showMessage) {
    alert(`Welcome, ${user.login}!`);
  }
}

function logoutUser() {
  currentUser = null;
  localStorage.removeItem(AUTH_KEY);
  clearAllReminders();
  showHomeView();
}

function showHomeView() {
  if (homeShellEl) homeShellEl.classList.remove("hidden");
  if (authShellEl) authShellEl.classList.add("hidden");
  if (appShellEl) appShellEl.classList.add("hidden");
  if (userSessionEl) userSessionEl.classList.add("hidden");
  clearAuthNotice();
  showAuthMode("login");
}

function showAuthView(mode = "login") {
  if (homeShellEl) homeShellEl.classList.add("hidden");
  if (authShellEl) authShellEl.classList.remove("hidden");
  if (appShellEl) appShellEl.classList.add("hidden");
  if (userSessionEl) userSessionEl.classList.add("hidden");
  clearAuthNotice();
  showAuthMode(mode);
}

function showAuthMode(mode) {
  if (mode === "signup") {
    if (authModeLoginEl) authModeLoginEl.classList.add("hidden");
    if (authModeSignupEl) authModeSignupEl.classList.remove("hidden");
    return;
  }

  if (authModeLoginEl) authModeLoginEl.classList.remove("hidden");
  if (authModeSignupEl) authModeSignupEl.classList.add("hidden");
}

function showAppView() {
  if (homeShellEl) homeShellEl.classList.add("hidden");
  if (authShellEl) authShellEl.classList.add("hidden");
  if (appShellEl) appShellEl.classList.remove("hidden");
  if (userSessionEl) userSessionEl.classList.remove("hidden");
  clearAuthNotice();
}

async function ensureDb() {
  if (dbInitialized) return;
  await openDb();
  dbInitialized = true;
}

async function ensureUi() {
  if (uiBootstrapped) return;
  hookUi();
  registerServiceWorker();
  uiBootstrapped = true;
}

function clearAllReminders() {
  for (const handle of reminderTimers.values()) {
    clearTimeout(handle);
  }
  reminderTimers.clear();
}

async function refreshUserDataAndSchedule() {
  if (!currentUser) return;
  clearAllReminders();

  // meds/doses stored per-user using ownerId
  const allMeds = await getAll("meds");
  const allDoses = await getAll("doses");
  meds = allMeds.filter(m => m.ownerId === currentUser.id);
  doses = allDoses.filter(d => d.ownerId === currentUser.id);

  render();
  // Reschedule all pending reminders for this user
  doses.filter(d => d.status === "Pending").forEach(d => scheduleReminder(d));
}

function normalizeLoginIdentifier(raw) {
  const s = (raw || "").trim();
  if (!s) return null;

  if (s.includes("@")) {
    const email = s.toLowerCase();
    // simple sanity check
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return { login: email, loginType: "email" };
  }

  // mobile: keep digits (+ is allowed as first char)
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

function generateSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function hashPassword(password, salt) {
  // Hashing only for local demo; without a server this is not truly secure.
  const input = `${salt}:${password}`;
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

let timeSlotCounter = 0;

function hookUi() {
  document.getElementById("med-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await addMedicine();
    render();
    e.target.reset();
    clearTimeSlots();
    addTimeSlot(); // Add one default slot
  });
  document.getElementById("notify-permission").onclick = requestNotifyPermission;
  document.getElementById("add-time-slot").onclick = addTimeSlot;
  
  // Add initial time slot
  addTimeSlot();
}

function addTimeSlot() {
  const container = document.getElementById("time-slots-container");
  const slotId = `time-slot-${timeSlotCounter++}`;
  const slot = document.createElement("div");
  slot.className = "time-slot";
  slot.id = slotId;
  slot.innerHTML = `
    <input type="number" min="1" max="12" placeholder="9" class="time-hour" required title="Hour (1-12)">
    <span>:</span>
    <input type="number" min="0" max="59" placeholder="00" class="time-minute" required title="Minutes (0-59)">
    <select class="time-ampm" required>
      <option value="AM">AM (Morning)</option>
      <option value="PM">PM (Evening)</option>
    </select>
    <button type="button" onclick="removeTimeSlot('${slotId}')">❌ Remove</button>
  `;
  container.appendChild(slot);
  
  // Add input validation
  const hourInput = slot.querySelector(".time-hour");
  const minuteInput = slot.querySelector(".time-minute");
  
  hourInput.addEventListener("input", (e) => {
    let val = parseInt(e.target.value);
    if (val > 12) e.target.value = 12;
    if (val < 1) e.target.value = "";
  });
  
  minuteInput.addEventListener("input", (e) => {
    let val = parseInt(e.target.value);
    if (val > 59) e.target.value = 59;
    if (val < 0) e.target.value = "";
  });
}

function removeTimeSlot(slotId) {
  const slot = document.getElementById(slotId);
  if (slot) slot.remove();
}

function clearTimeSlots() {
  document.getElementById("time-slots-container").innerHTML = "";
  timeSlotCounter = 0;
}

function getTimeSlots() {
  const slots = document.querySelectorAll(".time-slot");
  const times = [];
  slots.forEach(slot => {
    const hourInput = slot.querySelector(".time-hour");
    const minuteInput = slot.querySelector(".time-minute");
    const ampmSelect = slot.querySelector(".time-ampm");
    
    if (!hourInput || !minuteInput || !ampmSelect) return;
    
    const hour = parseInt(hourInput.value);
    const minute = parseInt(minuteInput.value);
    const ampm = ampmSelect.value;
    
    if (!isNaN(hour) && !isNaN(minute) && hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      // Convert to 24-hour format for storage
      let hour24 = hour;
      if (ampm === "PM" && hour !== 12) hour24 = hour + 12;
      if (ampm === "AM" && hour === 12) hour24 = 0;
      
      const time24 = `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      times.push(time24);
    }
  });
  return times;
}

function formatTime12Hour(time24) {
  // Convert 24-hour format to 12-hour with AM/PM
  const [hour, minute] = time24.split(":").map(Number);
  let hour12 = hour;
  let ampm = "AM";
  
  if (hour === 0) {
    hour12 = 12;
  } else if (hour === 12) {
    ampm = "PM";
  } else if (hour > 12) {
    hour12 = hour - 12;
    ampm = "PM";
  }
  
  return `${hour12}:${String(minute).padStart(2, '0')} ${ampm}`;
}

const fmtDate = (d = new Date()) => d.toISOString().slice(0,10);
const today = fmtDate();
function isWithin(dateStr, start, end) {
  if (dateStr < start) return false;
  if (end && dateStr > end) return false;
  return true;
}

async function addMedicine() {
  const times = getTimeSlots();
  if (times.length === 0) {
    alert("⚠️ Please add at least one reminder time");
    return;
  }
  
  const medName = val("med-name");
  const medDosage = val("med-dosage");
  
  if (!medName || !medDosage) {
    alert("⚠️ Please fill in Medicine Name and Dosage");
    return;
  }
  
  const med = {
    id: crypto.randomUUID(),
    ownerId: currentUser.id,
    name: medName,
    dosage: medDosage,
    start: val("med-start"),
    end: val("med-end") || null,
    voice: document.getElementById("med-voice").checked,
    times: times
  };
  meds.push(med);
  await put("meds", med);
  const newDoses = generateInstances(med);
  doses.push(...newDoses);
  await bulkPut("doses", newDoses);
  
  // Show success message
  alert(`✅ Medicine "${med.name}" added successfully!\n\nYou will receive reminders at: ${times.map(t => formatTime12Hour(t)).join(", ")}`);
}

function generateInstances(med) {
  const days = 14;
  const list = [];
  for (let i=0;i<days;i++){
    const d = new Date(); d.setDate(d.getDate()+i);
    const dateStr = fmtDate(d);
    if (!isWithin(dateStr, med.start, med.end)) continue;
    med.times.forEach(time => {
      const dose = {
        id: crypto.randomUUID(),
        medId: med.id,
        ownerId: med.ownerId,
        date: dateStr,
        time,
        status: "Pending",
        actionAt: null
      };
      list.push(dose);
      scheduleReminder(dose);
    });
  }
  return list;
}

function scheduleReminder(dose) {
  if (!currentUser || dose.ownerId !== currentUser.id) return;
  const target = new Date(`${dose.date}T${dose.time}:00`);
  const delay = target - Date.now();
  if (delay <= 0) return;
  const existing = reminderTimers.get(dose.id);
  if (existing) clearTimeout(existing);
  const handle = setTimeout(() => triggerReminder(dose.id), delay);
  reminderTimers.set(dose.id, handle);
}

async function triggerReminder(doseId) {
  const dose = await getDoseById(doseId);
  if (!dose) return;
  if (!currentUser || !dose.ownerId || dose.ownerId !== currentUser.id) return;
  if (dose.status !== "Pending" && dose.status !== "Snoozed") return;

  // If it was snoozed, re-arm it for the reminder now.
  if (dose.status === "Snoozed") {
    await updateDoseStatus(doseId, "Pending");
    doses = (await getAll("doses")).filter(d => d.ownerId === currentUser.id);
    render();
  }
  const med = meds.find(m => m.id === dose.medId);
  
  // Always show notification first (even if TTS fails)
  showNotification(dose, med);
  
  // Try to speak, but don't let TTS failure affect notification
  try {
    speak(dose, med);
  } catch (error) {
    console.log("TTS failed, but notification was shown:", error);
  }
  
  setTimeout(() => autoMiss(doseId), 45 * 60 * 1000);
}

async function autoMiss(doseId) {
  const dose = await getDoseById(doseId);
  if (!dose) return;
  if (!currentUser || !dose.ownerId || dose.ownerId !== currentUser.id) return;
  if (dose.status === "Pending" || dose.status === "Snoozed") {
    await updateDoseStatus(doseId, "Missed");
    doses = (await getAll("doses")).filter(d => d.ownerId === currentUser.id);
    render();
  }
}

async function setStatus(doseId, status) {
  if (!currentUser) return;
  const dose = await getDoseById(doseId);
  if (!dose || !dose.ownerId || dose.ownerId !== currentUser.id) return;

  const existing = reminderTimers.get(doseId);
  if (existing) clearTimeout(existing);
  reminderTimers.delete(doseId);

  await updateDoseStatus(doseId, status);
  if (status === "Snoozed") {
    const handle = setTimeout(() => triggerReminder(doseId), 10 * 60 * 1000);
    reminderTimers.set(doseId, handle);
  }
  // If marked as Taken, immediately remove from view
  if (status === "Taken") {
    doses = (await getAll("doses")).filter(d => d.ownerId === currentUser.id);
    render(); // This will filter out Taken doses
  } else {
    doses = (await getAll("doses")).filter(d => d.ownerId === currentUser.id);
    render();
  }
}

// Rendering
async function render() {
  if (currentUser) {
    doses = (await getAll("doses")).filter(d => d.ownerId === currentUser.id); // refresh
  } else {
    doses = [];
  }
  renderToday();
  renderWeekly();
}

async function renderToday() {
  if (!currentUser) {
    todayEl.innerHTML = '<div class="empty-state">Please log in to see your medicines.</div>';
    return;
  }
  const todayDoses = (await queryDosesByDate(today))
    .filter(d => d.ownerId === currentUser.id)
    .filter(d => d.status !== "Taken") // Hide doses that are already taken
    .sort((a,b)=>a.time.localeCompare(b.time));
  
  if (todayDoses.length === 0) {
    todayEl.innerHTML = '<div class="empty-state">✅ No medicines scheduled for today!<br>Add a medicine to get started.</div>';
    return;
  }
  
  todayEl.innerHTML = todayDoses.map(d => {
    const med = meds.find(m => m.id === d.medId) || {name:"(deleted)", dosage:""};
    const time12 = formatTime12Hour(d.time);
    return `
      <div class="dose-card">
        <div class="dose-info">
          <div class="medicine-name">${med.name}</div>
          <div class="medicine-dosage">${med.dosage}</div>
          <div class="dose-time">⏰ ${time12}</div>
          <span class="badge status-${d.status}">${d.status}</span>
        </div>
        <div class="dose-actions">
          <button class="btn-taken" onclick="setStatus('${d.id}','Taken')">✅ Taken</button>
          <button class="btn-snooze" onclick="setStatus('${d.id}','Snoozed')">⏰ Snooze</button>
          <button class="btn-skip" onclick="setStatus('${d.id}','Skipped')">⏭️ Skip</button>
        </div>
      </div>
    `;
  }).join("");
}

async function renderWeekly() {
  if (!currentUser) {
    weeklyEl.innerHTML = '<div class="empty-state">Please log in to see your progress.</div>';
    return;
  }
  const days = [];
  for (let i=6;i>=0;i--) { 
    const d = new Date(); 
    d.setDate(d.getDate()-i); 
    days.push(fmtDate(d)); 
  }
  
  const rows = await Promise.all(days.map(async dateStr => {
    const ds = await queryDosesByDate(dateStr);
    const userDs = ds.filter(d => d.ownerId === currentUser.id);
    const pct = userDs.length ? Math.round(userDs.filter(d => d.status === "Taken").length * 100 / userDs.length) : 0;
    const dateObj = new Date(dateStr);
    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
    const monthDay = dateStr.slice(5);
    
    return `
      <div class="progress-row">
        <div class="progress-date">${dayName}<br>${monthDay}</div>
        <div class="progress-bar">
          <div class="progress-fill" style="width:${pct}%">${pct > 10 ? pct + '%' : ''}</div>
        </div>
        <div class="progress-percent">${pct}%</div>
      </div>
    `;
  }));
  
  weeklyEl.innerHTML = rows.join("") || '<div class="empty-state">No data available yet</div>';
}

// Notifications & TTS
function requestNotifyPermission() {
  if (!("Notification" in window)) { 
    alert("⚠️ Notifications are not supported in this browser"); 
    return; 
  }
  Notification.requestPermission().then(permission => {
    if (permission === "granted") {
      alert("✅ Notifications enabled! You will receive reminders even when the app is closed.");
    } else if (permission === "denied") {
      alert("⚠️ Notifications are blocked. Please enable them in your browser settings to receive reminders.");
    }
  });
}

function showNotification(dose, med) {
  // Always try to show notification, even if permission not granted yet
  if (!("Notification" in window)) {
    console.warn("Notifications not supported in this browser");
    // Fallback: show alert if notifications not supported
    const time12 = formatTime12Hour(dose.time);
    alert(`⏰ Reminder: Time to take ${med?.name || "medicine"} ${med?.dosage ? "(" + med.dosage + ")" : ""} at ${time12}`);
    return;
  }
  
  // Request permission if not granted
  if (Notification.permission === "default") {
    Notification.requestPermission().then(permission => {
      if (permission === "granted") {
        createNotification(dose, med);
      } else {
        // Fallback to alert if permission denied
        const time12 = formatTime12Hour(dose.time);
        alert(`⏰ Reminder: Time to take ${med?.name || "medicine"} ${med?.dosage ? "(" + med.dosage + ")" : ""} at ${time12}`);
      }
    });
  } else if (Notification.permission === "granted") {
    createNotification(dose, med);
  } else {
    // Permission denied - use alert as fallback
    const time12 = formatTime12Hour(dose.time);
    alert(`⏰ Reminder: Time to take ${med?.name || "medicine"} ${med?.dosage ? "(" + med.dosage + ")" : ""} at ${time12}`);
  }
}

function createNotification(dose, med) {
  const time12 = formatTime12Hour(dose.time);
  try {
    const notification = new Notification("⏰ Time to take " + (med?.name || "medicine"), {
      body: `${med?.dosage || ""} at ${time12}`,
      tag: dose.id,
      icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E💊%3C/text%3E%3C/svg%3E",
      badge: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E💊%3C/text%3E%3C/svg%3E",
      requireInteraction: false,
      silent: false
    });
    
    // Auto-close after 10 seconds
    setTimeout(() => notification.close(), 10000);
  } catch (error) {
    console.error("Failed to create notification:", error);
    // Fallback to alert
    const time12 = formatTime12Hour(dose.time);
    alert(`⏰ Reminder: Time to take ${med?.name || "medicine"} ${med?.dosage ? "(" + med.dosage + ")" : ""} at ${time12}`);
  }
}

function speak(dose, med) {
  if (!med?.voice) return;
  if (!("speechSynthesis" in window)) return;
  const utter = new SpeechSynthesisUtterance(`Time to take ${med.name}, ${med.dosage}`);
  speechSynthesis.speak(utter);
}

// Helpers
function val(id){ return document.getElementById(id).value.trim(); }

// Service worker
function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(console.error);
  }
}

// Expose functions for inline onclick
window.setStatus = setStatus;
window.removeTimeSlot = removeTimeSlot;

