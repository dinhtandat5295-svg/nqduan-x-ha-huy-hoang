import { MessageType } from "zlbotdqt";
import * as cv from "../../utils/canvas/index.js";
import { getUserInfoData } from "../../service-dqt/info-service/user-info.js";
import { sendMessageWarning, sendMessageFromSQL, sendMessageInsufficientAuthority, sendMessageStateQuote } from "../../service-dqt/chat-zalo/chat-style/chat-style.js";
import { writeCommandConfig, writeGroupSettings } from "../../utils/io-json.js";
import { getGlobalPrefix } from "../../service-dqt/service.js";
import { getCommandConfig, isAdmin } from "../../index.js";
import { removeMention } from "../../utils/format-util.js";
import { managerData } from "./active-bot.js";
import fs from "fs/promises";
import path from "path";
import { createBlockedListImage } from "../../utils/canvas/listblocked-canvas.js";
import { createBlockedBotListImage } from "../../utils/canvas/listblockbot-cavas.js";
import { fileURLToPath } from "url";

export async function handleKick(api, message, groupInfo) {
  const threadId = message.threadId;
  const groupName = groupInfo.name;
  const senderName = message.data.dName;

  if (!message.data.mentions || message.data.mentions.length === 0) {
    await sendMessageWarning(
      api,
      message,
      ":D Đại Ca muốn kick ai? 🚀",
      false
    );
    return;
  }

  const uids = [];
  const UserDataMentions = [];
  for (const mention of message.data.mentions) {
    if (isAdmin(mention.uid, threadId)) {
      await sendMessageWarning(
        api,
        message,
        "Đại Ca Không thể bảo em kick quản trị bot được 🚀",
        false
      );
      continue;
    }
    uids.push(mention.uid);
    try {
      const userInfo = await getUserInfoData(api, mention.uid);
      if (userInfo) {
        UserDataMentions.push(userInfo);
      }
    } catch (error) {
      console.error(
        ` Không lấy được thông tin cho người dùng ${mention.uid}:`,
        error
      );
    }
  }

  if (uids.length === 0) {
    return;
  }

  try {
    const result = await api.removeUserFromGroup(threadId, uids);
    if (result.errorMembers.length > 0) {
      await sendMessageWarning(
        api,
        message,
        "Đưa Em Key Vàng 🔑, Em Kick Cho Đại Ca Xem :D 🚀",
        false
      );
      return;
    }

    for (const userInfo of UserDataMentions) {
      let imagePath = null;
      try {
        imagePath = await cv.createKickImage(
          userInfo,
          groupName,
          groupInfo.type,
          userInfo.genderId,
          senderName
        );

        const kickMessage = {
          msg: "",
          attachments: imagePath ? [imagePath] : [],
        };

        await api.sendMessage(kickMessage, threadId, MessageType.GroupMessage);
      } catch (error) {
        console.error("Lỗi khi tạo và gửi ảnh kết quả:", error);
      } finally {
        await cv.clearImagePath(imagePath);
      }
    }
  } catch (error) {
    console.error("Chắc Chắn Là Đã Có Lỗi Gì Đó :D", error);
    await sendMessageWarning(
      api,
      message,
      "Đưa Em Key Vàng 🔑, Em Kick Cho Đại Ca Xem :D 🚀",
      false
    );
  }
}

