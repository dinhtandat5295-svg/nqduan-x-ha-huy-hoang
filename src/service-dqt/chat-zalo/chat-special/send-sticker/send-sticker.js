import axios from "axios";
import fs from "fs";
import path from "path";
import { getGlobalPrefix } from "../../../service.js";
import { checkExstentionFileRemote, deleteFile, downloadFileFake, execAsync } from "../../../../utils/util.js";
import { MessageMention, MessageType } from "../../../../api-zalo/index.js";
import { tempDir } from "../../../../utils/io-json.js";
import { removeMention } from "../../../../utils/format-util.js";
import { getVideoMetadata } from "../../../../api-zalo/utils.js";
import { isAdmin } from "../../../../index.js";
import { convertToWebp } from "./create-webp.js";
import { removeBackground } from "../../../utilities/remove-background.js";
import { appContext } from "../../../../api-zalo/context.js";
import { sendMessageComplete, sendMessageProcessingRequest, sendMessageWarning, sendMessageFailed } from "../../chat-style/chat-style.js";
/**
 * Kiểm tra URL có phải là media hợp lệ Không
 */
async function isValidMediaUrl(url) {
  try {
    const ext = await checkExstentionFileRemote(url);
    if (!ext) {
      return {
        isValid: false,
        isVideo: false,
      };
    }
    if (ext === "mp4" || ext === "mov" || ext === "webm") {
      return {
        isValid: true,
        isVideo: true,
      };
    } else if (ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "gif" || ext === "webp" || ext === "jxl"){
      return {
        isValid: true,
        isVideo: false,
      };
    } else {
      return {
        isValid: false,
        isVideo: false,
      };
    }
  } catch (error) {
    console.error("Lỗi khi kiểm tra URL:", error);
    return {
      isValid: false,
      isVideo: false,
    };
  }
}

/**
 * Xử lý tạo và gửi sticker từ URL hoặc local path
 */
async function processAndSendSticker(api, message, mediaSource) {
  const senderName = message.data.dName;
  const senderId = message.data.uidFrom;
  let pathSticker = path.join(tempDir, `sticker_${Date.now()}.templink`);
  let pathWebp = path.join(tempDir, `sticker_${Date.now()}.webp`);
  let isLocalFile = false;

  try {
    try {
      await fs.promises.access(mediaSource);
      isLocalFile = true;
    } catch {
      isLocalFile = false;
    }

    if (!isLocalFile) {
      const ext = await checkExstentionFileRemote(mediaSource);
      pathSticker = path.join(tempDir, `sticker_${Date.now()}.${ext}`);
      await downloadFileFake(mediaSource, pathSticker);
    } else {
      pathSticker = mediaSource;
    }

    await convertToWebp(pathSticker, pathWebp);
    const linkUploadZalo = await api.uploadAttachment([pathWebp], appContext.send2meId, MessageType.DirectMessage);
    const stickerData = await getVideoMetadata(pathWebp);
    const finalUrl = linkUploadZalo[0].fileUrl + "?CreatedBy=HàHuyHoàng.BOT" || linkUploadZalo[0].normalUrl + "?CreatedBy=HàHuyHoàng.BOT";

    await sendMessageComplete(api, message, `Sticker của bạn đây!`, true);

    await api.sendCustomSticker(
      message,
      finalUrl,
      finalUrl,
      stickerData.width,
      stickerData.height,
      3600000
    );

    return true;
  } catch (error) {
    console.error("Lỗi khi xử lý sticker:", error);
    throw error;
  } finally {
    await deleteFile(pathSticker);
    await deleteFile(pathWebp);
  }
}

/**
 * Xử lý lệnh tạo sticker
 */
export async function handleStickerCommand(api, message) {
  const quote = message.data.quote;
  const senderName = message.data.dName;
  const senderId = message.data.uidFrom;
  const threadId = message.threadId;
  const isAdminLevelHighest = isAdmin(senderId);
  const isAdminBot = isAdmin(senderId, threadId);
  const content = removeMention(message);
  const prefix = getGlobalPrefix();
  const tempPath = path.join(tempDir, `sticker_${Date.now()}.png`);

  if (!quote) {
    await sendMessageWarning(api, message, `${senderName}, Hãy reply vào tin nhắn chứa ảnh hoặc video cần tạo sticker và dùng lại lệnh ${prefix}sticker.`, true);true
    return;
  }

  const attach = quote.attach;
  if (!attach) {
    await sendMessageWarning(api, message, `${senderName}, Không có đính kèm nào trong nội dung reply của bạn.`, true);true
    return;
  }

  try {
    const attachData = JSON.parse(attach);
    const mediaUrl = attachData.hdUrl || attachData.href;

    if (!mediaUrl) {
      await sendMessageWarning(api, message, `${senderName}, Không tìm thấy URL trong đính kèm của tin nhắn bạn đã reply.`, true);true
      return;
    }

    const decodedUrl = decodeURIComponent(mediaUrl.replace(/\\\//g, "/"));

    const mediaCheck = await isValidMediaUrl(decodedUrl);
    if (!mediaCheck.isValid) {
      await sendMessageWarning(api, message, `${senderName}, URL không hợp lệ hoặc không phải là ảnh, GIF hoặc video được hỗ trợ: ${decodedUrl}`, true);true
      return;
    }

    const isVideo = mediaCheck.isVideo;
    const isXoaPhong = content.includes("xp");

    if (isXoaPhong && isVideo) {
      await sendMessageWarning(api, message, `${senderName} Chưa hỗ trợ xóa phông cho sticker video!`, true);true
      return;
    }

    if (!isAdminBot && mediaCheck.isVideo) {
      await sendMessageWarning(api, message, `${senderName}, Đại ca tao không cho phép thành viên tạo sticker video.`, true);true
      return;
    }

    await sendMessageProcessingRequest(api, message, { caption: `${senderName} Ok, đang tạo sticker, chờ một chút!` }, 6000);

    if (isXoaPhong) {
      const imageData = await removeBackground(decodedUrl);
      if (!imageData) {
        await sendMessageFailed(api, message, `${senderName}, Ựa, xóa phông lỗi hoặc hết cụ mịa ròi.`, true);true
        return;
      }
      fs.writeFileSync(tempPath, imageData);
      await processAndSendSticker(api, message, tempPath);
    } else {
      await processAndSendSticker(api, message, decodedUrl);
    }
  } catch (error) {
    console.error("Lỗi khi xử lý lệnh sticker:", error);
    await sendMessageFailed(api, message, `${senderName} Lỗi khi xử lý lệnh sticker: ${error.message}`, true);true
  } finally {
    await deleteFile(tempPath);
  }
}
