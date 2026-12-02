# PHIẾU XOAY KHOÁ - khoá `quyen-loi/prod.key` (production)

> Mẫu theo `SECURITY_BASELINE.md` mục 12.3. **KHÔNG ghi giá trị bí mật, kể cả một phần, vào phiếu này.**

- **Mã phiếu**: 20261201-XK2
- **Trạng thái**: MỞ - staging đã xoay 02/12, prod chờ gộp PR #129
- **Người phát hiện**: phiên agent điều phối `tsumind-standards` (khảo sát MH1) - **Thời điểm**: 01/12/2026
- **Mức độ**: Cao

## 1. Bí mật

| Tên biến / loại | Dịch vụ + phạm vi quyền | Nơi lưu hiện tại | Nơi đang dùng (phải cập nhật khi xoay) |
| --- | --- | --- | --- |
| Khoá quyền lợi production (tệp 45 byte, một dòng base64, không có tên biến) | Worker `la-ban` production - phần quyền lợi/mua (`workers/api/src/thuan/quyen-loi*.ts`); phiên repo xác định đúng biến secret Worker | `~/.config/la-ban/quyen-loi/prod.key` (600, ổ Linux) | Secret Worker prod + mọi nơi đọc tệp này |

`staging.key` cùng thư mục KHÔNG bị chạm tới.

## 2. Lộ ở đâu, khi nào

- Lịch sử phiên agent điều phối (01/12/2026, khảo sát MH1): `python3 ~/.claude/hooks/noleak-inspect.py` chạy trên tệp này.
  Tệp không theo `KEY=VALUE`; dòng base64 kết thúc bằng `=` nên công cụ hiểu nhầm cả dòng là TÊN khoá và in nguyên văn
  (lỗi của `noleak-inspect.py`). Giá trị nằm trong output công cụ của phiên đó (bản ghi phiên cục bộ + API mô hình).
  Không có trong git, log repo hay tệp công khai.

## 3. Việc của chủ dự án

- [ ] Quyết định xoay (đề xuất: xoay - khoá production, không phải khoá ký phát hành)
- [ ] Tạo khoá mới vào tệp `KEY=VALUE` (vd. `LA_BAN_QUYEN_LOI_KEY=...`), 600 - đồng thời sửa định dạng tệp (hiện là chuỗi thô, 12.1 điểm 4a)
- [ ] Cập nhật secret Worker prod qua stdin, deploy, kiểm chứng luồng quyền lợi/mua; xử lý dữ liệu gắn với khoá cũ theo thiết kế repo
- [ ] Ghi ngày xoay vào mục 4, đổi Trạng thái -> ĐÓNG

## 4. Kết quả

- 02/12/2026 15:30 - PR #129: Worker hỗ trợ hai khoá song song (`KHOA_QUYEN_LOI` + `KHOA_QUYEN_LOI_CU`), bản mã `v2.<kid>.…`, cron hằng ngày
  `quyen-loi-ma-hoa-lai` mã hoá lại dòng cũ (log `conLai`, `khongGiaiMa`). 329/329 test Worker đạt.
- **Staging ĐÃ XOAY** 02/12/2026 15:33: deploy `55f5d3b` từ nhánh; `KHOA_QUYEN_LOI_CU` = khoá cũ, `KHOA_QUYEN_LOI` = khoá mới (`wrangler secret bulk <tệp .env>`,
  giá trị không qua stdout/argv); `/v1/health` 200. Tệp: `~/.config/la-ban/quyen-loi/staging.env`, `staging-cu.env` (600).
- **Prod CHƯA XOAY**: khoá mới đã sinh sẵn `~/.config/la-ban/quyen-loi/prod.env`, khoá cũ đổi dạng `prod-cu.env` (`KHOA_QUYEN_LOI_CU=...`, 600).
  Chờ gộp #129 (check "Quy ước tsudev" đỏ từ trước trên `main` - workflow tải `tsudev-org/tsudev-standards`, org đã đổi tên - nên không đủ điều kiện
  duyệt tự động ADR-0005).

### Bước còn lại (sau khi gộp #129)

1. `cd workers/api && set -a; . ~/.config/tsumind/cloudflare-tsumind-workers.env; set +a && npm run deploy` (prod); `/v1/health` 200, đúng build.
2. `npx wrangler secret bulk ~/.config/la-ban/quyen-loi/prod-cu.env` RỒI `npx wrangler secret bulk ~/.config/la-ban/quyen-loi/prod.env` (đúng thứ tự).
3. Sau lượt cron hằng ngày: log Worker `quyen-loi-ma-hoa-lai` có `conLai: 0` (prod + staging) ⇒ `npx wrangler secret delete KHOA_QUYEN_LOI_CU [--env staging]`,
   `shred -n 3 -z` + `rm` các tệp `*-cu.env`, đóng phiếu. `khongGiaiMa > 0` ⇒ xem tay, không xoá dòng.

## Quyết định (phiên điều phối, theo ủy quyền chủ dự án 01/12/2026)

- **XOAY** khoá quyền lợi production (`~/.config/la-ban/quyen-loi/prod.key`): giá trị đã lộ toàn bộ trong output một phiên agent.
- Xoay KHÔNG gián đoạn: thêm khoá mới song song (kid/phiên bản khoá), Worker chấp nhận cả cũ + mới trong thời gian chuyển, phát hành
  bằng khoá mới, rồi gỡ khoá cũ khỏi Worker secret khi không còn token/hợp đồng nào cần. Nạp secret qua stdin (`wrangler secret put`).
- Tệp mới `KEY=VALUE`, 600 (đổi nơi đọc trước). Làm tương tự `staging.key` (cùng định dạng thô) - xoay staging tuỳ agent đánh giá (chưa lộ).
- Xong: điền kết quả + ngày giờ, đóng phiếu; hook ngừng nhắc.