export async function handleKickAll(api, message, groupInfo) {
  const threadId = message.threadId;
  const groupName = groupInfo.name;
  const senderName = message.data.dName;
  try {
    // Lấy thông tin nhóm để kiểm tra creator
    const group = await api.getGroupInfo(threadId);
    if (!group || !group.gridInfoMap || !group.gridInfoMap[threadId]) {
      console.error("Không thể lấy thông tin nhóm:", threadId);
      await sendMessageWarning(api, message, "Lỗi: Không thể lấy thông tin nhóm! 🚀", false);
      return;
    }
    const groupData = group.gridInfoMap[threadId];
    const creatorId = groupData.creatorId || '';
    // Lấy danh sách thành viên nhóm
    const memberList = groupData.memVerList ? groupData.memVerList.map(member => member.split('_')[0]) : [];
    if (!Array.isArray(memberList) || memberList.length === 0) {
      console.error("Danh sách thành viên nhóm không hợp lệ:", memberList);
      await sendMessageWarning(api, message, "Lỗi: Không thể lấy danh sách thành viên nhóm! 🚀", false);
      return;
    }
    // Loại trừ creator và admin bot
    const membersToKick = memberList.filter(uid => uid !== creatorId && !isAdmin(uid, threadId));
    if (membersToKick.length === 0) {
      await sendMessageWarning(api, message, "Không có thành viên nào để kick! 🚀", false);
      return;
    }
    const validMembers = [];
    const UserDataMentions = [];
    // Kiểm tra từng thành viên có tồn tại trong nhóm không
    for (const uid of membersToKick) {
      try {
        const userInfo = await getUserInfoData(api, uid);
        if (userInfo) {
          validMembers.push(uid);
          UserDataMentions.push(userInfo);
        }
      } catch (error) {
        console.warn(`UID ${uid} không hợp lệ hoặc không tồn tại trong nhóm:`, error);
      }
    }
    if (validMembers.length === 0) {
      await sendMessageWarning(api, message, "Không tìm thấy thành viên hợp lệ để kick! 🚀", false);
      return;
    }
    // Thực hiện kick từng thành viên
    let kickedCount = 0;
    try {
      const result = await api.removeUserFromGroup(threadId, validMembers);
      if (result.errorMembers && result.errorMembers.length > 0) {
        console.warn(`Không thể kick một số thành viên: ${result.errorMembers.join(', ')}`);
      }
      kickedCount = validMembers.length - result.errorMembers.length;
    } catch (error) {
      console.error("Lỗi khi kick tất cả thành viên:", error);
      return;
    }

    if (kickedCount === 0) {
      await sendMessageWarning(api, message, "Không thể kick bất kỳ thành viên nào! 🚀", false);
      return;
    }

    await sendMessageStateQuote(api, message, `Đã kick ${kickedCount} thành viên!`, true, 300000);
  } catch (error) {
    console.error("Lỗi khi kick tất cả thành viên:", error);
    await sendMessageWarning(api, message, "Đưa Em Key Vàng 🔑, Em Kick Tất Cả Cho Đại Ca Xem :D 🚀", false);
  }
}

export async function handleGroupManage(api, message, args) {
  const { threadId, senderId } = message;

  if (!isAdmin(senderId, threadId)) {
    await api.sendMessage("Bạn không có quyền sử dụng lệnh này!", threadId);
    return;
  }

  const config = getCommandConfig();
  console.log("Cấu hình lệnh:", config);

  await api.sendMessage("Đang xử lý lệnh quản lý nhóm...", threadId);
}

export async function handleBlock(api, message, groupInfo) {
  const threadId = message.threadId;
  const groupName = groupInfo.name;
  const senderName = message.data.dName;

  if (!message.data.mentions || message.data.mentions.length === 0) {
    await sendMessageWarning(
      api,
      message,
      ":D Đại Ca muốn chặn ai? 🚀",
      false
    );
    return;
  }

  const uids = [];
  const UserDataMentions = [];
  for (const mention of message.data.mentions) {
    if (isAdmin(mention.uid, threadId)) {
      await sendMessageWarning(
        api,
        message,
        "Đại Ca Không thể bảo em block quản trị bot được 🚀",
        false
      );
      continue;
    }
    uids.push(mention.uid);
    try {
      const userInfo = await getUserInfoData(api, mention.uid);
      if (userInfo) {
        UserDataMentions.push(userInfo);
      }
    } catch (error) {
      console.error(
        `Không lấy thông tin cho người dùng ${mention.uid}:`,
        error
      );
    }
  }

  if (uids.length === 0) {
    return;
  }

  try {
    const result = await api.blockUsers(threadId, uids);
    if (result.errorMembers && result.errorMembers.length > 0) {
      await sendMessageWarning(
        api,
        message,
        "Đưa Em Key Vàng 🔑, Em Block Cho Đại Ca Xem :D 🚀",
        false
      );
      return;
    }

    for (const userInfo of UserDataMentions) {
      let imagePath = null;
      try {
        imagePath = await cv.createBlockImage(
          userInfo,
          groupName,
          groupInfo.type,
          userInfo.genderId,
          senderName
        );

        const blockMessage = {
          msg: "",
          attachments: imagePath ? [imagePath] : [],
        };

        await api.sendMessage(blockMessage, threadId, message.type);
      } catch (error) {
        console.error("Lỗi khi tạo và gửi ảnh kết quả:", error);
      } finally {
        await cv.clearImagePath(imagePath);
      }
    }
  } catch (error) {
    console.error("Chắc Chắn Là Đã Có Lỗi Gì Đó :D", error);
    await sendMessageWarning(
      api,
      message,
      "Đưa Em Key Vàng 🔑, Em Block Cho Đại Ca Xem :D 🚀",
      false
    );
  }
}

