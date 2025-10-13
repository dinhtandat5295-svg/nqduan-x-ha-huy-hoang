import { sendMessageFactory } from '../../src/api-zalo/apis/sendMessage.js';
import fetch from 'node-fetch';
import { getGlobalPrefix } from '../service-dqt/service.js';
import { sendMessageStateQuote, sendMessageFailed } from '../service-dqt/chat-zalo/chat-style/chat-style.js';
import { nameServer } from '../database/index.js';

// Đối tượng mô tả lệnh spamff
export const des = {
  name: 'spamff',
  version: '1.2.0',
  credits: 'HA HUY HOANG',
  description: 'Spam kết bạn FF bằng API LK-TEAM, gửi 10 lần',
  power: '✅ Ai cũng dùng được',
  countdown: 60,
  active: true,
};

// Gộp tag và chữ đỏ vào 1 dòng duy nhất
const getCleanNameServer = () => {
  const lines = nameServer
    .split('\n')
    .map(line => line.trim())
    .filter(line => line);

  const tagLine = lines.find(line => line.startsWith('@'));
  const boldLine = lines.find(line => /\*\*(.*?)\*\*/.test(line) || /__(.*?)__/.test(line));

  return [tagLine, boldLine].filter(Boolean).join(' ');
};

// Hàm xử lý lệnh spamff
export async function handleSpamffCommand(api, message) {
  const threadId = message.threadId;
  const uid = message.data.uidFrom;
  const content = message.data.content.trim();
  const currentPrefix = await getGlobalPrefix();
  const serverName = getCleanNameServer();

  // Xác định xem threadId là nhóm hay cá nhân
  let isGroup = threadId !== uid; // Logic mặc định: threadId khác uid thì là nhóm
  if (typeof message.isGroup !== 'undefined') {
    isGroup = message.isGroup; // Ưu tiên message.isGroup nếu có
    console.warn('Using message.isGroup:', message.isGroup, 'threadId !== uid:', threadId !== uid);
  }

  // Kiểm tra lệnh hợp lệ
  if (!content.startsWith(`${currentPrefix}spamff`)) {
    console.log('Command does not match prefix:', content);
    return sendMessageStateQuote(api, message, `${serverName}❌ Lệnh không hợp lệ! Dùng: ${currentPrefix}spamff <uid> 🚨`, true, 60000, isGroup);
  }

  const args = content.slice(currentPrefix.length + 6).trim();
  const parts = args.split(/\s+/);
  console.log('Command parts:', parts);

  if (parts.length < 1) {
    console.log('No UID provided');
    const info = await api.getUserInfo(uid).catch(() => null);
    const name = info?.zaloName || `UID: ${uid}`;
    return sendMessageStateQuote(
      api,
      message,
      `${serverName}❌ Thiếu UID!\n\n📌 **Cách dùng:**\n${currentPrefix}spamff <uid>\nVí dụ: ${currentPrefix}spamff 12345678\n\n[Ask by: ${name}]`,
      true,
      60000,
      isGroup
    );
  }

  const targetUid = parts[0].trim();
  console.log('Target UID:', targetUid);

  // Lấy thông tin người dùng
  const info = await api.getUserInfo(uid).catch(() => null);
  const name = info?.zaloName || `UID: ${uid}`;
  console.log('User info:', { name, uid });

  // Gửi thông báo trước khi spam
  await sendMessageStateQuote(
    api,
    message,
    `${serverName}⏳ Đang gửi 10 lần spam đến UID \`${targetUid}\`...\n[Ask by: HÀ HUY HOÀNG]`,
    true,
    60000,
    isGroup
  );

  // Gọi API 10 lần
  const apiUrl = `https://spam-fr-lk-team.vercel.app/send_requests?uid=${encodeURIComponent(targetUid)}`;
  console.log('Calling API with URL:', apiUrl);

  let totalSuccess = 0;
  let totalFailed = 0;
  let totalTokens = 0;
  let lastMessage = '';
  const statusCodes = [];

  for (let i = 0; i < 10; i++) {
    try {
      const response = await fetch(apiUrl, { timeout: 10000 });
      const data = await response.json();
      console.log(`API Response [Attempt ${i + 1}]:`, JSON.stringify(data, null, 2));

      totalSuccess += data.success_count || 0;
      totalFailed += data.failed_count || 0;
      totalTokens += data.tokens_attempted_with_regions || 0;
      lastMessage = data.message || 'Không có';
      statusCodes.push(data.status_code ? String(data.status_code) : 'N/A');
    } catch (error) {
      console.error(`Error in attempt ${i + 1}:`, error.message);
      totalFailed += 1;
      statusCodes.push('N/A');
    }
    await new Promise(resolve => setTimeout(resolve, 500)); // Delay 0.5s để tránh rate-limit
  }

  // Tạo phản hồi
  const responseMessage = `📤 **SPAM UID \`${targetUid}\` HOÀN TẤT (10 lần)**\n` +
                         `━━━━━━━━━━━━━━━━━━━━━━━\n` +
                         `✅ Tổng thành công: \`${totalSuccess}\`\n` +
                         `❌ Tổng thất bại: \`${totalFailed}\`\n` +
                         `🌍 Tổng vùng thử: \`${totalTokens}\`\n` +
                         `📝 Phản hồi cuối: ${lastMessage}\n` +
                         `📦 Mã phản hồi: \`${statusCodes.join(', ')}\`\n` +
                         `━━━━━━━━━━━━━━━━━━━━━━━\n` +
                         `[Ask by: HÀ HUY HOÀNG]`;

  console.log('Sending message:', responseMessage);
  await sendMessageStateQuote(api, message, `${serverName}${responseMessage}`, true, 180000, isGroup);
  console.log('Message sent successfully');
}