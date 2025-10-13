import schedule from "node-schedule";
import { MessageMention, MessageType } from "zlbotdqt";
import { antiBotCheck } from "../service-dqt/anti-service/anti-bot.js";
import { getConnectedClientsCount, getIO } from "../web-service/web-server.js";
import { getBotId, isAdmin, admins, checkDisableProphylacticConfig } from "../index.js";
import { antiTag } from "../service-dqt/anti-service/anti-tag.js";
import { antiLink } from "../service-dqt/anti-service/anti-link.js";
import { antiSpam } from "../service-dqt/anti-service/anti-spam.js";
import { antiBadWord } from "../service-dqt/anti-service/anti-badword.js";
import { antiNotText } from "../service-dqt/anti-service/anti-not-text.js";
import { handleMute } from "../service-dqt/anti-service/mute-user.js";
import { antiEffectSticker } from "../service-dqt/anti-service/anti-stickerlag.js";
import { superCheckBox } from "../service-dqt/anti-service/setup-anti.js";
import { Reactions } from "../api-zalo/index.js";
import { handleOnChatUser, handleOnReplyFromUser } from "../service-dqt/service.js";
import { enforceAntiFile } from "../service-dqt/anti-service/anti-file.js";
import { enforceAntiPhotoVideo } from "../service-dqt/anti-service/anti-photo.js";
import { enforceAntiText } from "../service-dqt/anti-service/anti-text.js";
import { enforceAntiVoice } from "../service-dqt/anti-service/anti-voice.js";
import { antiJoinLeave } from "../service-dqt/anti-service/anti-join-leave.js";
import { antiAllEffectSticker } from "../service-dqt/anti-service/anti-sticker.js";
import { antiForward } from "../service-dqt/anti-service/anti-forward.js";

//import { chatWithSimsimi } from "../service-dqt/chat-bot/simsimi/simsimi-api.js";
import { handleChatBot } from "../service-dqt/chat-bot/bot-learning/dqt-bot.js";
import { getGroupAdmins, getGroupInfoData } from "../service-dqt/info-service/group-info.js";
import { getUserInfoData } from "../service-dqt/info-service/user-info.js";
import { handleDownloadZalo } from "../service-dqt/api-crawl/download/auto-download.js";
import { handleAdminHighLevelCommands } from "../commands/bot-manager/admin-manager.js";
import { handleAutoReplyGemini } from "../service-dqt/api-crawl/assistant-ai/auto-reply.js";
import { updateUserRank } from "../service-dqt/info-service/rank-chat.js";
import { pushMessageToWebLog } from "../utils/io-json.js";
import { handleCommand, initGroupSettings, handleCommandPrivate } from "../commands/command.js";
import { logMessageToFile, readGroupSettings } from "../utils/io-json.js";
import { canvasTest, testFutureGroup, testFutureUser } from "./ndq-test.js";
import { handleAutoJoin } from "../service-dqt/anti-service/auto-join.js";
import { antiNude } from "../service-dqt/anti-service/anti-nude/anti-nude.js";
import { isUserBlocked } from "../commands/bot-manager/group-manage.js";

const userLastMessageTime = new Map();
const COOLDOWN_TIME = 1000;

const lastBusinessCardTime = new Map();
const BUSINESS_CARD_COOLDOWN = 60 * 60 * 1000;

async function canReplyToUser(senderId) {
  const currentTime = Date.now();
  const lastMessageTime = userLastMessageTime.get(senderId);

  if (!lastMessageTime || currentTime - lastMessageTime >= COOLDOWN_TIME) {
    userLastMessageTime.set(senderId, currentTime);
    return true;
  }
  return false;
}