export async function handleBlockAll(api, message, groupInfo) {
  const threadId = message.threadId;
  const groupName = groupInfo.name;
  const senderId = message.data.uidFrom;

  function hasSilverKey(uid, threadId, groupData) {
    const adminIds = groupData.adminIds ? [...groupData.adminIds] : [];
    return adminIds.includes(uid);
  }

  try {
    if (!senderId) {
      await sendMessageWarning(api, message, "Lỗi: Không thể xác định người gửi! 🚀", false);
      return;
    }

    const group = await api.getGroupInfo(threadId);
    if (!group || !group.gridInfoMap || !group.gridInfoMap[threadId]) {
      await sendMessageWarning(api, message, "Lỗi: Không thể lấy thông tin nhóm! 🚀", false);
      return;
    }
    const groupData = group.gridInfoMap[threadId];
    const creatorId = groupData.creatorId || '';

    if (senderId !== creatorId && !hasSilverKey(senderId, threadId, groupData)) {
      await sendMessageWarning(api, message, "Bạn cần là creator hoặc có key bạc để thực hiện lệnh này! 🔑", false);
      return;
    }

    const memberList = groupData.memVerList ? groupData.memVerList.map(member => member.split('_')[0]) : [];
    if (!Array.isArray(memberList) || memberList.length === 0) {
      await sendMessageWarning(api, message, "Lỗi: Không thể lấy danh sách thành viên nhóm! 🚀", false);
      return;
    }

    const membersToBlock = memberList.filter(uid => uid !== creatorId && !isAdmin(uid, threadId) && !hasSilverKey(uid, threadId, groupData));
    if (membersToBlock.length === 0) {
      await sendMessageWarning(api, message, "Không có thành viên nào để chặn! 🚀", false);
      return;
    }

    const validMembers = [];
    const UserDataMentions = [];
    for (const uid of membersToBlock) {
      try {
        const userInfo = await getUserInfoData(api, uid);
        if (userInfo) {
          validMembers.push(uid);
          UserDataMentions.push(userInfo);
        }
      } catch (error) {
        // Bỏ qua lỗi cho thành viên không hợp lệ
      }
    }

    if (validMembers.length === 0) {
      await sendMessageWarning(api, message, "Không tìm thấy thành viên hợp lệ để chặn! 🚀", false);
      return;
    }

    let blockedCount = 0;
    try {
      const result = await api.blockUsers(threadId, validMembers);
      if (result.errorMembers && result.errorMembers.length > 0) {
        blockedCount = validMembers.length - result.errorMembers.length;
      } else {
        blockedCount = validMembers.length;
      }
    } catch (error) {
      await sendMessageWarning(api, message, "Đưa Em Key Vàng hoặc Key Bạc 🔑, Em Block Tất Cả Cho Đại Ca Xem :D 🚀", false);
      return;
    }

    if (blockedCount === 0) {
      await sendMessageWarning(api, message, "Không thể chặn bất kỳ thành viên nào! 🚀", false);
      return;
    }

    await sendMessageStateQuote(api, message, `Đã chặn ${blockedCount} thành viên!`, true, 300000);
  } catch (error) {
    await sendMessageWarning(api, message, "Đưa Em Key Vàng hoặc Key Bạc 🔑, Em Block Tất Cả Cho Đại Ca Xem :D 🚀", false);
  }
}
export async function handleListBlockedMembers(api, message, groupInfo) {
  const threadId = message.threadId;
  const senderId = message.data.uidFrom;
  let imagePaths = [];

  try {
    // Khởi tạo managerData
    if (!managerData.data) {
      managerData.data = { groupBlockedMembers: [] };
    }

    // Lấy info nhóm
    let group;
    try {
      group = await api.getGroupInfo(threadId);
    } catch (error) {
      await sendMessageWarning(api, message, `Không thể lấy thông tin nhóm! 😭 Vui lòng thử lại sau.`, false);
      return;
    }

    if (!group || !group.gridInfoMap?.[threadId]) {
      await sendMessageWarning(api, message, "Dữ liệu nhóm không hợp lệ, vui lòng thử lại! 😢", false);
      return;
    }

    const groupData = group.gridInfoMap[threadId];
    const adminIds = groupData.adminIds ? [...groupData.adminIds] : [];
    const creatorId = groupData.creatorId || '';

    // Kiểm tra quyền
    if (!adminIds.includes(senderId) && senderId !== creatorId) {
      await sendMessageInsufficientAuthority(api, message, "Bạn cần key bạc hoặc key vàng để xem danh sách này! 😎");
      return;
    }

    // Thử lấy toàn bộ danh sách thành viên bị chặn
    let blockedMembers = [];
    try {
      const blockedData = await api.getBlockedMembers(threadId, { all: true });
      if (!blockedData || !blockedData.blockedMembers) {
        await sendMessageWarning(api, message, "Không nhận được dữ liệu từ API, vui lòng thử lại! 😕", false);
        return;
      }
      blockedMembers = blockedData.blockedMembers;
      managerData.data.groupBlockedMembers = blockedMembers.map(member => ({
        idUserZalo: member.id || member,
        senderName: member.dName || "Không xác định",
      }));
    } catch (error) {
      // Dự phòng: Dùng phân trang nếu lấy toàn bộ thất bại
      let offset = 0;
      const pageSize = 50;
      let hasMore = true;

      while (hasMore) {
        try {
          const blockedData = await api.getBlockedMembers(threadId, { offset, count: pageSize });
          if (!blockedData || !blockedData.blockedMembers) {
            await sendMessageWarning(api, message, "Không nhận được dữ liệu từ API, vui lòng thử lại! 😕", false);
            return;
          }
          blockedMembers = [...blockedMembers, ...blockedData.blockedMembers];
          managerData.data.groupBlockedMembers = blockedMembers.map(member => ({
            idUserZalo: member.id || member,
            senderName: member.dName || "Không xác định",
          }));
          hasMore = blockedData.blockedMembers.length === pageSize && blockedMembers.length < (blockedData.total || Infinity);
          offset += pageSize;
        } catch (innerError) {
          blockedMembers = managerData.data.groupBlockedMembers || [];
          await sendMessageWarning(api, message, `Không lấy được danh sách từ server, dùng dữ liệu cục bộ nha! 😜`, false);
          break;
        }
      }
    }

    // Nếu danh sách rỗng, gửi canvas rỗng
    if (!blockedMembers.length) {
      const imagePath = await createBlockedListImage([]);
      imagePaths.push(imagePath);
      await api.sendMessage({
        msg: "",
        attachments: [imagePath],
        ttl: 600000,
      }, message.threadId, message.type);
      setTimeout(async () => {
        try {
          await fs.unlink(imagePath);
        } catch (error) {}
      }, 30 * 1000);
      return;
    }

    // Lấy thông tin chi tiết
    let blockedList = [];
    try {
      const blockedInfo = await api.getUserInfo(blockedMembers.map(member => member.id || member));
      if (!blockedInfo || (!blockedInfo.unchanged_profiles && !blockedInfo.changed_profiles)) {
        await sendMessageWarning(api, message, "Không lấy được thông tin thành viên bị chặn! 😓", false);
        return;
      }
      blockedList = [
        ...Object.values(blockedInfo.unchanged_profiles || {}).map(user => ({
          name: user.zaloName || user.displayName || "Không xác định",
          role: "Thành viên bị chặn",
          avatar: user.avatar || null
        })),
        ...Object.values(blockedInfo.changed_profiles || {}).map(user => ({
          name: user.zaloName || user.displayName || "Không xác định",
          role: "Thành viên bị chặn",
          avatar: user.avatar || null
        })),
      ];
      managerData.data.groupBlockedMembers = blockedList.map(user => ({
        idUserZalo: blockedMembers.find(m => m.dName === user.name)?.id || user.name,
        senderName: user.name,
      }));
    } catch (error) {
      blockedList = managerData.data.groupBlockedMembers.map(user => ({
        name: user.senderName,
        role: "Thành viên bị chặn",
        avatar: null
      }));
      await sendMessageWarning(api, message, `Không lấy được thông tin chi tiết, dùng dữ liệu cục bộ nha! 😜`, false);
    }

    // Chia danh sách thành các trang (50 thành viên mỗi ảnh)
    const maxMembersPerImage = 50;
    const pages = Math.ceil(blockedList.length / maxMembersPerImage);
    for (let i = 0; i < pages; i++) {
      const pageList = blockedList.slice(i * maxMembersPerImage, (i + 1) * maxMembersPerImage);
      const imagePath = await createBlockedListImage(pageList);
      const fileExists = await fs.access(imagePath).then(() => true).catch(() => false);
      if (!fileExists) {
        await sendMessageWarning(api, message, `Không thể tạo hình ảnh cho trang ${i + 1}! 😓 Vui lòng thử lại.`, false);
        continue;
      }
      imagePaths.push(imagePath);
      await api.sendMessage({
        msg: "",
        attachments: [imagePath],
        ttl: 600000,
      }, message.threadId, message.type);
    }

    // Xóa các tệp ảnh sau 30 giây
    setTimeout(async () => {
      for (const imagePath of imagePaths) {
        try {
          await fs.unlink(imagePath);
        } catch (error) {}
      }
    }, 30 * 1000);
  } catch (error) {
    await sendMessageWarning(api, message, `Đã xảy ra lỗi khi xử lý danh sách thành viên bị chặn! 😓 Vui lòng thử lại.`, false);
  }
}

