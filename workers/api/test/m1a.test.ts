// M1a bước 3 (SEC-IAP) - hàm thuần quyền lợi: đọc phản hồi Google, RTDN, JWT OIDC, gộp quyền lợi, mã hoá token.
import { describe, expect, it } from 'vitest';
import { b64urlTuByte, b64urlTuChuoi } from '../src/thuan/ma-hoa';
import {
  conHieuLuc,
  docGoiDangKy,
  docMuaMotLan,
  docRtdn,
  giaiMaTokenQl,
  kidKhoaQl,
  kidJwt,
  kiemJwtGoogle,
  LoiJwtGoogle,
  maHoaToken,
  thuocKhoaHienTai,
  tongHopQuyenLoi,
  trangThaiGhiDe,
  goiBanTrongApp,
} from '../src/thuan/quyen-loi';

const BAY_GIO = Date.parse('2026-11-03T12:00:00Z');
const GOI = 'com.tsudev.laban';
const TOKEN = 'abcdefghijklmnop.AO-J1Oz_token-thu';

const goi = (trangThai: string, o: Record<string, unknown> = {}) => ({
  subscriptionState: trangThai,
  latestOrderId: 'GPA.1234-5678',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  lineItems: [{ productId: 'tsudev_pro', expiryTime: '2027-11-03T12:00:00Z', autoRenewingPlan: { autoRenewEnabled: true } }],
  ...o,
});

describe('docGoiDangKy', () => {
  it('ánh xạ trạng thái Google -> trạng thái nội bộ, đọc hạn / tự gia hạn / thử', () => {
    const kq = docGoiDangKy(goi('SUBSCRIPTION_STATE_ACTIVE', { testPurchase: {} }), 'tsudev_pro');
    expect(kq).toEqual({
      trangThai: 'active',
      hetHan: Date.parse('2027-11-03T12:00:00Z'),
      tuDongGiaHan: true,
      daXacNhan: false,
      maDon: 'GPA.1234-5678',
      thu: true,
      taiKhoan: null,
      tokenLienKet: null,
    });
    expect(docGoiDangKy(goi('SUBSCRIPTION_STATE_IN_GRACE_PERIOD'), 'tsudev_pro')?.trangThai).toBe('grace');
    expect(docGoiDangKy(goi('SUBSCRIPTION_STATE_ON_HOLD'), 'tsudev_pro')?.trangThai).toBe('on_hold');
    expect(docGoiDangKy(goi('SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED'), 'tsudev_pro')?.trangThai).toBe('expired');
    expect(docGoiDangKy(goi('LA'), 'tsudev_pro')?.trangThai).toBe('pending');
  });
  it('gói trả trước `nam` (prepaid) -> không tự gia hạn', () => {
    const g = goi('SUBSCRIPTION_STATE_ACTIVE', {
      lineItems: [{ productId: 'tsudev_pro', expiryTime: '2027-11-20T00:00:00Z', prepaidPlan: { allowExtendAfterTime: '2026-11-20T00:00:00Z' } }],
    });
    expect(docGoiDangKy(g, 'tsudev_pro')).toMatchObject({ trangThai: 'active', hetHan: Date.parse('2027-11-20T00:00:00Z'), tuDongGiaHan: false });
  });
  it('token của sản phẩm khác -> null; thiếu expiryTime -> hạn 0 (không có hiệu lực)', () => {
    expect(docGoiDangKy(goi('SUBSCRIPTION_STATE_ACTIVE'), 'khac')).toBeNull();
    const kq = docGoiDangKy(goi('SUBSCRIPTION_STATE_ACTIVE', { lineItems: [{ productId: 'tsudev_pro' }] }), 'tsudev_pro');
    expect(kq?.hetHan).toBe(0);
    expect(conHieuLuc(kq?.trangThai ?? '', kq?.hetHan ?? 0, BAY_GIO)).toBe(false);
  });
});

