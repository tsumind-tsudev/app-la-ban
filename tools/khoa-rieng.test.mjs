// MH1: khoá riêng cục bộ phải là PKCS#8 mã hoá, passphrase đọc từ biến môi trường / tệp KEY=VALUE 600.
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { docPassphrase, maHoaPem, napKhoaMaHoa } from './khoa-rieng.mjs';

const thuMuc = mkdtempSync(join(tmpdir(), 'khoa-rieng-'));
chmodSync(thuMuc, 0o700);
after(() => rmSync(thuMuc, { recursive: true, force: true }));
const BIEN = 'LA_BAN_THU_PASS';
process.env[BIEN] = 'test-token-not-real';

test('mã hoá PEM -> ENCRYPTED PRIVATE KEY, nạp lại cùng khoá, ký/xác minh được', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const ma = maHoaPem(privateKey.export({ type: 'pkcs8', format: 'pem' }), BIEN);
  assert.match(ma, /^-----BEGIN ENCRYPTED PRIVATE KEY-----/);
  const tep = join(thuMuc, 'k.pem');
  writeFileSync(tep, ma, { mode: 0o600 });
  const k = napKhoaMaHoa(tep, BIEN);
  assert.deepEqual(createPublicKey(k).export({ format: 'jwk' }), publicKey.export({ format: 'jwk' }));
  const cky = sign(null, Buffer.from('mau'), k);
  assert.ok(verify(null, Buffer.from('mau'), publicKey, cky));
});

test('từ chối khoá bản rõ, quyền mở, sai passphrase', () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const ro = join(thuMuc, 'ro.pem');
  writeFileSync(ro, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  assert.throws(() => napKhoaMaHoa(ro, BIEN), /BẢN RÕ/);
  const mo = join(thuMuc, 'mo.pem');
  writeFileSync(mo, maHoaPem(privateKey.export({ type: 'pkcs8', format: 'pem' }), BIEN));
  chmodSync(mo, 0o644);
  assert.throws(() => napKhoaMaHoa(mo, BIEN), /chmod 600/);
  chmodSync(mo, 0o600);
  process.env[BIEN] = 'sai-test-token-not-real';
  assert.throws(() => napKhoaMaHoa(mo, BIEN));
  process.env[BIEN] = 'test-token-not-real';
});

test('passphrase từ tệp KEY=VALUE (có/không nháy) khi thiếu biến môi trường', () => {
  const tep = join(thuMuc, 'p.env');
  writeFileSync(tep, "# chu thich\nA_PASS='test-token-not-real'\nB_PASS=test-token-not-real=\n", { mode: 0o600 });
  assert.equal(docPassphrase('A_PASS', tep), 'test-token-not-real');
  assert.equal(docPassphrase('B_PASS', tep), 'test-token-not-real=');
  assert.throws(() => docPassphrase('C_PASS', tep), /không có C_PASS/);
});
