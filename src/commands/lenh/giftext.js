import { createCanvas } from 'canvas';
import fs from 'fs';
import path from 'path';
import GIFEncoder from 'gifencoder';
import os from 'os';
import { sendMessageFactory } from '../../api-zalo/apis/sendMessage.js';
import { MessageType } from '../../api-zalo/models/Message.js';

export const des = {
  name: 'giftxt',
  type: 1,
  permission: 'all',
  countdown: 5,
  active: true,
  alias: ['giftxt'],
};

// ------------------- HIỆU ỨNG -------------------

function drawLightning(ctx, width, height) {
  ctx.strokeStyle = 'rgba(173, 216, 230, 0.9)';
  ctx.shadowColor = 'rgba(248, 246, 124, 0.8)';
  ctx.shadowBlur = 15;
  ctx.lineWidth = 2.5;

  const startX = Math.random() * width;
  let x = startX;
  let y = 0;

  for (let i = 0; i < 2; i++) {
    ctx.globalAlpha = 0.6 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);

    while (y < height) {
      x += (Math.random() - 0.5) * 50;
      y += Math.random() * 15 + 8;
      ctx.lineWidth = 2.5 - (y / height) * 1;
      ctx.lineTo(x, y);
      x = Math.max(0, Math.min(x, width));
    }

    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

function drawHeart(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0, -3, -3, -3, -3, 0);
  ctx.bezierCurveTo(-3, 3, 0, 5, 0, 7);
  ctx.bezierCurveTo(0, 5, 3, 3, 3, 0);
  ctx.bezierCurveTo(3, -3, 0, -3, 0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawRaindrop(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.bezierCurveTo(3, -2, 3, 2, 0, 5);
  ctx.bezierCurveTo(-3, 2, -3, -2, 0, -5);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// ------------------- COMMAND -------------------

export async function handleGiftext(api, message) {
  try {
    const threadId = message.threadId;
    const content = message.data.content.trim();
    const messageId = message.messageId;
    const sendMessage = sendMessageFactory(api);

    const parts = content.split(/\s+/);
    if (parts.length < 2) {
      return sendMessage({
        msg: `❌ Sai định dạng!\nDùng: /giftxt <chữ muốn tạo GIF>`,
        ttl: 60000,
        replyTo: messageId
      }, threadId, MessageType.GroupMessage);
    }

    const text = parts.slice(1).join(' ');
    const width = 400;
    const height = 100;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');

    const encoder = new GIFEncoder(width, height);
    const gifPath = path.join(os.tmpdir(), `giftext_${Date.now()}.gif`);
    const stream = fs.createWriteStream(gifPath);

    encoder.createReadStream().pipe(stream);
    encoder.start();
    encoder.setRepeat(0);
    encoder.setDelay(50);
    encoder.setQuality(10);

    const fontSize = 16;
    const columns = Math.floor(width / fontSize);
    const drops = Array(columns).fill(0);

    const hearts = Array.from({ length: 12 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 0.4 + 0.2,
      speed: Math.random() * 2 + 1,
      color: `hsl(${Math.random() * 360}, 100%, 60%)`
    }));

    const raindrops = Array.from({ length: 15 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 0.3 + 0.2,
      speed: Math.random() * 3 + 2,
      color: 'rgba(135,206,250,0.8)'
    }));

    const mainFontSize = 32;
    ctx.font = `${mainFontSize}px sans-serif`;
    const textWidth = ctx.measureText(text).width;
    const totalFrames = Math.ceil((textWidth + width) / 4);

    for (let i = 0; i < totalFrames; i++) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `${fontSize}px monospace`;
      for (let x = 0; x < drops.length; x++) {
        const char = String.fromCharCode(0x30A0 + Math.random() * 96);
        const hue = (x * 20 + drops[x] * 10 + i * 5) % 360;
        ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
        ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
        ctx.shadowBlur = 8;
        ctx.fillText(char, x * fontSize, drops[x] * fontSize);

        if (drops[x] * fontSize > height && Math.random() > 0.975) drops[x] = 0;
        drops[x]++;
      }

      if (Math.random() > 0.85) drawLightning(ctx, width, height);

      hearts.forEach(h => {
        drawHeart(ctx, h.x, h.y, h.size * 3, h.color);
        h.y += h.speed;
        if (h.y > height + 10) {
          h.y = -10;
          h.x = Math.random() * width;
          h.size = Math.random() * 0.4 + 0.2;
          h.color = `hsl(${Math.random() * 360}, 100%, 60%)`;
        }
      });

      raindrops.forEach(r => {
        drawRaindrop(ctx, r.x, r.y, r.size * 3, r.color);
        r.y += r.speed;
        if (r.y > height + 10) {
          r.y = -10;
          r.x = Math.random() * width;
          r.size = Math.random() * 0.3 + 0.2;
        }
      });

      // chữ chính Neon xanh lá sáng rực
      ctx.fillStyle = "#39ff14";
      ctx.shadowColor = "#39ff14";
      ctx.shadowBlur = 30;
      ctx.font = `bold ${mainFontSize}px sans-serif`;
      ctx.fillText(text, width - i * 4, height / 2 + mainFontSize / 3);

      // viền trắng nổi bật
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.strokeText(text, width - i * 4, height / 2 + mainFontSize / 3);

      ctx.shadowBlur = 0;

      // ✅ Thêm frame an toàn cho cả 2 phiên bản gifencoder
      try {
        encoder.addFrame(ctx);
      } catch (e) {
        const frame = ctx.getImageData(0, 0, width, height).data;
        encoder.addFrame(frame);
      }
    }

    encoder.finish();

    // dùng close thay vì finish
    stream.on('close', () => {
      sendMessage({
        msg: '',
        attachments: [gifPath],
        ttl: 6000000,
        replyTo: messageId
      }, threadId, MessageType.GroupMessage)
        .then(() => {
          fs.unlink(gifPath, (err) => {
            if (err) {
              console.error('Lỗi khi xóa file GIF:', err);
            }
          });
        })
        .catch((err) => {
          console.error('Lỗi gửi GIF:', err);
          sendMessage({
            msg: `❌ Lỗi khi gửi ảnh GIF!`,
            ttl: 60000,
            replyTo: messageId,
          }, threadId, MessageType.GroupMessage);
        });
    });

    stream.on('error', (err) => {
      console.error('Lỗi tạo GIF:', err);
      sendMessage({
        msg: `❌ Lỗi khi tạo ảnh GIF!`,
        ttl: 60000,
        replyTo: messageId,
      }, threadId, MessageType.GroupMessage);
    });
  } catch (err) {
    console.error("Giftxt error:", err);
    const sendMessage = sendMessageFactory(api);
    sendMessage({
      msg: `❌ Có lỗi khi xử lý GIF: ${err.message}`,
      ttl: 60000,
      replyTo: message.messageId,
    }, message.threadId, MessageType.GroupMessage);
  }
}