export async function handleKeyCommands(api, message, groupSettings, isAdminLevelHighest) {
  const content = removeMention(message);
  const senderId = message.data.uidFrom;
  const threadId = message.threadId;
  const prefix = getGlobalPrefix();

  if (!content.startsWith(`${prefix}keygold`) && !content.startsWith(`${prefix}keysilver`) && !content.startsWith(`${prefix}unkey`)) {
    return false;
  }

  const action = content.startsWith(`${prefix}keygold`) ? "gold" : content.startsWith(`${prefix}keysilver`) ? "silver" : "unkey";

  if (!isAdminLevelHighest) {
    const caption = "Không phải quản trị bot cấp mà sử dụng lệnh này!";
    await sendMessageInsufficientAuthority(api, message, caption);
    return false;
  }

  const mentions = message.data.mentions;

  if (!mentions || mentions.length === 0) {
    await handleKeyAction(api, message, groupSettings, threadId, senderId, action, "Bạn");
  } else {
    for (const mention of mentions) {
      const targetId = mention.uid;
      const targetName = message.data.content.substring(mention.pos, mention.pos + mention.len).replace("@", "");
      await handleKeyAction(api, message, groupSettings, threadId, targetId, action, targetName);
    }
  }

  writeGroupSettings(groupSettings);
  return true;
}