describe('docMuaMotLan', () => {
  it('0 đã mua (vĩnh viễn), 2 chờ, 1 huỷ -> thu hồi; purchaseType 0 = mua thử', () => {
    expect(docMuaMotLan({ purchaseState: 0, acknowledgementState: 1, purchaseType: 0 }, 'pro_tron_doi')).toMatchObject({
      trangThai: 'active',
      hetHan: null,
      daXacNhan: true,
      thu: true,
    });
    expect(docMuaMotLan({ purchaseState: 2 }, 'pro_tron_doi')?.trangThai).toBe('pending');
    expect(docMuaMotLan({ purchaseState: 1 }, 'pro_tron_doi')?.trangThai).toBe('revoked');
    expect(docMuaMotLan({ purchaseState: 0, productId: 'khac' }, 'pro_tron_doi')).toBeNull();
  });
});

describe('tongHopQuyenLoi / conHieuLuc / trangThaiGhiDe', () => {
  it('không dòng / chỉ dòng hết hạn -> không Pro', () => {
    expect(tongHopQuyenLoi([], BAY_GIO)).toEqual({ pro: false, khongQuangCao: false, hetHan: null });
    expect(tongHopQuyenLoi([{ state: 'active', expires_at: BAY_GIO - 1 }, { state: 'revoked', expires_at: null }], BAY_GIO).pro).toBe(false);
  });
  it('đã huỷ gia hạn nhưng còn hạn vẫn Pro; lấy hạn xa nhất; có vĩnh viễn -> hetHan null', () => {
    expect(tongHopQuyenLoi([{ state: 'canceled', expires_at: BAY_GIO + 10 }, { state: 'grace', expires_at: BAY_GIO + 99 }], BAY_GIO)).toEqual({
      pro: true,
      khongQuangCao: true,
      hetHan: BAY_GIO + 99,
    });
    expect(tongHopQuyenLoi([{ state: 'active', expires_at: BAY_GIO + 10 }, { state: 'active', expires_at: null }], BAY_GIO).hetHan).toBeNull();
    expect(conHieuLuc('on_hold', BAY_GIO + 10, BAY_GIO)).toBe(false);
    expect(conHieuLuc('paused', null, BAY_GIO)).toBe(false);
  });
  it('đã thu hồi thì Google không mở lại được', () => {
    expect(trangThaiGhiDe('revoked', 'active')).toBe('revoked');
    expect(trangThaiGhiDe('expired', 'active')).toBe('active');
    expect(trangThaiGhiDe(null, 'grace')).toBe('grace');
  });
});

const b64 = (o: unknown) => btoa(JSON.stringify(o));

describe('docRtdn', () => {
  it('gói đăng ký / mã mua một lần cũ bị bỏ / hoàn tiền / thử', () => {
    const dsGoi = [GOI];
    expect(docRtdn(b64({ packageName: GOI, eventTimeMillis: '1', subscriptionNotification: { notificationType: 2, purchaseToken: TOKEN, subscriptionId: 'tsudev_pro' } }), dsGoi)).toEqual({
      loai: 'sub',
      goi: GOI,
      token: TOKEN,
      sanPham: 'tsudev_pro',
      kieu: 2,
    });
    expect(docRtdn(b64({ packageName: GOI, oneTimeProductNotification: { notificationType: 1, purchaseToken: TOKEN, sku: 'pro_tron_doi' } }), dsGoi)).toEqual({ loai: 'bo', lyDo: 'san-pham' });
    expect(docRtdn(b64({ packageName: GOI, voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: 'GPA.1', productType: 1 } }), dsGoi)).toEqual({ loai: 'hoan', goi: GOI, token: TOKEN });
    expect(docRtdn(b64({ packageName: GOI, testNotification: { version: '1.0' } }), dsGoi)).toEqual({ loai: 'thu', goi: GOI });
  });
  it('gói lạ / sản phẩm lạ / sai loại sản phẩm / dữ liệu hỏng -> bỏ qua', () => {
    const dsGoi = [GOI];
    expect(docRtdn(b64({ packageName: 'com.khac', testNotification: {} }), dsGoi)).toEqual({ loai: 'bo', lyDo: 'goi' });
    expect(docRtdn(b64({ packageName: GOI, subscriptionNotification: { notificationType: 2, purchaseToken: TOKEN, subscriptionId: 'pro_tron_doi' } }), dsGoi)).toEqual({ loai: 'bo', lyDo: 'san-pham' });
    expect(docRtdn(b64({ packageName: GOI, subscriptionNotification: { notificationType: 2, purchaseToken: 'ngan', subscriptionId: 'tsudev_pro' } }), dsGoi)).toEqual({ loai: 'bo', lyDo: 'dang' });
    expect(docRtdn('%%%', dsGoi)).toEqual({ loai: 'bo', lyDo: 'base64' });
    expect(docRtdn(btoa('khong-json'), dsGoi)).toEqual({ loai: 'bo', lyDo: 'json' });
    expect(docRtdn(b64({ packageName: GOI }), dsGoi)).toEqual({ loai: 'bo', lyDo: 'khong-loai' });
  });
});

