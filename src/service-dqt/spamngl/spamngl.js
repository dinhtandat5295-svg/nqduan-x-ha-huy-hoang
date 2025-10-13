import fs from 'fs';
import path, { dirname } from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';
import { getGlobalPrefix } from '../../service-dqt/service.js';

import {
  sendMessageStateQuote,
  sendMessageFailed
} from '../chat-zalo/chat-style/chat-style.js';

import { nameServer } from '../../database/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const des = {
  name: 'ngl',
  type: 1,
  permission: 'all',
  countdown: 5,
  active: true,
};

const getCleanNameServer = () => {
  const lines = nameServer
    .split('\n')
    .map(line => line.trim())
    .filter(line => line);

  const tagLine = lines.find(line => line.startsWith('@'));
  const boldLine = lines.find(line => /\*\*(.*?)\*\*/.test(line) || /__(.*?)__/.test(line));

  return [tagLine, boldLine].filter(Boolean).join(' ');
};

export async function handleNglCommand(api, message) {
  const senderName = message.data.dName; // Tên người gửi
  const content = message.data.content.trim();
  const currentPrefix = getGlobalPrefix();

  if (!content.startsWith(`${currentPrefix}ngl`)) return false;

  const argsRaw = content.slice(currentPrefix.length + 3).trim();
  const parts = argsRaw.split('&&').map(p => p.trim());
  if (parts.length !== 2) {
    return sendMessageStateQuote(api, message, `${getCleanNameServer()}❌ Sai cú pháp! Dùng: ${currentPrefix}ngl <username> <message> && <count>`, true, 60000, false);
  }

  const firstPart = parts[0].split(/\s+/);
  if (firstPart.length < 2) {
    return sendMessageStateQuote(api, message, `${getCleanNameServer()}❌ Sai cú pháp! Username và nội dung không được bỏ trống.`, true, 60000, false);
  }

  const username = firstPart[0];
  const msgText = firstPart.slice(1).join(' ');
  const count = parseInt(parts[1], 10);

  if (!username || !msgText) {
    return sendMessageStateQuote(api, message, `${getCleanNameServer()}❌ Username hoặc nội dung không hợp lệ.`, true, 60000, false);
  }
  if (isNaN(count) || count <= 0) {
    return sendMessageStateQuote(api, message, `${getCleanNameServer()}❌ Số lần spam phải là số nguyên dương.`, true, 60000, false);
  }
  if (count > 100) {
    return sendMessageStateQuote(api, message, `${getCleanNameServer()}❌ Số lần spam tối đa là 100.`, true, 60000, false);
  }

  // Gửi thông báo đang tiến hành spam
  await sendMessageStateQuote(api, message, `${getCleanNameServer()}🔄 Đang tiến hành spam NGL\n⏳ Vui lòng chờ...`, true, 60000, false);

  const apiUrl = `https://keyherlyswar.x10.mx/Apidocs/spamngl.php?username=${encodeURIComponent(username)}&message=${encodeURIComponent(msgText)}&count=${count}`;
  console.log('Gọi API:', apiUrl);

  try {
    const res = await fetch(apiUrl);
    const text = await res.text();

    if (!res.ok) {
      return sendMessageFailed(api, message, `${getCleanNameServer()}❌ Lỗi khi spam: ${text}`, true);
    }

    const resultMsg = 
`✅ Spam thành công
👤 Người gửi: ${senderName}
📛 Username: ${username}
💬 Nội dung: ${msgText}
🔢 Số lần: ${count}

🛠️ Create By: Nqduan X HÀ HUY HOÀNG`;

    return sendMessageStateQuote(api, message, `${getCleanNameServer()}${resultMsg}`, true, 60000, false);

  } catch (e) {
    console.error('Lỗi API NGL:', e);
    return sendMessageFailed(api, message, `${getCleanNameServer()}❌ Lỗi khi gọi API: ${e.message}`, true);
  }
}