async function handleKeyAction(api, message, groupSettings, threadId, targetId, action, targetName) {
  switch (action) {
    case "gold":
      try {
        await api.changeGroupOwner(threadId, targetId);
        await sendMessageStateQuote(api, message, `Đã nhường key vàng cho ${targetName}.`, true, 300000);
      } catch (error) {
        await sendMessageStateQuote(api, message, `Không quyền hạn để nhường key cho ${targetName}.`, false, 300000);
      }
      break;
    case "silver":
      try {
        await api.addGroupAdmins(threadId, targetId);
        await sendMessageStateQuote(api, message, `Đã phong key bạc cho ${targetName}.`, true, 300000);
      } catch (error) {
        await sendMessageStateQuote(api, message, `Không hạn để phong key bạc cho ${targetName}.`, false, 300000);
      }
      break;
    case "unkey":
      try {
        await api.removeGroupAdmins(threadId, targetId);
        await sendMessageStateQuote(api, message, `Đã xóa key của ${targetName}.`, true, 300000);
      } catch (error) {
        await sendMessageStateQuote(api, message, `${targetName} Không có key để xóa.`, false, 300000);
      }
      break;
  }
}

export async function handleBlockBot(api, message, groupSettings) {
  const threadId = message.threadId;
  const senderId = message.data.uidFrom;
  const senderName = message.data.dName;
  let listIdBlock = [];
  let messageContent = "";

  // Kiểm tra quyền admin
  if (!isAdmin(senderId, threadId)) {
    try {
      await sendMessageInsufficientAuthority(api, message, "Bạn không có quyền sử dụng lệnh này!");
    } catch (error) {
      console.error("Lỗi khi gửi thông báo thiếu quyền:", error);
    }
    return;
  }

  // Khởi tạo managerData.data và blockBot nếu chưa tồn tại
  if (!managerData.data) {
    managerData.data = { blockBot: [] };
  } else if (!managerData.data.blockBot) {
    managerData.data.blockBot = [];
  }

  try {
    if (groupSettings) {
      const mentions = message.data.mentions;
      if (mentions && mentions.length > 0) {
        for (const mention of mentions) {
          const targetId = mention.uid;
          const targetName = message.data.content.substring(mention.pos, mention.pos + mention.len).replace("@", "");
          if (!isAdmin(targetId, threadId)) {
            listIdBlock.push({ targetId, targetName });
          } else {
            messageContent += `🚨 Không block được Quản Trị Cấp Cao: ${targetName}\n`;
          }
        }
      } else {
        messageContent = "🚨 Vui lòng đề cập người dùng qua @mention để chặn!";
      }
    } else {
      try {
        const userInfo = await getUserInfoData(api, senderId);
        if (!isAdmin(senderId, threadId)) {
          listIdBlock.push({ targetId: senderId, targetName: userInfo.name });
        } else {
          messageContent = `🚨 Không block được Quản Trị Cấp Cao: ${userInfo.name}\n`;
        }
      } catch (error) {
        console.error(`Lỗi khi lấy thông tin người dùng ${senderId}:`, error);
        messageContent = "🚨 Lỗi khi lấy thông tin người dùng, vui lòng thử lại!";
      }
    }

    if (listIdBlock.length > 0) {
      const blockData = managerData.data;
      let blockedUsers = [];
      let alreadyBlockedUsers = [];

      for (const item of listIdBlock) {
        const isBlocked = blockData.blockBot.some((blocked) => blocked.idUserZalo === item.targetId);
        if (isBlocked) {
          alreadyBlockedUsers.push(item.targetName);
        } else {
          blockData.blockBot.push({
            idUserZalo: item.targetId,
            senderName: item.targetName,
          });
          blockedUsers.push(item.targetName);
        }
      }

      if (blockedUsers.length > 0) {
        messageContent += `✅ Đã chặn tương tác bot đối với: ${blockedUsers.join(", ")}\n`;
      }
      if (alreadyBlockedUsers.length > 0) {
        messageContent += `❌ Những người đã bị chặn từ trước: ${alreadyBlockedUsers.join(", ")}\n`;
      }
    }

    // Đảm bảo luôn có phản hồi
    if (messageContent.trim() === "") {
      messageContent = "🚨 Không có mục tiêu hợp lệ để chặn!";
    }

    await api.sendMessage(
      {
        msg: messageContent.trim(),
        quote: message,
        ttl: 300000,
      },
      threadId,
      message.type
    );

    if (listIdBlock.length > 0) {
      managerData.hasChanges = true;
    }
  } catch (error) {
    console.error("Lỗi trong handleBlockBot:", error);
    try {
      await api.sendMessage(
        {
          msg: "🚨 Đã có lỗi xảy ra khi xử lý lệnh blockbot, vui lòng thử lại!",
          quote: message,
          ttl: 300000,
        },
        threadId,
        message.type
      );
    } catch (sendError) {
      console.error("Lỗi khi gửi thông báo lỗi:", sendError);
    }
  }
}
export async function handleUnblockBot(api, message, groupSettings) {
  const threadId = message.threadId;
  const senderName = message.data.dName;
  let listIdUnblock = [];

  if (groupSettings) {
    const mentions = message.data.mentions;
    if (mentions && mentions.length > 0) {
      for (const mention of mentions) {
        const targetId = mention.uid;
        const targetName = message.data.content.substring(mention.pos, mention.pos + mention.len).replace("@", "");
        listIdUnblock.push({ targetId, targetName });
      }
    }
  } else {
    const userInfo = await getUserInfoData(api, threadId);
    listIdUnblock.push({ targetId: threadId, targetName: userInfo.name });
  }

  if (listIdUnblock.length > 0) {
    const blockData = managerData.data;
    let unblockUsers = [];
    let notBlockedUsers = [];

    for (const item of listIdUnblock) {
      const blockedUserIndex = blockData.blockBot.findIndex((blocked) => blocked.idUserZalo === item.targetId);

      if (blockedUserIndex !== -1) {
        blockData.blockBot.splice(blockedUserIndex, 1);
        unblockUsers.push(item.targetName);
      } else {
        notBlockedUsers.push(item.targetName);
      }
    }

    let messageContent = "";
    if (unblockUsers.length > 0) {
      messageContent += `✅ Đã bỏ chặn tương tác bot đối với: ${unblockUsers.join(", ")}\n`;
    }
    if (notBlockedUsers.length > 0) {
      messageContent += `❌ Các thành viên sau Không bị chặn: ${notBlockedUsers.join(", ")}`;
    }

    if (messageContent.trim() === "") {
      messageContent = "🚨 Éo có mục tiêu để bỏ chặn, vui lòng đề cập thông qua @mention";
    }

    await api.sendMessage(
      { msg: messageContent.trim(), quote: message, ttl: 300000 },
      message.threadId,
      message.type
    );

    managerData.hasChanges = true;
  }
}

