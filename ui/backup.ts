const encoder = new TextEncoder();
const magic = encoder.encode("LMATE01");

async function keyFor(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (passphrase.length < 12) throw Error("Use a passphrase with at least 12 characters.");
  const base = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(plain: Uint8Array<ArrayBuffer>, passphrase: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: magic }, key, plain);
  const result = new Uint8Array(35 + ciphertext.byteLength);
  result.set(magic);
  result.set(salt, 7);
  result.set(iv, 23);
  result.set(new Uint8Array(ciphertext), 35);
  return result;
}
export async function unseal(file: Uint8Array<ArrayBuffer>, passphrase: string) {
  if (file.length < 51 || !magic.every((b, i) => file[i] === b)) throw Error("Choose a LinguaMate backup.");
  const key = await keyFor(passphrase, file.slice(7, 23));
  try {
    const payload = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: file.slice(23, 35), additionalData: magic },
      key,
      file.slice(35),
    );
    return JSON.parse(new TextDecoder().decode(payload));
  } catch {
    throw Error("The passphrase is incorrect or this backup is damaged.");
  }
}
