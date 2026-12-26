import { expect, test } from '@playwright/test';
import {
  contentKeys,
  createSubscriptionKeys,
  decryptMessage,
  encryptMessage,
  fromBase64Url,
  toBase64Url,
} from '../src/main/web-push-crypto';

// The example of RFC 8291 §5 and appendix A.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  ikm: 'S4lYMb_L0FxCeq0WhDx813KgSYqU26kOyzWUdsXYyrg',
  cek: 'oIhVW04MRdy2XN9CiKLxTg',
  nonce: '4h_95klXJ5E_qnoN',
  header: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml',
  tail: 'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

test.describe('web push encryption', () => {
  test('the keys derived from the RFC example are those of the RFC', async () => {
    const keys = contentKeys(
      Buffer.from('kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs', 'base64url'),
      fromBase64Url(RFC.auth),
      fromBase64Url(RFC.uaPublic),
      fromBase64Url(RFC.asPublic),
      fromBase64Url(RFC.salt)
    );
    expect(toBase64Url(keys.ikm)).toBe(RFC.ikm);
    expect(toBase64Url(keys.cek)).toBe(RFC.cek);
    expect(toBase64Url(keys.nonce)).toBe(RFC.nonce);
  });

  test('the message of the RFC example is reproduced, then read back', async () => {
    const body = encryptMessage(
      Buffer.from(RFC.plaintext),
      { publicKey: RFC.uaPublic, auth: RFC.auth },
      { senderPrivate: RFC.asPrivate, salt: fromBase64Url(RFC.salt), recordSize: 4096 }
    );
    const text = toBase64Url(body);
    expect(text.startsWith(RFC.header)).toBe(true);
    expect(text.endsWith(RFC.tail)).toBe(true);
    const plain = decryptMessage(body, {
      privateKey: RFC.uaPrivate,
      publicKey: RFC.uaPublic,
      auth: RFC.auth,
    });
    expect(plain.toString('utf8')).toBe(RFC.plaintext);
  });

  test('a message is read with the right keys only, and a damaged one is refused', async () => {
    const mine = createSubscriptionKeys();
    const other = createSubscriptionKeys();
    const body = encryptMessage(Buffer.from('hello'), mine);
    expect(decryptMessage(body, mine).toString()).toBe('hello');
    expect(() => decryptMessage(body, other)).toThrow();
    expect(() => decryptMessage(body, { ...mine, auth: other.auth })).toThrow();
    const damaged = Buffer.from(body);
    damaged[damaged.length - 3] = (damaged[damaged.length - 3] as number) ^ 1;
    expect(() => decryptMessage(damaged, mine)).toThrow();
    expect(() => decryptMessage(Buffer.alloc(10), mine)).toThrow();
  });

  test('a message of several records is read whole', async () => {
    const keys = createSubscriptionKeys();
    const text = 'abcdefghij'.repeat(60);
    const body = encryptMessage(Buffer.from(text), keys, { recordSize: 128 });
    // (600 bytes in records of 111 bytes of content each)
    expect(decryptMessage(body, keys).toString()).toBe(text);
    expect(decryptMessage(encryptMessage(Buffer.alloc(0), keys), keys).length).toBe(0);
  });
});