export async function handleListBlockBot(api, message) {
  const blockData = managerData.data;
  const listBlockedUsers = blockData.blockBot.map((blocked) => blocked);
  
  if (listBlockedUsers.length === 0) {
    await api.sendMessage(
      { msg: `🚨 Không có ai bị chặn tương tác với bot`, ttl: 300000 },
      message.threadId,
      message.type
    );
  } else {
    const filePath = await createBlockedBotListImage(listBlockedUsers);
    await api.sendMessage(
      {
        msg: `Danh sách người dùng đã bị chặn tương tác với bot:`,
        attachments: [filePath], // Giả định API hỗ trợ gửi file
        ttl: 300000,
      },
      message.threadId,
      message.type
    );
    // Xóa file sau 30 giây
    setTimeout(async () => {
      try {
        await fs.unlink(filePath);
      } catch (error) {
        console.error("Lỗi khi xóa file:", error);
      }
    }, 30 * 1000);
  }
}

export function isUserBlocked(senderId) {
  try {
    const blockData = managerData.data;
    if (!blockData || !blockData.blockBot) {
      return false;
    }

    return blockData.blockBot.some((blocked) => blocked.idUserZalo === senderId);
  } catch (error) {
    console.error("Lỗi khi kiểm tra trạng thái block:", error);
    return false;
  }
}

