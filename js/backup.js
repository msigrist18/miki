// Backup-Datei: alles in eine Datei, verschlüsselt mit deinem Passwort.
// AES-GCM 256, Schlüssel aus dem Passwort mit PBKDF2 (SHA-256, 310'000 Runden).

const ITER = 310000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64FromBytes(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
}

function bytesFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(password, salt, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPayload(payload, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(payload))));
  return {
    app: 'miki',
    type: 'backup',
    v: 1,
    enc: { alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64FromBytes(salt), iv: b64FromBytes(iv) },
    data: b64FromBytes(cipher),
  };
}

export async function decryptFile(file, password) {
  const key = await deriveKey(password, bytesFromB64(file.enc.salt), file.enc.iter || ITER);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytesFromB64(file.enc.iv) }, key, bytesFromB64(file.data));
    return JSON.parse(dec.decode(plain));
  } catch (e) {
    throw new Error('Falsches Passwort oder beschädigte Datei.');
  }
}

export function inspectFile(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error('Das ist keine Backup-Datei dieser App.'); }
  if (!obj || obj.app !== 'miki') throw new Error('Das ist keine Backup-Datei dieser App.');
  if (obj.type === 'backup' && obj.enc) return { encrypted: true, file: obj };
  if (obj.type === 'daten' && obj.data) return { encrypted: false, payload: obj.data };
  throw new Error('Unbekanntes Dateiformat.');
}

export function backupFileName(today) {
  return `miki-backup-${today}.miki`;
}

// Datei an den Benutzer geben: auf dem iPhone über "Teilen" (Dateien, AirDrop), sonst Download
export async function deliverFile(blob, name) {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'geteilt';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'abgebrochen';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'heruntergeladen';
}
