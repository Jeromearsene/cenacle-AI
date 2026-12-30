// A file that holds secrets: encrypted with what the system keeps for the application (the
// Keychain on macOS, DPAPI on Windows, the keyring on Linux) when it can, as it always was when it
// cannot. Electron-free: the encryption is given, so it is tested with one of its own.
import fs from 'node:fs';

export interface Secrets {
  /** The system can keep a key for the application, and it is a real one. */
  available(): boolean;
  encrypt(text: string): Buffer;
  /** Throws when the key is not the one the text was encrypted with. */
  decrypt(data: Buffer): string;
}

/** What an encrypted file starts with: a file that does not is the plain text it used to be. */
const MARK = 'cenacle-secret-v1:';

export type SecretRead =
  /** There is no such file. */
  | { status: 'missing' }
  | { status: 'ok'; text: string /** It was not encrypted: it can be now. */; plain: boolean }
  /** It is encrypted, and what would open it is not there (another key, a locked keyring). */
  | { status: 'unreadable' };

export function readSecret(file: string, secrets: Secrets): SecretRead {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    return { status: 'missing' };
  }
  if (!content.startsWith(MARK)) return { status: 'ok', text: content, plain: true };
  if (!secrets.available()) return { status: 'unreadable' };
  try {
    const text = secrets.decrypt(Buffer.from(content.slice(MARK.length), 'base64'));
    return { status: 'ok', text, plain: false };
  } catch {
    return { status: 'unreadable' };
  }
}

/**
 * Writes the text, encrypted when the system can; a write that fails halfway never leaves a file
 * half written. Returns whether what was written is encrypted.
 */
export function writeSecret(file: string, text: string, secrets: Secrets): boolean {
  let content = text;
  let encrypted = false;
  if (secrets.available()) {
    try {
      content = MARK + secrets.encrypt(text).toString('base64');
      encrypted = true;
    } catch {
      /* the text is kept as it was before this existed */
    }
  }
  const temporary = `${file}.tmp`;
  try {
    fs.writeFileSync(temporary, content, { mode: 0o600 });
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
  return encrypted;
}
