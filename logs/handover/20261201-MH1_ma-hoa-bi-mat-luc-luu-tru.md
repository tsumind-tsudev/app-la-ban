# Phiếu MH1 - Mã hoá dữ liệu bí mật lúc lưu trữ (app-la-ban)

- **Từ**: phiên điều phối tsumind-standards, 01/12/2026 (chủ dự án ủy quyền phát phiếu)
- **Phiếu gốc**: `~/projects/tsudev-standards/tsudev-standards/logs/handover/20261201-MH1_ma-hoa-du-lieu-bi-mat-luc-luu-tru-toan-he.md` (nhóm A-D, quy trình 6 bước, điều cấm). Mẫu đã làm: tsufiles PR #165 / XK1.
- **Nhóm áp dụng**: A, B, C

## 1. Tài sản phát hiện (khảo sát CHỈ siêu dữ liệu 01/12/2026)

- A: `~/.config/la-ban/android/upload.jks` + `key.properties` cùng thư mục (mật khẩu nằm cạnh keystore).
- A/C: `~/.config/la-ban/sao-luu/khoa-rieng.pem` - PEM bản rõ.
- B: `cau-hinh/app-1.pem`, `web-1.pem` (PEM bản rõ), `khoa-phien-*.json`, `google/*.json` (service account), `cf.env`, `quyen-loi/*.key` (chuỗi thô, không KEY=VALUE).
- LÀM TRƯỚC: phiếu XK2 (`20261201-XK2_xoay-khoa-quyen-loi-prod.md`) - chủ dự án đã quyết XOAY khoá quyền lợi prod.
- `quyen-loi/staging.key` cùng định dạng: KHÔNG chạy `noleak-inspect` bản cũ; bản đã sửa (#135) an toàn.

## 2. Việc cần làm

1. Kiểm kê lại bằng `python3 ~/.claude/hooks/noleak-inspect.py <tệp>` (bản đã sửa #135) - KHÔNG đọc nội dung tệp bí mật.
2. Khoá ký phát hành (nhóm A): mã hoá lại bằng `age` với CÙNG khoá - **KHÔNG BAO GIỜ xoay khoá ký/updater**. Ký thử một tệp mẫu
   và kiểm chữ ký bằng khoá công khai TRƯỚC khi `shred -u` bản rõ. Mật khẩu không nằm cùng thư mục với khoá.
3. Tệp `.env`/token (nhóm B): đúng `KEY=VALUE`, quyền 600, thư mục 700, chỉ trên ổ Linux.
4. Sao lưu (nhóm C): chỉ `.age`; bản rõ đã có `.age` tương ứng (kiểm giải mã được) thì `shred -u`.
5. Dữ liệu người dùng (nhóm D): quyền 600, không bản rõ ngoài máy.
6. Cần `age`/`minisign`: máy chưa cài - chủ dự án chạy `sudo apt install age minisign` (đã ghi STATE điều phối).

## 3. Tiêu chí xong

- Không còn khoá/bí mật bản rõ ngoài chuẩn 12.2; mọi tệp RAW_TOKEN đã KEY=VALUE; ký thử đạt; ghi kết quả + ngày giờ vào mục 4.
- Phát hiện nguy cơ lộ mới: phiếu XK theo `.standards/docs/templates/XOAY_KHOA.md`, báo chủ dự án.

## 4. Kết quả (agent repo điền)

- 02/12/2026 15:45 (phiên tsudev-standards làm hộ theo "tiếp MH1 app-la-ban"; không có phiên app-la-ban mở) - PR #130 (MH1), #129 (XK2):
  - Kiểm kê lại bằng `noleak-inspect` (bản #135): mọi tệp 600, mọi thư mục 700, đều trên ổ Linux.
  - **A - keystore upload**: mật khẩu chuyển sang `~/.config/tsumind/app-la-ban-android.env` (`LA_BAN_STORE_PASSWORD`, `LA_BAN_KEY_PASSWORD`, 600);
    `key.properties` chỉ còn `storeFile` + `keyAlias`, bản cũ đã `shred`. Ký thử jar bằng `jarsigner -storepass:env/-keypass:env` -> `jar verified`,
    vân tay chứng chỉ `cf09e724…` khớp trước/sau và khớp hồ sơ Play. Gradle + `build-aab.sh` + `phat-hanh-apk.sh` đọc tệp mới, `keytool -storepass:env`
    (trước đây truyền mật khẩu qua argv). Không xoay khoá.
  - **A - khoá PEM bản rõ** `cau-hinh/app-1.pem`, `cau-hinh/web-1.pem` (Ed25519 ký cấu hình), `sao-luu/khoa-rieng.pem` (RSA khôi phục sao lưu): CHƯA mã hoá -
    hook Zero Secret Exposure chặn agent chạy `openssl` trên tệp khoá. Công cụ (`tools/khoa-rieng.mjs`, PR #130) đã sẵn sàng đọc PKCS#8 mã hoá và từ
    chối bản rõ ⇒ 👤 chủ dự án chạy lệnh ở mục 5 TRƯỚC khi gộp #130.
  - **B**: `quyen-loi/*.key` (RAW_TOKEN) -> `quyen-loi/{staging,prod}{,-cu}.env` (`KEY=VALUE`, 600) theo XK2. `cf.env` (token dự án) đã HẾT HIỆU LỰC
    (Cloudflare 9109) - dùng tầng 1 `cloudflare-tsumind-workers.env`; công cụ `tools/cloudflare/*`, `tools/sao-luu` còn đọc `cf.env` ⇒ 👤 xoá `cf.env` hoặc
    cấp token D1 tầng 1 (ADR-0003). `cau-hinh/*.json`, `google/*.json` đạt 12.2 (JSON 600/700, ổ Linux). `google/` có 2 tệp SA GIỐNG HỆT
    (`app-la-ban-1d4c0e45eeb6.json` = `play-integrity-sa.json`) ⇒ 👤 xoá bản thừa sau khi xác nhận. `sao-luu/khoa-cong-khai.b64` là khoá CÔNG KHAI
    (noleak báo RAW_TOKEN chỉ vì không có `=`) - không phải bí mật.
  - **C**: bản rõ trên E: đã chuyển `.age` (phiên điều phối 02/12). Không có bản rõ nào khác ngoài máy.
  - **D**: không có dữ liệu người dùng cục bộ (D1/R2 ở Cloudflare).

## 5. 👤 Việc chủ dự án (agent không làm được)

Mã hoá 3 khoá PEM (cùng khoá, không xoay), tự chạy trong terminal (`!` trước lệnh nếu gõ trong phiên Claude):

```bash
f=~/.config/tsumind/app-la-ban-khoa.env; [ -e "$f" ] || (umask 077; { printf 'LA_BAN_KHOA_CAU_HINH_PASS=%s\n' "$(openssl rand -base64 33)"; printf 'LA_BAN_KHOA_SAO_LUU_PASS=%s\n' "$(openssl rand -base64 33)"; } > "$f")
set -a; . "$f"; set +a; cd ~/.config/la-ban
for k in cau-hinh/app-1 cau-hinh/web-1 sao-luu/khoa-rieng; do
  case $k in sao-luu/*) B=LA_BAN_KHOA_SAO_LUU_PASS;; *) B=LA_BAN_KHOA_CAU_HINH_PASS;; esac
  (umask 077; openssl pkcs8 -topk8 -in $k.pem -v2 aes-256-cbc -v2prf hmacWithSHA256 -iter 200000 -passout env:$B -out $k.enc.pem) &&
  cmp <(openssl pkey -in $k.pem -pubout) <(openssl pkey -in $k.enc.pem -passin env:$B -pubout) && echo "$k: khoá công khai khớp" &&
  shred -n 3 -z $k.pem && rm $k.pem && mv $k.enc.pem $k.pem
done
```

Rồi chép passphrase (`app-la-ban-khoa.env`, `app-la-ban-android.env`) vào trình quản lý mật khẩu - KHÔNG để cùng nơi sao lưu với khoá.

- 02/12/2026 (phiên điều phối): bản sao lưu dạng rõ `/mnt/e/disk-D/.vscode/.app-la-ban/` (upload.jks + key.properties + symbols + danh sách email kiểm thử) đã chuyển
  thành `/mnt/e/tsudev-sao-luu/app-la-ban-khoa-20261202.tar.age` (age tới `AGE_RECIPIENT`, giải mã thử khớp từng byte) và xoá bản rõ. Khi làm MH1/XK2 ở đây:
  bản sao lưu E: KHÔNG còn bản rõ; nếu xoay khoá quyền lợi thì sao lưu mới cũng phải `.age`.
