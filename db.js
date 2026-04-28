// IndexedDB helper functions
const DB_NAME = "smart_meds";
const DB_VERSION = 2;
let db;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("meds")) {
        db.createObjectStore("meds", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("doses")) {
        const store = db.createObjectStore("doses", { keyPath: "id" });
        store.createIndex("by_date", "date");
      }
      if (!db.objectStoreNames.contains("users")) {
        const store = db.createObjectStore("users", { keyPath: "id" });
        // login is either a normalized email or normalized mobile number.
        store.createIndex("by_login", "login", { unique: true });
      }
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

async function put(store, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function bulkPut(store, values) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const os = tx.objectStore(store);
    values.forEach(v => os.put(v));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAll(store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function queryDosesByDate(dateStr) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("doses", "readonly");
    const idx = tx.objectStore("doses").index("by_date");
    const req = idx.getAll(dateStr);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function updateDoseStatus(id, status) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("doses", "readwrite");
    const os = tx.objectStore("doses");
    const getReq = os.get(id);
    getReq.onsuccess = () => {
      const dose = getReq.result;
      if (!dose) return resolve();
      dose.status = status;
      dose.actionAt = Date.now();
      os.put(dose);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getDoseById(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("doses", "readonly");
    const req = tx.objectStore("doses").get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function createUser(userRecord) {
  return put("users", userRecord);
}

async function getUserByLogin(login) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("users", "readonly");
    const idx = tx.objectStore("users").index("by_login");
    const req = idx.get(login);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