async function taoKhoaRsa(kid = 'g1') {
  const cap = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const jwk = { ...((await crypto.subtle.exportKey('jwk', cap.publicKey)) as JsonWebKey), kid };
  const ky = async (claims: Record<string, unknown>, h: Record<string, unknown> = { alg: 'RS256', kid }) => {
    const dau = `${b64urlTuChuoi(JSON.stringify(h))}.${b64urlTuChuoi(JSON.stringify(claims))}`;
    const cks = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cap.privateKey, new TextEncoder().encode(dau));
    return `${dau}.${b64urlTuByte(cks)}`;
  };
  return { jwk, ky };
}

describe('kiemJwtGoogle', () => {
  const giay = Math.floor(BAY_GIO / 1000);
  const p = { aud: 'https://compass-api.tsudev.com/v1/play/rtdn', email: 'rtdn@du-an.iam.gserviceaccount.com', bayGioGiay: giay };
  const dung = { iss: 'https://accounts.google.com', aud: p.aud, email: p.email, email_verified: true, iat: giay - 10, exp: giay + 3600 };

  it('JWT đúng -> qua; kid đọc được', async () => {
    const k = await taoKhoaRsa();
    const t = await k.ky(dung);
    await expect(kiemJwtGoogle(t, [k.jwk], p)).resolves.toBeUndefined();
    expect(kidJwt(t)).toBe('g1');
    await expect(kiemJwtGoogle(await k.ky({ ...dung, iss: 'accounts.google.com' }), [k.jwk], p)).resolves.toBeUndefined();
  });

  it.each([
    ['aud', { aud: 'https://khac' }],
    ['email', { email: 'ke-gia@x.iam.gserviceaccount.com' }],
    ['email', { email_verified: false }],
    ['iss', { iss: 'https://ke-gia.example' }],
    ['het-han', { exp: giay - 3600 }],
    ['het-han', { iat: giay + 3600 }],
  ])('claim sai -> %s', async (ma, sai) => {
    const k = await taoKhoaRsa();
    await expect(kiemJwtGoogle(await k.ky({ ...dung, ...sai }), [k.jwk], p)).rejects.toMatchObject({ ma });
  });

  it('khoá khác / kid lạ / thiếu / alg none -> từ chối', async () => {
    const k = await taoKhoaRsa();
    const khac = await taoKhoaRsa();
    await expect(kiemJwtGoogle(await khac.ky(dung), [k.jwk], p)).rejects.toMatchObject({ ma: 'chu-ky' });
    await expect(kiemJwtGoogle(await k.ky(dung, { alg: 'RS256', kid: 'la' }), [k.jwk], p)).rejects.toMatchObject({ ma: 'kid' });
    await expect(kiemJwtGoogle(await k.ky(dung, { alg: 'none', kid: 'g1' }), [k.jwk], p)).rejects.toMatchObject({ ma: 'dinh-dang' });
    await expect(kiemJwtGoogle(null, [k.jwk], p)).rejects.toBeInstanceOf(LoiJwtGoogle);
    await expect(kiemJwtGoogle('a.b', [k.jwk], p)).rejects.toMatchObject({ ma: 'dinh-dang' });
  });
});

const khoaNgauNhien = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