export async function handleSettingGroupCommand(api, message, groupInfo, aliasCommand) {
  const content = removeMention(message);
  const threadId = message.threadId;
  const prefix = getGlobalPrefix();
  const args = content.slice(prefix.length).trim().split(/\s+/);

  args.shift();

  if (args.length < 1) {
    const result = {
      success: false,
      message: `Sử dụng: ${prefix}${aliasCommand} <loại config> <giá trị>` +
        `\n\n[Cài đặt Bật/Tắt] (on/off hoặc 1/0):` +
        `\n- lockchat: ${groupInfo.setting?.lockSendMsg ? "Tắt" : "Mở"} chat trong nhóm` +
        `\n- lockview: ${groupInfo.setting?.lockViewMember ? "Tắt" : "Mở"} xem thành viên trong nhóm` +
        `\n- history: ${groupInfo.setting?.enableMsgHistory ? "Mở" : "Tắt"} cho phép thành viên mới đọc tin nhắn gần nhất` +
        `\n- joinappr: ${groupInfo.setting?.joinAppr ? "Mở" : "Tắt"} chế độ phê duyệt thành viên` +
        `\n- showkey: ${groupInfo.setting?.signAdminMsg ? "Mở" : "Tắt"} hiển thị key quản trị` +
        `\n\n[Cài đặt Chuỗi]:` +
        `\n- name <tên mới>: Đổi tên nhóm`
    };
    await sendMessageFromSQL(api, message, result, false, 60000);
    return;
  }

  const settingType = args[0].toLowerCase();
  const value = args.slice(1).join(" ");

  if (["name"].includes(settingType)) {
    if (!value) {
      await sendMessageStateQuote(api, message, `Vui lòng nhập giá trị cho cài đặt ${settingType}`, false, 60000);
      return;
    }

    try {
      switch (settingType) {
        case "name":
          await api.changeGroupName(threadId, value);
          await sendMessageStateQuote(api, message, `Tên nhóm đã được đổi thành ${value}`, true, 60000);
          break;
      }
      return;
    } catch (error) {
      console.error(`Lỗi khi thay đổi ${settingType}:`, error);
      await sendMessageStateQuote(api, message, `Không thể thay đổi ${settingType}: ${error.message}`, false, 60000);
      return;
    }
  }

  if (!value || !["on", "off", "0", "1"].includes(value.toLowerCase())) {
    await sendMessageStateQuote(api, message, `Vui lòng chọn on/off hoặc 1/0 để thay đổi cài đặt`, false, 60000);
    return;
  }

  const newValue = ["on", "1"].includes(value.toLowerCase()) ? 1 : 0;
  const currentSettings = groupInfo.setting || {};

  try {
    switch (settingType) {
      case "lockchat":
        currentSettings.lockSendMsg = newValue;
        const status = newValue === 1 ? "tắt" : "mở";
        await updateGroupSetting(api, message, threadId, currentSettings, `Đã ${status} chat cho tất cả thành viên!`);
        break;

      case "lockview":
        currentSettings.lockViewMember = newValue;
        const memberStatus = newValue === 1 ? "tắt" : "mở";
        await updateGroupSetting(api, message, threadId, currentSettings, `Đã ${memberStatus} xem thành viên trong nhóm!`);
        break;

      case "history":
        currentSettings.enableMsgHistory = newValue;
        const historyStatus = newValue === 1 ? "mở" : "tắt";
        await updateGroupSetting(api, message, threadId, currentSettings, `Đã ${historyStatus} cho phép thành viên mới đọc tin nhắn gần nhất!`);
        break;

      case "joinappr":
        currentSettings.joinAppr = newValue;
        const joinApprStatus = newValue === 1 ? "mở" : "tắt";
        await updateGroupSetting(api, message, threadId, currentSettings, `Đã ${joinApprStatus} chế độ phê duyệt thành viên!`);
        break;

      case "showkey":
        currentSettings.signAdminMsg = newValue;
        const showKeyStatus = newValue === 1 ? "mở" : "tắt";
        await updateGroupSetting(api, message, threadId, currentSettings, `Đã ${showKeyStatus} hiển thị key quản trị!`);
        break;

      default:
        await sendMessageStateQuote(api, message, `Loại cài đặt '${settingType}' Không hợp lệ!`, false, 60000);
        break;
    }
  } catch (error) {
    console.error("Lỗi khi thay đổi cài đặt nhóm:", error);
    await sendMessageStateQuote(api, message, `Không thể thay đổi cài đặt nhóm: ${error.message}`, false, 60000);
  }
}

async function updateGroupSetting(api, message, threadId, settings, successMessage) {
  await api.changeGroupSetting(threadId, settings);
  await sendMessageStateQuote(api, message, successMessage, true, 60000);
}

