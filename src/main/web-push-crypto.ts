// Web Push message encryption (RFC 8291, content coding "aes128gcm" of RFC 8188). A push service
// hands over what an application server sent, encrypted for the keys of the subscription; this
// reads it. Nothing here needs Electron, so it can be tested alone.

import { createCipheriv, createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';

const CURVE = 'prime256v1';
const TAG = 16;
const KEY_INFO = Buffer.from('WebPush: info\0', 'latin1');
const CEK_INFO = Buffer.from('Content-Encoding: aes128gcm\0', 'latin1');
const NONCE_INFO = Buffer.from('Content-Encoding: nonce\0', 'latin1');

export const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');
export const fromBase64Url = (text: string): Buffer => Buffer.from(text, 'base64url');

/** The keys of a subscription: what the push service and the sender need, and what stays here. */
export interface SubscriptionKeys {
  /** The private key (32 bytes), base64url. */
  privateKey: string;
  /** The public key (65 bytes, uncompressed), base64url. */
  publicKey: string;
  /** The authentication secret (16 bytes), base64url. */
  auth: string;
}

export function createSubscriptionKeys(): SubscriptionKeys {
  const ecdh = createECDH(CURVE);
  ecdh.generateKeys();
  return {
    privateKey: toBase64Url(ecdh.getPrivateKey()),
    publicKey: toBase64Url(ecdh.getPublicKey()),
    auth: toBase64Url(randomBytes(16)),
  };
}

/** The keys that open one message, from the ECDH secret and the two public keys (RFC 8291 §3.4). */
export function contentKeys(
  secret: Uint8Array,
  auth: Uint8Array,
  receiverPublic: Uint8Array,
  senderPublic: Uint8Array,
  salt: Uint8Array
): { ikm: Buffer; cek: Buffer; nonce: Buffer } {
  const info = Buffer.concat([KEY_INFO, receiverPublic, senderPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', secret, auth, info, 32));
  return {
    ikm,
    cek: Buffer.from(hkdfSync('sha256', ikm, salt, CEK_INFO, 16)),
    nonce: Buffer.from(hkdfSync('sha256', ikm, salt, NONCE_INFO, 12)),
  };
}

// The nonce of a record is the base nonce with the record's number xor-ed into its last bytes.
function recordNonce(base: Buffer, index: number): Buffer {
  const nonce = Buffer.from(base);
  let rest = index;
  for (let i = nonce.length - 1; i >= nonce.length - 6 && rest > 0; i--) {
    nonce[i] = (nonce[i] as number) ^ (rest & 0xff);
    rest = Math.floor(rest / 256);
  }
  return nonce;
}

/** Reads a message as the push service delivers it. Throws if it is not for these keys. */
export function decryptMessage(body: Uint8Array, keys: SubscriptionKeys): Buffer {
  const data = Buffer.from(body);
  if (data.length < 21) throw new Error('message too short');
  const salt = data.subarray(0, 16);
  const recordSize = data.readUInt32BE(16);
  const idLength = data[20] as number;
  const headerEnd = 21 + idLength;
  if (idLength !== 65 || data.length < headerEnd + TAG + 1) throw new Error('unexpected header');
  if (recordSize < TAG + 2) throw new Error('record size too small');
  const senderPublic = data.subarray(21, headerEnd);

  const ecdh = createECDH(CURVE);
  ecdh.setPrivateKey(fromBase64Url(keys.privateKey));
  const secret = ecdh.computeSecret(senderPublic);
  const { cek, nonce } = contentKeys(
    secret,
    fromBase64Url(keys.auth),
    fromBase64Url(keys.publicKey),
    senderPublic,
    salt
  );

  const parts: Buffer[] = [];
  let index = 0;
  for (let at = headerEnd; at < data.length; at += recordSize, index++) {
    const record = data.subarray(at, Math.min(at + recordSize, data.length));
    if (record.length <= TAG) throw new Error('record too short');
    const decipher = createDecipheriv('aes-128-gcm', cek, recordNonce(nonce, index));
    decipher.setAuthTag(record.subarray(record.length - TAG));
    const plain = Buffer.concat([
      decipher.update(record.subarray(0, record.length - TAG)),
      decipher.final(),
    ]);
    // Padding: zeros after a delimiter that is 1, or 2 on the last record.
    let end = plain.length;
    while (end > 0 && plain[end - 1] === 0) end--;
    const last = at + recordSize >= data.length;
    if (end === 0 || plain[end - 1] !== (last ? 2 : 1)) throw new Error('bad padding');
    parts.push(plain.subarray(0, end - 1));
  }
  return Buffer.concat(parts);
}

/**
 * The other side, for tests and for a fake server: encrypts a message for a subscription, as an
 * application server would. `senderPrivate` and `salt` are only given to reproduce a known
 * message.
 */
export function encryptMessage(
  plaintext: Uint8Array,
  receiver: { publicKey: string; auth: string },
  options: { senderPrivate?: string; salt?: Uint8Array; recordSize?: number } = {}
): Buffer {
  const sender = createECDH(CURVE);
  if (options.senderPrivate) sender.setPrivateKey(fromBase64Url(options.senderPrivate));
  else sender.generateKeys();
  const senderPublic = sender.getPublicKey();
  const receiverPublic = fromBase64Url(receiver.publicKey);
  const salt = Buffer.from(options.salt ?? randomBytes(16));
  const { cek, nonce } = contentKeys(
    sender.computeSecret(receiverPublic),
    fromBase64Url(receiver.auth),
    receiverPublic,
    senderPublic,
    salt
  );
  const recordSize = options.recordSize ?? 4096;
  const room = recordSize - TAG - 1;
  const input = Buffer.from(plaintext);
  const records: Buffer[] = [];
  for (let at = 0, index = 0; at === 0 || at < input.length; at += room, index++) {
    const chunk = input.subarray(at, at + room);
    const last = at + room >= input.length;
    const cipher = createCipheriv('aes-128-gcm', cek, recordNonce(nonce, index));
    const sealed = Buffer.concat([
      cipher.update(Buffer.concat([chunk, Buffer.from([last ? 2 : 1])])),
      cipher.final(),
    ]);
    records.push(Buffer.concat([sealed, cipher.getAuthTag()]));
    if (last) break;
  }
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(recordSize, 16);
  header[20] = senderPublic.length;
  return Buffer.concat([header, senderPublic, ...records]);
}
