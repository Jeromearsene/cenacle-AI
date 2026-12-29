import { expect, test } from '@playwright/test';
import {
  contentKeys,
  createSubscriptionKeys,
  decryptAesgcm,
  decryptMessage,
  decryptPush,
  encryptAesgcm,
  encryptMessage,
  fromBase64Url,
  headerParam,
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

  test('the older "aesgcm" coding is read, with its padding and several records', async () => {
    const keys = createSubscriptionKeys();
    const sent = encryptAesgcm(Buffer.from('{"title":"Hi"}'), keys, { padding: 5 });
    const headers = { encryption: sent.encryption, cryptoKey: sent.cryptoKey };
    expect(decryptAesgcm(sent.body, headers, keys).toString()).toBe('{"title":"Hi"}');
    const text = 'abcdefghij'.repeat(40);
    const many = encryptAesgcm(Buffer.from(text), keys, { recordSize: 100 });
    expect(
      decryptAesgcm(
        many.body,
        { encryption: many.encryption, cryptoKey: many.cryptoKey },
        keys
      ).toString()
    ).toBe(text);
    expect(() => decryptAesgcm(sent.body, headers, createSubscriptionKeys())).toThrow();
    expect(() => decryptAesgcm(sent.body, { encryption: sent.encryption }, keys)).toThrow(
      'missing'
    );
  });

  test('a push is read in whichever coding the service names, and an unknown one is refused', async () => {
    const keys = createSubscriptionKeys();
    const modern = encryptMessage(Buffer.from('one'), keys);
    expect(decryptPush(modern, {}, keys).toString()).toBe('one');
    expect(decryptPush(modern, { encoding: 'aes128gcm' }, keys).toString()).toBe('one');
    const old = encryptAesgcm(Buffer.from('two'), keys);
    expect(
      decryptPush(
        old.body,
        { encoding: 'aesgcm', encryption: old.encryption, crypto_key: old.cryptoKey },
        keys
      ).toString()
    ).toBe('two');
    expect(() => decryptPush(modern, { encoding: 'other' }, keys)).toThrow('unsupported');
    expect(headerParam('dh=abc;p256ecdsa=def', 'p256ecdsa')).toBe('def');
    expect(headerParam('salt=x, rs=4096', 'rs')).toBe('4096');
    expect(headerParam(undefined, 'dh')).toBeUndefined();
  });
});
