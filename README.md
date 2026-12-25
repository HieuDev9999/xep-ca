# Xếp Ca

Công cụ xếp lịch làm hằng tuần cho quán cà phê, cửa hàng nhỏ có từ 3 đến 30 người làm theo ca.

Dán lịch rảnh từ nhóm chat, bấm một nút là có lịch cả tuần. Chỗ nào không xếp được người, công cụ nói rõ vì sao.

![Lịch tuần mẫu của một quán](docs/man-hinh.jpg)

Trên điện thoại:

<img src="docs/dien-thoai.jpg" width="300" alt="Trên điện thoại">

## Làm được gì

- **Đọc tin nhắn trong nhóm.** Hiểu "T2 sáng", "bận thứ 3", "rảnh t2-t6 chiều", "off cuối tuần", "từ 17h", viết tắt, không dấu, có kèm giờ gửi. Từng dòng hiện ra đã được hiểu thế nào. Dòng chưa rõ bị đánh dấu để bạn xem lại.
- **Xếp cả tuần bằng một nút.** Tôn trọng lịch rảnh, việc biết làm, số giờ tối đa mỗi tuần, giờ nghỉ giữa hai ca, số ngày làm liền, ngày nghỉ cố định, người dưới 18 tuổi không vào ca đêm (22 giờ đến 6 giờ). Trong khuôn khổ đó thì chia đều giờ, đều ca tối và cuối tuần.
- **Giải thích chỗ trống.** Nêu tên từng người và lý do, kèm một cách gỡ nếu có.
- **Sửa tay thoải mái.** Kéo thả trên máy tính, bấm để chọn trên điện thoại. Đặt sai luật thì được nhắc, không bị chặn. Ô đặt tay được ghim, lần xếp sau giữ nguyên.
- **Ai thay được?** Có người xin nghỉ, bấm vào ca đó để xem ai nhận được, ai đang vướng gì, hoặc đổi vòng qua người thứ hai.
- **Gửi đi.** Ảnh PNG cho nhóm chat, tin nhắn riêng từng người, file lịch .ics, file Excel, giờ làm và tiền công ước tính, chép sang tuần sau.

## Dùng ngay

1. Tải file [`dist/xep-ca.html`](dist/xep-ca.html) về máy.
2. Mở bằng trình duyệt (Chrome, Safari, Edge, Firefox bản mới). Không cần cài, không cần tài khoản, không cần mạng.
3. Bấm thử với dữ liệu mẫu. Khi muốn làm thật, bấm **Xóa mẫu, làm lịch thật**.

Trình tự cho quán mới: thêm tên ở **Nhân viên**, đặt giờ và số người ở **Ca làm**, dán tin nhắn ở **Lịch rảnh**, rồi bấm **Xếp ca** ở **Lịch tuần**.

## Ví dụ thật

Dán vào:

```
Lan: T2 sáng, T4 tối, CN cả ngày
Minh bận thứ 3
Hà rảnh t2-t6 chiều
Tú off cuối tuần
Hà: chắc CN em nghỉ được không chị?
Quỳnh bận thứ 3
```

Công cụ đọc ra (chép nguyên từ kết quả chạy với dữ liệu mẫu):

| Dòng | Kết quả | Hiểu là |
| --- | --- | --- |
| Lan: T2 sáng, T4 tối, CN cả ngày | Hiểu rõ | Lan: Chỉ rảnh T2 sáng; T4 tối; CN cả ngày |
| Minh bận thứ 3 | Hiểu rõ | Minh: Rảnh cả tuần, trừ T3 cả ngày |
| Hà rảnh t2-t6 chiều | Hiểu rõ | Hà: Chỉ rảnh T2 đến T6 chiều |
| Tú off cuối tuần | Hiểu rõ | Tú: Rảnh cả tuần, trừ T7, CN cả ngày |
| Hà: chắc CN em nghỉ được không chị? | Chưa dùng được | Hà: Rảnh cả tuần, trừ CN cả ngày (người gửi có vẻ chưa chắc hoặc muốn đổi; đây là câu hỏi nên chưa dùng) |
| Quỳnh bận thứ 3 | Chưa dùng được | Quỳnh: Rảnh cả tuần, trừ T3 cả ngày (không có ai tên "Quỳnh" trong danh sách nhân viên) |

Với dữ liệu mẫu, 58 trên 59 chỗ có người. Chỗ còn lại được giải thích:

> Tối T7 thiếu 1 pha chế: Lan và Tú xin nghỉ T7, Minh và Phúc đã có ca khác hôm đó, còn lại không biết pha chế. Cho làm 2 ca một ngày thì Minh nhận được.

## Giới hạn

