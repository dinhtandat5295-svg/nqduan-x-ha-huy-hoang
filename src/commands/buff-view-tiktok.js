import axios from 'axios';
import { getGlobalPrefix } from "../service-dqt/service.js";
import { MessageType } from "../api-zalo/index.js";

export async function handleBuffViewTikTokCommand(api, message, groupSettings, aliasCommand) {
  const threadId = message.threadId || message.data?.idTo;
  const senderId = message.data?.uidFrom;
  const content = message.data.content.trim();
  const commandParts = content.split(/\s+/);
  const prefix = getGlobalPrefix();

  const isGroupMessage = threadId !== senderId;
  console.log(`Processing buffview command: content=${content}, threadId=${threadId}, isGroup=${isGroupMessage}`);

  if (!isGroupMessage) {
    await sendMessage(api, message, '⛔ Lệnh này chỉ hoạt động trong nhóm.');
    console.log(`Error: Attempted to process group command in private chat, threadId=${threadId}`);
    return;
  }

  const isValidTikTokUrl = (url) => /^https:\/\/www\.tiktok\.com\/@[\w\.\-]+\/video\/\d+/.test(url);

  async function getCurrentViews(url) {
    try {
      const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
      const response = await axios.get(url, { headers, timeout: 10000 });
      const match = response.data.match(/"playCount":(\d+)/);
      return match ? parseInt(match[1]) : null;
    } catch (error) {
      console.error(`Lỗi lấy số view: ${error.message}`);
      return null;
    }
  }

  async function buffView(apiUrl, url, seconds) {
    const params = { url, time: seconds };
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    try {
      const res = await axios.get(apiUrl, { params, headers, timeout: 15000 });
      if (!res.data) {
        console.error(`API error: No data returned from ${apiUrl}`);
        return { success: false, message: '⚠️ API buff view không hoạt động. Vui lòng thử lại sau.' };
      }
      if (res.status === 402) {
        console.error(`API error: Payment required (status 402)`);
        return { success: false, message: '⚠️ Lỗi API: Yêu cầu thanh toán (402). Vui lòng kiểm tra tài khoản API hoặc liên hệ admin.' };
      }
      if (res.headers['content-type']?.startsWith('application/json')) {
        return res.status === 200 ? { success: true, message: res.data.message || 'Đã gửi yêu cầu.' } : { success: false, message: res.data.message || 'Thất bại.' };
      } else {
        console.error(`API error: Non-JSON response (status ${res.status})`);
        return { success: false, message: `Server không trả JSON (status ${res.status}): ${res.data.slice(0, 200)}` };
      }
    } catch (error) {
      console.error(`API request failed: ${error.message}`);
      return { success: false, message: `Lỗi gửi yêu cầu: ${error.message}` };
    }
  }

  async function sendMessage(api, message, text, timeout = 30000) {
    const threadId = message?.threadId || message?.data?.idTo;
    if (!threadId) {
      console.error(`Error: No threadId provided for message: ${text}`);
      return;
    }
    try {
      console.log(`Attempting to send message to thread ${threadId}: ${text}`);
      const isGroupMessage = threadId !== message?.data?.uidFrom;
      await api.sendMessage(
        { msg: text, ttl: timeout },
        threadId,
        isGroupMessage ? MessageType.GroupMessage : MessageType.DirectMessage
      );
      console.log(`Message sent successfully to thread ${threadId}`);
    } catch (error) {
      console.error(`Error sending message to thread ${threadId}: ${error.message}`);
    }
  }

  let url, seconds, apiChoice = '1';
  if (commandParts.length < 3) {
    await sendMessage(
      api,
      message,
      `Vui lòng nhập lệnh đúng định dạng: ${prefix}buffview <url> <giây> [api]\nVí dụ: ${prefix}buffview https://www.tiktok.com/@user/video/123 300\nAPI: 1 (thường), 2 (1000 luồng, mặc định 1)`
    );
    return;
  }

  if (isValidTikTokUrl(commandParts[1])) {
    url = commandParts[1];
    seconds = parseInt(commandParts[2]);
    if (commandParts[3]) apiChoice = commandParts[3];
  } else if (isValidTikTokUrl(commandParts[2])) {
    url = commandParts[2];
    seconds = parseInt(commandParts[1]);
    if (commandParts[3]) apiChoice = commandParts[3];
  } else {
    await sendMessage(
      api,
      message,
      `URL không hợp lệ hoặc định dạng sai. Vui lòng dùng: ${prefix}buffview <url> <giây> [api]`
    );
    return;
  }

  if (isNaN(seconds) || seconds <= 0 || seconds > 400) {
    await sendMessage(api, message, 'Thời gian không hợp lệ. Nhập số từ 1 đến 400.');
    return;
  }

  if (apiChoice !== '1' && apiChoice !== '2') {
    await sendMessage(api, message, 'API không hợp lệ. Chọn 1 (thường) hoặc 2 (1000 luồng).');
    return;
  }

  const apiUrl = apiChoice === '2' ? 'https://american-epson-e-commands.trycloudflare.com/buffviewtik' : 'https://threat-soup-expect-villas.trycloudflare.com/buffviewtik';

  console.log(`BuffView command: url=${url}, seconds=${seconds}, apiChoice=${apiChoice}`);

  const viewsBefore = await getCurrentViews(url);
  await sendMessage(
    api,
    message,
    viewsBefore !== null ? `👁️ Số view hiện tại: ${viewsBefore.toLocaleString()} lượt` : '⚠️ Không lấy được số view hiện tại.'
  );

  const result = await buffView(apiUrl, url, seconds);
  await sendMessage(api, message, result.message);
  if (!result.success) return;

  await sendMessage(api, message, '⌛ Đang đợi hoàn thành...');

  for (let i = 0; i <= seconds; i += Math.ceil(seconds / 10)) {
    await new Promise(resolve => setTimeout(resolve, (seconds / 10) * 1000));
    const progress = Math.round((i / seconds) * 100);
    await sendMessage(api, message, `⏳ Tiến trình: ${progress}%`);
  }

  const viewsAfter = await getCurrentViews(url);
  if (viewsAfter !== null) {
    await sendMessage(api, message, `📈 Số view sau khi buff: ${viewsAfter.toLocaleString()} lượt`);
    if (viewsBefore !== null) {
      const added = viewsAfter - viewsBefore;
      await sendMessage(api, message, `➕ Tăng thêm: ${added.toLocaleString()} lượt xem 🎉`);
    }
  } else {
    await sendMessage(api, message, '⚠️ Không kiểm tra được số view sau khi buff.');
  }

  await sendMessage(api, message, '✅ Hoàn tất!');
}