(function (global) {
  'use strict';
  const DB_NAME = 'shifen-personal-storage';
  const DB_VERSION = 1;
  const STORE = 'entries';
  const APP_FOLDER = '拾分 AI-notebook';
  const STATE_FILE = 'personal-data.json';
  const requestPromise = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB 操作失敗'));
  });
  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) return reject(new Error('此瀏覽器不支援 IndexedDB'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('owner', 'owner', { unique: false });
          store.createIndex('owner_kind', ['owner', 'kind'], { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('無法開啟 IndexedDB'));
      request.onblocked = () => reject(new Error('IndexedDB 正在被其他分頁使用，請關閉其他拾分分頁後重試'));
    });
  }
  async function transaction(mode, action) {
    const db = await openDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        let result;
        try { result = action(store); } catch (error) { reject(error); return; }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB 交易失敗'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB 交易已取消'));
      });
    } finally { db.close(); }
  }
  function safeOwner(owner) {
    const value = String(owner || 'guest').trim();
    if (!value || value.length > 256) throw new Error('資料帳戶識別值不正確');
    return value;
  }
  function key(owner, keyName) { return safeOwner(owner) + '::' + String(keyName); }
  const local = {
    async get(owner, keyName) {
      const id = key(owner, keyName);
      return transaction('readonly', store => requestPromise(store.get(id)));
    },
    async put(owner, keyName, value, kind) {
      const id = key(owner, keyName);
      await transaction('readwrite', store => store.put({ id, owner: safeOwner(owner), key: String(keyName), kind: kind || 'json', value, updatedAt: new Date().toISOString() }));
      return id;
    },
    async remove(owner, keyName) {
      await transaction('readwrite', store => store.delete(key(owner, keyName)));
    },
    async list(owner, kind) {
      const ownerValue = safeOwner(owner);
      const rows = await transaction('readonly', store => requestPromise(store.index('owner').getAll(ownerValue)));
      return kind ? rows.filter(row => row.kind === kind) : rows;
    },
    async saveState(owner, state) { return this.put(owner, 'app-state', state, 'json'); },
    async loadState(owner) { const row = await this.get(owner, 'app-state'); return row ? row.value : null; },
    async saveBlob(owner, blobId, blob, metadata) {
      if (!(blob instanceof Blob)) throw new Error('附件必須是 Blob 或 File');
      return this.put(owner, 'blob:' + blobId, { blob, metadata: metadata || {}, size: blob.size, type: blob.type }, 'blob');
    },
    async loadBlob(owner, blobId) { const row = await this.get(owner, 'blob:' + blobId); return row ? row.value : null; },
    async deleteBlob(owner, blobId) { return this.remove(owner, 'blob:' + blobId); }
  };
  function createDrive(tokenProvider, options = {}) {
    const folderName = String(options.folderName || APP_FOLDER);
    const stateFileName = String(options.stateFileName || STATE_FILE);
    if (typeof tokenProvider !== 'function') throw new Error('Drive token provider 必須是函式');
    async function request(url, options) {
      const token = await tokenProvider();
      if (!token) throw new Error('Google Drive 尚未授權，請重新連結');
      const response = await fetch(url, { ...(options || {}), headers: { ...((options && options.headers) || {}), Authorization: 'Bearer ' + token } });
      if (response.status === 401) throw new Error('Google Drive 授權已過期，請重新授權');
      if (!response.ok) { let detail = ''; try { detail = (await response.json()).error.message; } catch (_) {} throw new Error(detail || ('Google Drive HTTP ' + response.status)); }
      return response;
    }
    const esc = value => String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    async function findFile(name, parent, mimeType) {
      const clauses = ["name='" + esc(name) + "'", "trashed=false"];
      if (parent) clauses.push("'" + esc(parent) + "' in parents");
      if (mimeType) clauses.push("mimeType='" + mimeType + "'");
      const q = encodeURIComponent(clauses.join(' and '));
      const response = await request('https://www.googleapis.com/drive/v3/files?q=' + q + '&fields=files(id,name,mimeType,modifiedTime)&pageSize=100&orderBy=modifiedTime%20desc');
      const data = await response.json();
      return data.files && data.files[0] ? data.files[0] : null;
    }
    let folderPromise = null;
    async function folder() {
      if (!folderPromise) folderPromise = (async () => {
        const existing = await findFile(folderName, null, 'application/vnd.google-apps.folder');
        if (existing) return existing.id;
        const response = await request('https://www.googleapis.com/drive/v3/files?fields=id,name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: folderName, mimeType: 'application/vnd.google-apps.folder' }) });
        const created = await response.json();
        if (!created.id) throw new Error('無法建立拾分 Google Drive 資料夾');
        return created.id;
      })().catch(error => { folderPromise = null; throw error; });
      return folderPromise;
    }
    async function upload(name, blob, mimeType, existingId) {
      const parent = await folder();
      const boundary = 'shifen_' + Math.random().toString(36).slice(2);
      const mime = mimeType || blob.type || 'application/octet-stream';
      const metadata = { name, mimeType: mime, ...(existingId ? {} : { parents: [parent] }) };
      const body = new Blob([
        '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(metadata) + '\r\n',
        '--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n', blob, '\r\n--' + boundary + '--'
      ], { type: 'multipart/related; boundary=' + boundary });
      const endpoint = 'https://www.googleapis.com/upload/drive/v3/files' + (existingId ? '/' + encodeURIComponent(existingId) : '') + '?uploadType=multipart&fields=id,name,mimeType,modifiedTime';
      const response = await request(endpoint, { method: existingId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
      return response.json();
    }
    return {
      folder,
      async saveState(state) {
        const existing = await findFile(stateFileName, await folder());
        const blob = new Blob([JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), data: state })], { type: 'application/json' });
        return upload(stateFileName, blob, 'application/json', existing && existing.id);
      },
      async loadState(fileId) {
        const existing = fileId ? { id: String(fileId) } : await findFile(stateFileName, await folder());
        if (!existing) return null;
        const response = await request('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(existing.id) + '?alt=media');
        const payload = await response.json();
        if (!payload || payload.schemaVersion !== 1 || !Object.prototype.hasOwnProperty.call(payload, 'data')) throw new Error('Google Drive 個人資料檔格式不正確');
        return payload.data;
      },
      async uploadBlob(blob, name) { return upload(name || ('附件_' + Date.now()), blob, blob.type || 'application/octet-stream'); },
      async downloadBlob(fileId) { const response = await request('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media'); return response.blob(); },
      async deleteFile(fileId) { await request('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId), { method: 'DELETE' }); }
    };
  }
  global.ShifenStorage = Object.freeze({ local, createDrive, appFolderName: APP_FOLDER, databaseName: DB_NAME });
})(window);