- Xếp theo từng tuần, từ thứ hai đến chủ nhật. Có tính ca cuối tuần trước khi xét giờ nghỉ và số ngày làm liền, chưa tính tuần sau.
- Tiền công chỉ là số giờ nhân lương giờ. Đây là ước tính, không phải bảng lương. Chưa có phụ cấp đêm, lễ, tăng ca, giờ nghỉ giữa ca, bảo hiểm hay thuế.
- Mục "dưới 18 tuổi" chỉ chặn ca chạm khoảng 22 giờ đến 6 giờ. Luật lao động còn nhiều quy định khác về người chưa thành niên, bạn cần tự kiểm tra.
- Bộ đọc tin nhắn đi theo quy tắc, không phải trí tuệ nhân tạo. Câu lạ sẽ bị đánh dấu hoặc bỏ qua, nhưng vẫn có thể có câu hiểu sai. Hãy liếc qua phần xem trước.
- Người chưa gửi lịch được coi là rảnh cả tuần. Có thể đổi thành "Chưa xếp ca nào" trong mục Ca làm.
- Với bài nhỏ, kết quả lấp chỗ đã được so với cách duyệt hết mọi khả năng. Với bài lớn và nhiều chỗ thiếu, công cụ tìm rất kỹ trong thời gian ngắn nhưng không cam đoan là tốt nhất tuyệt đối. Khi đã duyệt hết, nó mới nói "không thể kín hơn".
- Mỗi trình duyệt giữ dữ liệu riêng. Nhiều người không sửa chung một lịch được.
- Tối đa 60 người, 8 ca, 8 loại việc, 9 người cho một việc trong một ca.

## Dữ liệu và riêng tư

Mọi thứ nằm trong trình duyệt của bạn. Trang không gửi gì ra ngoài, không đếm lượt xem, không có tài khoản. Xóa dữ liệu trình duyệt là mất lịch, nên hãy dùng **Dữ liệu > Sao lưu ra file**. Ảnh và tin gửi nhóm không có tiền công. File Excel và file sao lưu thì có, đừng gửi nhầm vào nhóm.

## Cho người viết code

```
index.html, style.css    khung trang và giao diện
core.js                  đọc tin nhắn, xếp lịch, giải thích, xuất dữ liệu (không đụng tới giao diện)
poster.js                dấu hình của từng người và bản vẽ ảnh PNG
app.js                   giao diện
lib/                     motion.js (chuyển động), xlsx-lite.js (Excel)
test/                    kiểm thử bằng node:test và jsdom
dist/xep-ca.html         bản một file để dùng ngay
```

```
npm install
npm test
npm run build
```

Kiểm thử cần Node 22.22 trở lên (yêu cầu của jsdom). Trang không có thư viện ngoài khi chạy, jsdom chỉ dùng để kiểm thử.

Cách xếp: chỗ nào ít người nhận được nhất thì xếp trước, sau đó thử các chuỗi đổi chỗ để lấp chỗ trống, rồi đổi qua lại cho đều giờ. Còn trống thì duyệt hết khả năng trong một giới hạn số bước. Không dùng số ngẫu nhiên nên cùng dữ liệu luôn ra cùng lịch. Bộ kiểm thử chấm 600 bài ngẫu nhiên bằng một bộ kiểm viết riêng, và so 60 bài nhỏ với cách duyệt hết.

## Cách dự án này có thể kiếm tiền

Không có gì bảo đảm sẽ có thu nhập. Giấy phép MIT cũng cho phép người khác chép và bán lại. Vài hướng thực tế:

- **Cài đặt và nhập liệu giúp quán.** Nhập nhân viên, đặt ca, chỉnh luật theo quán, chỉ cách dùng cho quản lý.
- **Làm theo yêu cầu.** Chuỗi vài quán thường cần mẫu Excel riêng, luật riêng, ảnh có logo.
- **Phần mở rộng trả phí, tách khỏi bản này.** Ví dụ nhiều người cùng sửa, nhân viên tự điền lịch rảnh qua đường dẫn, chấm công. Phần này cần máy chủ nên có chi phí và trách nhiệm giữ dữ liệu.
- **Bán kèm.** Người đang làm dịch vụ cho quán (máy tính tiền, thiết kế, kế toán) có thể dùng nó để mở đầu câu chuyện.

## Giấy phép

Mã nguồn theo giấy phép MIT, xem [LICENSE](LICENSE). Phông chữ Bricolage Grotesque theo giấy phép SIL Open Font License, xem [fonts/LICENSE-bricolage-grotesque.txt](fonts/LICENSE-bricolage-grotesque.txt).

---

## English

Xếp Ca ("arrange shifts") builds a weekly shift roster for small Vietnamese cafés and shops. Paste availability messages straight from a group chat, check how each line was understood, press one button, and get a week that respects availability, skills, weekly hours, rest time and consecutive days. Every slot it cannot fill comes with a reason in plain words.

It is a single offline HTML file: open `dist/xep-ca.html`. No accounts, no network requests, data stays in your browser. Pay totals are estimates, not payroll. The interface is Vietnamese only.

Development: `npm install`, `npm test`, `npm run build` (Node 22.22+ for the tests). MIT licensed; the font is under the SIL OFL.