/** Bản mã định dạng cũ `v1.<iv>.<ma>` (trước XK2) - dựng lại để kiểm tương thích ngược. */
async function maHoaV1(khoaB64: string, token: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(khoaB64), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode('la-ban/quyen-loi/v1');
  const ma = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, k, new TextEncoder().encode(token));
  return `v1.${b64urlTuByte(iv)}.${b64urlTuByte(ma)}`;
}

describe('maHoaToken / giaiMaTokenQl', () => {
  const khoa = khoaNgauNhien();
  it('khứ hồi; bản mã v2 mang kid, không chứa token, mỗi lần một IV', async () => {
    const a = await maHoaToken(khoa, TOKEN);
    const b = await maHoaToken(khoa, TOKEN);
    expect(a).not.toBe(b);
    expect(a).not.toContain(TOKEN);
    const kid = await kidKhoaQl(khoa);
    expect(kid).toMatch(/^[A-Za-z0-9_-]{8}$/);
    expect(a.startsWith(`v2.${kid}.`)).toBe(true);
    expect(await giaiMaTokenQl(khoa, a)).toBe(TOKEN);
    expect(await thuocKhoaHienTai(khoa, a)).toBe(true);
  });
  it('sai khoá / sửa bản mã / sửa kid / sai định dạng -> null; khoá sai độ dài -> ném', async () => {
    const a = await maHoaToken(khoa, TOKEN);
    const khac = khoaNgauNhien();
    expect(await giaiMaTokenQl(khac, a)).toBeNull();
    const [v, kid, iv, ma] = a.split('.') as [string, string, string, string];
    expect(await giaiMaTokenQl(khoa, `${v}.${kid}.${iv}.${ma.slice(0, -2)}AA`)).toBeNull();
    expect(await giaiMaTokenQl(khoa, `${v}.${await kidKhoaQl(khac)}.${iv}.${ma}`)).toBeNull();
    expect(await giaiMaTokenQl(khoa, 'v2.x.y')).toBeNull();
    expect(await giaiMaTokenQl(khoa, 'v3.a.b.c')).toBeNull();
    expect(await giaiMaTokenQl([], a)).toBeNull();
    await expect(maHoaToken(btoa('ngan'), TOKEN)).rejects.toThrow('khoa-quyen-loi-sai-do-dai');
  });
  it('XK2 xoay khoá: [mới, cũ] giải được v1 + v2 của khoá cũ; chỉ khoá mới thì không; khoá hỏng trong danh sách bị bỏ qua', async () => {
    const cu = khoaNgauNhien();
    const moi = khoaNgauNhien();
    const v1 = await maHoaV1(cu, TOKEN);
    const v2Cu = await maHoaToken(cu, TOKEN);
    expect(await giaiMaTokenQl(cu, v1)).toBe(TOKEN);
    expect(await giaiMaTokenQl([moi, cu], v1)).toBe(TOKEN);
    expect(await giaiMaTokenQl([moi, cu], v2Cu)).toBe(TOKEN);
    expect(await giaiMaTokenQl([btoa('hong'), cu], v2Cu)).toBe(TOKEN);
    expect(await giaiMaTokenQl(moi, v1)).toBeNull();
    expect(await giaiMaTokenQl(moi, v2Cu)).toBeNull();
    expect(await thuocKhoaHienTai(moi, v2Cu)).toBe(false);
    expect(await thuocKhoaHienTai(moi, v1)).toBe(false);
    expect(await kidKhoaQl(moi)).not.toBe(await kidKhoaQl(cu));
  });
});

describe('goiBanTrongApp (M2, Q56)', () => {
  it('bỏ gói app Pro khỏi luồng bán trong app / RTDN / Voided Purchases', () => {
    const ds = ['com.tsudev.laban', 'com.tsudev.laban.pro'];
    expect(goiBanTrongApp(ds, ['com.tsudev.laban.pro'])).toEqual(['com.tsudev.laban']);
    expect(goiBanTrongApp(ds, [])).toEqual(ds);
    expect(goiBanTrongApp([], ['com.tsudev.laban.pro'])).toEqual([]);
  });
});