export async function handleMemberJoin(api, event) {
  // const threadId = event.threadId;
  // const updateMembers = event.data?.updateMembers || [];
  // const groupName = event.data?.groupName || "Nhóm";

  // if (!updateMembers.length) {
  //   return;
  // }

  // // Thử lấy bot ID từ api.getBotId()
  // let botId;
  // try {
  //   botId = await api.getBotId();
  //   if (!botId) {
  //     throw new Error("ID bot trả về là undefined hoặc null");
  //   }
  // } catch (error) {
  //   await api.sendMessage(
  //     {
  //       msg: `🚨 Cảnh báo: Không thể lấy ID bot từ API: ${error.message}. Tính năng chặn người dùng bị tạm vô hiệu hóa.`,
  //       ttl: 300000,
  //     },
  //     threadId,
  //     MessageType.GroupMessage
  //   );
  //   return; // Thoát hàm nếu không lấy được botId
  // }

  // for (const member of updateMembers) {
  //   const userId = String(member.id); // Chuẩn hóa ID thành chuỗi

  //   try {
  //     if (await isUserTagged(userId, threadId)) {
  //       let groupInfo;
  //       try {
  //         await new Promise(resolve => setTimeout(resolve, 1000));
  //         groupInfo = await api.getGroupInfo(threadId);
  //         if (!groupInfo || !groupInfo.gridInfoMap?.[threadId]) {
  //           await api.sendMessage(
  //             {
  //               msg: `🚨 Lỗi: Không thể lấy thông tin nhóm ${threadId}!`,
  //               ttl: 300000,
  //             },
  //             threadId,
  //             MessageType.GroupMessage
  //           );
  //           continue;
  //         }
  //       } catch (error) {
  //         await api.sendMessage(
  //           {
  //             msg: `🚨 Lỗi: Không thể lấy thông tin nhóm ${threadId}: ${error.message}`,
  //             ttl: 300000,
  //           },
  //           threadId,
  //           MessageType.GroupMessage
  //         );
  //         continue;
  //       }

  //       let userName = "Không xác định";
  //       try {
  //         const userInfo = await getUserInfoData(api, userId);
  //         userName = userInfo.name || userName;
  //       } catch (error) {
  //       }

  //       try {
  //         if (!botId) {
  //           await api.sendMessage(
  //             {
  //               msg: `🚨 Lỗi: ID bot không được cấu hình! Vui lòng liên hệ quản trị viên hệ thống.`,
  //               ttl: 300000,
  //             },
  //             threadId,
  //             MessageType.GroupMessage
  //           );
  //           continue;
  //         }
  //         if (!isAdmin(botId, threadId)) {
  //           await api.sendMessage(
  //             {
  //               msg: `🚨 Lỗi: Bot không có quyền chặn người dùng trong nhóm ${groupName}! Vui lòng thêm bot làm quản trị viên.`,
  //               ttl: 300000,
  //             },
  //             threadId,
  //             MessageType.GroupMessage
  //           );
  //           continue;
  //         }
  //       } catch (error) {
  //         await api.sendMessage(
  //           {
  //             msg: `🚨 Lỗi: Không thể xác định quyền của bot trong nhóm ${groupName}: ${error.message}`,
  //             ttl: 300000,
  //           },
  //           threadId,
  //           MessageType.GroupMessage
  //         );
  //         continue;
  //       }

  //       await new Promise(resolve => setTimeout(resolve, 200));

  //       try {
  //         const result = await api.blockUsers(threadId, [userId]);
  //         if (result.errorMembers && result.errorMembers.includes(userId)) {
  //           await api.sendMessage(
  //             {
  //               msg: `🚨 Lỗi khi chặn ${userName}: Không thể chặn! Error: ${JSON.stringify(result.errorMembers)}`,
  //               ttl: 300000,
  //             },
  //             threadId,
  //             MessageType.GroupMessage
  //           );
  //           continue;
  //         }

  //         await api.sendMessage(
  //           {
  //             msg: `🚨 ${userName} đã bị chặn do nằm trong danh sách taget!`,
  //             ttl: 300000,
  //           },
  //           threadId,
  //           MessageType.GroupMessage
  //         );
  //       } catch (error) {
  //         await api.sendMessage(
  //           {
  //             msg: `🚨 Lỗi khi chặn ${userName}: ${error.message}`,
  //             ttl: 300000,
  //           },
  //           threadId,
  //           MessageType.GroupMessage
  //         );
  //         continue;
  //       }
  //     }
  //   } catch (error) {
  //     await api.sendMessage(
  //       {
  //         msg: `🚨 Lỗi xử lý thành viên tham gia ${userId}: ${error.message}`,
  //         ttl: 300000,
  //       },
  //       threadId,
  //       MessageType.GroupMessage
  //     );
  //   }
  // }
}