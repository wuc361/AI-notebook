'use strict';
const assert = require('node:assert/strict');
require('fake-indexeddb/auto');
global.window = global;
const fs = require('node:fs');
global.Blob = Blob;
eval(fs.readFileSync('storage.js', 'utf8'));

async function testIndexedDB() {
  const ownerA = 'student-a', ownerB = 'student-b';
  const a = { records: [{ id: 'a1', question: 'A' }], days: ['2026-12-07'] };
  const b = { records: [{ id: 'b1', question: 'B' }] };
  await ShifenStorage.local.saveState(ownerA, a);
  await ShifenStorage.local.saveState(ownerB, b);
  assert.deepEqual(await ShifenStorage.local.loadState(ownerA), a);
  assert.deepEqual(await ShifenStorage.local.loadState(ownerB), b);
  const blob = new Blob(['photo bytes'], { type: 'image/jpeg' });
  await ShifenStorage.local.saveBlob(ownerA, 'photo-1', blob, { recordId: 'a1' });
  const stored = await ShifenStorage.local.loadBlob(ownerA, 'photo-1');
  assert.equal(await stored.blob.text(), 'photo bytes');
  assert.deepEqual(stored.metadata, { recordId: 'a1' });
  assert.equal(await ShifenStorage.local.loadBlob(ownerB, 'photo-1'), null);
  assert.equal((await ShifenStorage.local.list(ownerA, 'blob')).length, 1);
  await ShifenStorage.local.deleteBlob(ownerA, 'photo-1');
  assert.equal(await ShifenStorage.local.loadBlob(ownerA, 'photo-1'), null);
  await ShifenStorage.local.remove(ownerA, 'app-state');
  assert.equal(await ShifenStorage.local.loadState(ownerA), null);
}

async function testDriveAdapter() {
  const files = new Map(); let nextId = 1; let folderId = null; let authHeaderSeen = false;
  global.fetch = async (url, options = {}) => {
    const u = new URL(url); const method = options.method || 'GET';
    authHeaderSeen = authHeaderSeen || !!options.headers?.Authorization;
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const q = decodeURIComponent(u.searchParams.get('q') || '');
      const found = [...files.values()].filter(f => q.includes("name='" + f.name + "'") && (!q.includes("'" ) || !q.includes("in parents") || q.includes("'" + f.parent + "' in parents")) && (!q.includes('mimeType=') || q.includes("mimeType='" + f.mimeType + "'")));
      return new Response(JSON.stringify({ files: found.map(({ id, name, mimeType }) => ({ id, name, mimeType })) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.pathname === '/drive/v3/files' && method === 'POST') {
      const meta = JSON.parse(options.body); folderId = 'folder-' + nextId++;
      files.set(folderId, { id: folderId, name: meta.name, mimeType: meta.mimeType, parent: null, content: '' });
      return new Response(JSON.stringify({ id: folderId, name: meta.name }), { status: 200 });
    }
    if (u.pathname === '/upload/drive/v3/files') {
      const body = await options.body.text();
      const chunks = body.split('\r\n');
      const metaStart = body.indexOf('{'); const metaEnd = body.indexOf('\r\n', metaStart);
      const meta = JSON.parse(body.slice(metaStart, metaEnd));
      const contentStart = body.indexOf('\r\n\r\n', metaEnd) + 4;
      const contentEnd = body.lastIndexOf('\r\n--');
      const content = body.slice(contentStart, contentEnd);
      const id = (method === 'PATCH' ? u.pathname.split('/').pop() : 'file-' + nextId++);
      const prior = files.get(id);
      files.set(id, { id, name: meta.name || prior?.name, mimeType: meta.mimeType || prior?.mimeType, parent: meta.parents?.[0] || prior?.parent || folderId, content });
      const f = files.get(id);
      return new Response(JSON.stringify({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: new Date().toISOString() }), { status: 200 });
    }
    const match = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (match && u.searchParams.get('alt') === 'media') {
      const f = files.get(decodeURIComponent(match[1]));
      return f ? new Response(f.content, { status: 200, headers: { 'Content-Type': f.mimeType } }) : new Response('missing', { status: 404 });
    }
    if (match && method === 'DELETE') { files.delete(decodeURIComponent(match[1])); return new Response(null, { status: 204 }); }
    return new Response(JSON.stringify({ error: { message: 'Unexpected mock request ' + method + ' ' + u.href } }), { status: 500 });
  };
  const drive = ShifenStorage.createDrive(async () => 'mock-access-token', { folderName: '拾分 Storage Test', stateFileName: 'storage-test-data.json' });
  const isolatedFolderId = await drive.folder();
  assert.equal(files.get(isolatedFolderId).name, '拾分 Storage Test');
  const payload = { schemaVersion: 1, records: [{ id: 'r1', question: 'sample' }] };
  const saved = await drive.saveState(payload);
  assert.equal(files.get(saved.id).name, 'storage-test-data.json');
  assert.ok(saved.id);
  assert.deepEqual(await drive.loadState(saved.id), payload);
  assert.deepEqual(await drive.loadState(), payload);
  const attachment = await drive.uploadBlob(new Blob(['pdf sample'], { type: 'application/pdf' }), 'sample.pdf');
  assert.ok(attachment.id);
  assert.equal(await (await drive.downloadBlob(attachment.id)).text(), 'pdf sample');
  await drive.deleteFile(attachment.id);
  assert.equal(files.has(attachment.id), false);
  assert.equal(authHeaderSeen, true);
  const unauthorized = ShifenStorage.createDrive(async () => 'expired-token');
  global.fetch = async () => new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 });
  await assert.rejects(() => unauthorized.folder(), /授權已過期/);
}

(async () => { await testIndexedDB(); await testDriveAdapter(); console.log('PASS: IndexedDB isolation, JSON persistence, Blob persistence, Drive state, attachment upload/download/delete, and expired-token handling.'); })().catch(error => { console.error(error); process.exitCode = 1; });