export async function checkAndSendBusinessCard(api, senderId, senderName) {
  // if (isAdmin(senderId)) return false;
  // const currentTime = Date.now();
  // const lastSentTime = lastBusinessCardTime.get(senderId);

  // if (!lastSentTime || currentTime - lastSentTime >= BUSINESS_CARD_COOLDOWN) {
  //   lastBusinessCardTime.set(senderId, currentTime);
  //   const idBot = getBotId();
  //   if (admins.length == 0 || (admins.length == 1 && admins.includes(idBot.toString()))) return false;
  //   await api.sendMessage(
  //     {
  //       msg:
  //         `𝐗𝐢𝐧 𝐂𝐡𝐚̀𝐨 𝐁𝐚̣𝐧 ! 𝐓𝐨̂𝐢 𝐥𝐚̀ 👉 Bé Bi 🐰 \n` +
  //         `Mình Đang Bận Bạn Nhắn Lại Sau Nhé  >< \n`+
  //         `Link box mình: https://zalo.me/g/dmwnef302 \n`+
  //         `➜ Cho thuê bot. >< \n`+
  //         `➜ Nhận cài bot.  >< \n`,
  //     },
  //     senderId,
  //     MessageType.DirectMessage
  //   );
  //   for (const userId of admins) {
  //     if (userId != idBot) {
  //       await api.sendBusinessCard(null, userId, null, MessageType.DirectMessage, senderId);
  //     }
  //   }
  //   return true;
  // }
  // return true;
}

schedule.scheduleJob("*/1 * * * *", () => {
  const currentTime = Date.now();
  for (const [userId, lastTime] of userLastMessageTime.entries()) {
    if (currentTime - lastTime > 60000) {
      userLastMessageTime.delete(userId);
    }
  }
  for (const [userId, lastTime] of lastBusinessCardTime.entries()) {
    if (currentTime - lastTime > BUSINESS_CARD_COOLDOWN) {
      lastBusinessCardTime.delete(userId);
    }
  }
  checkDisableProphylacticConfig();
});

export async function messagesUser(api, message) {
  const senderId = message?.data?.uidFrom || '';
  const threadId = message?.threadId || '';
  let content = message?.data?.content || '';
  const isPlainText = typeof message.data.content === "string";
  const senderName = message?.data?.dName || '';
  let isAdminLevelHighest = false;
  let isAdminBot = false;
  isAdminLevelHighest = isAdmin(senderId);
  isAdminBot = isAdmin(senderId, threadId);
  const idBot = getBotId();
  const io = getIO();
  let isSelf = idBot === senderId;
  const contentText = isPlainText
    ? content
    : content.href
      ? "Caption: " + content.title + "\nLink: " + content.href
      : content.catId
        ? "Sticker ID: " + content.id + " | " + content.catId + " | " + content.type
        : null;

  if (!message || !message.data || !threadId || !senderId) {
    return;
  }

  switch (message.type) {
    case MessageType.DirectMessage: {
      if (contentText && contentText.toLowerCase().startsWith("uid")) 
        api.sendMessage({msg: senderId, ttl: 60000, quote: message}, threadId, message.type);
      
      if (getConnectedClientsCount() > 0) {
        const userInfo = await api.getGroupMembers([senderId + "_0"]);
        pushMessageToWebLog(io, "Tin Nhắn Riêng Tư", senderName, content, userInfo?.profiles?.[senderId]?.avatar || '');
      }
      if (contentText) {
        const logMessage = `Có Mesage Riêng tư mới:
              - Sender Name: [ ${senderName} ] | ID: ${threadId}
              - Content: ${contentText}\n`;
        logMessageToFile(logMessage);
      }
      if (isPlainText) {
        let continueProcessingChat = true;
        continueProcessingChat = !isUserBlocked(senderId);
        continueProcessingChat = continueProcessingChat && (await canReplyToUser(senderId));
        continueProcessingChat = continueProcessingChat && !(await handleOnReplyFromUser(api, message));
        if (continueProcessingChat) {
          const commandResult = await handleCommandPrivate(api, message);
          continueProcessingChat = continueProcessingChat && commandResult === 1 && !isSelf;
          continueProcessingChat =
            continueProcessingChat && !(!isSelf && (await checkAndSendBusinessCard(api, senderId, senderName)));
        }
      }
      break;
    }
    case MessageType.GroupMessage: {
      let groupAdmins = [];
      let nameGroup = "";
      let isAdminBox = false;
      let botIsAdminBox = false;
      let groupInfo = {};
      if (threadId) {
        groupInfo = await getGroupInfoData(api, threadId);
        groupAdmins = await getGroupAdmins(groupInfo);
        botIsAdminBox = groupAdmins.includes(idBot.toString());
        nameGroup = groupInfo?.name || '';
        isAdminBox = isAdmin(senderId, threadId, groupAdmins);
      }

      if (contentText) {
        const logMessage = `Có Mesage nhóm mới:
              - Tên Nhóm: ${nameGroup} | Group ID: ${threadId}
              - Người Gửi: ${senderName} | Sender ID: ${senderId}
              - Nội Dung: ${contentText}\n`;
        logMessageToFile(logMessage);
      }

      const groupSettings = readGroupSettings();
      initGroupSettings(groupSettings, threadId, nameGroup);
      if (getConnectedClientsCount() > 0) {
        pushMessageToWebLog(io, nameGroup, senderName, content, groupInfo?.avt || '');
      }

      if (!isSelf) {
        if (threadId == "6456980305260228374") {
          await testFutureGroup(api, message, groupInfo);
        }
        updateUserRank(threadId, senderId, message.data.dName, nameGroup);
      }

      let handleChat = true;
      handleChat = !(await handleMute(api, message, groupSettings, isAdminBox, botIsAdminBox, isSelf));
      handleChat = handleChat && !(await antiBadWord(api, message, groupSettings, isAdminBox, botIsAdminBox, isSelf));
      handleChat = handleChat && !(await superCheckBox(api, message, isSelf, botIsAdminBox, isAdminBox, groupSettings));
      handleChat = handleChat && !isUserBlocked(senderId);
      const numberHandleCommand = await handleCommand(
        api,
        message,
        groupInfo,
        groupAdmins,
        groupSettings,
        isAdminLevelHighest,
        isAdminBot,
        isAdminBox,
        handleChat
      );
      if (isPlainText) {
        handleChat = handleChat && groupSettings[threadId]?.activeBot === true;
        handleChat = handleChat && !isSelf;
        if (handleChat || (!isSelf && isAdminBot)) {
          await handleOnChatUser(api, message, numberHandleCommand === 5, groupSettings, groupInfo);
        }
        if (handleChat || isAdminBot) {
          handleChat = await handleOnReplyFromUser(
            api,
            message,
            groupInfo,
            groupAdmins,
            groupSettings,
            isAdminLevelHighest,
            isAdminBot,
            isAdminBox,
            handleChat || isAdminBot
          );
        }
        if (!isSelf) {
          await handleChatBot(api, message, threadId, groupSettings, nameGroup, numberHandleCommand === 2);
        }
      }

      if (!message || !message.data || !threadId || !senderId) {
        return;
      }

      await Promise.all([
        antiNotText(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiLink(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiSpam(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiNude(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiTag(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiForward(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        superCheckBox(api, message, isSelf, botIsAdminBox, isAdminBox, groupSettings),
        antiEffectSticker(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiAllEffectSticker(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        handleAutoReplyGemini(api, message, groupSettings, isSelf),
        handleDownloadZalo(api, message, groupSettings, isSelf),
        antiBotCheck(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        enforceAntiPhotoVideo(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        enforceAntiVoice(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        enforceAntiText(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        enforceAntiFile(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        antiJoinLeave(api, message, isAdminBox, groupSettings, botIsAdminBox, isSelf),
        handleAutoJoin(api, message, groupSettings, botIsAdminBox, isSelf),
      ]);
      break;
    }
  }
}