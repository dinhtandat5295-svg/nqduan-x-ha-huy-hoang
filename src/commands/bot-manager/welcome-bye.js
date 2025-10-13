import { sendMessageStateQuote, sendMessageWarning } from "../../service-dqt/chat-zalo/chat-style/chat-style.js";
import { getGlobalPrefix } from "../../service-dqt/service.js";
import { removeMention } from "../../utils/format-util.js";

// Bật/tắt chức năng welcome/bye
export async function handleWelcomeBye(api, message, groupSettings) {
  const content = removeMention(message);
  const threadId = message.threadId;
  const prefix = getGlobalPrefix();

  const [command, option] = content.split(" ");
  let newStatus;

  if (option === "on") {
    newStatus = true;
  } else if (option === "off") {
    newStatus = false;
  } else if (!option) {
    newStatus = !groupSettings[threadId][command === `${prefix}welcome` ? "welcomeGroup" : "byeGroup"];
  } else {
    await sendMessageWarning(
      api,
      message,
      "Cú pháp Không hợp lệ. Vui lòng sử dụng '!welcome [on/off]' hoặc '!bye [on/off]'."
    );
    return false;
  }

  if (command === `${prefix}welcome`) {
    groupSettings[threadId].welcomeGroup = newStatus;
  } else if (command === `${prefix}bye`) {
    groupSettings[threadId].byeGroup = newStatus;
  }

  const status = newStatus ? "bật" : "tắt";
  const feature = command === `${prefix}welcome` ? "chào mừng thành viên mới" : "tạm biệt thành viên rời nhóm";
  await sendMessageStateQuote(api, message, `Đã ${status} chức năng ${feature}!`, newStatus, 300000);
  return true;
}

// Bật/tắt chức năng auto approve
export async function handleApprove(api, message, groupSettings) {
  const content = removeMention(message);
  const threadId = message.threadId;

  const [command, option] = content.split(" ");
  let newStatus;

  if (option === "on") {
    newStatus = true;
  } else if (option === "off") {
    newStatus = false;
  } else if (!option) {
    newStatus = !groupSettings[threadId].memberApprove;
  } else {
    await sendMessageWarning(
      api,
      message,
      "Cú pháp Không hợp lệ. Vui lòng sử dụng '!approve [on/off]'."
    );
    return false;
  }

  groupSettings[threadId].memberApprove = newStatus;

  const status = newStatus ? "bật" : "tắt";
  await sendMessageStateQuote(api, message, `Đã ${status} chức năng tự động phê duyệt thành viên mới!`, newStatus, 300000);
  if (newStatus) {
    await api.handleGroupPendingMembers(threadId, true);
  }
  return true;
}

// Gửi tin khi thành viên bị kick
export async function handleKickBye(api, event, groupSettings) {
  const threadId = event.threadId;

  if (!groupSettings[threadId]?.byeGroup) return;

  const kickedUser = event.kickedUserName || "Thành viên";
  const kicker = event.kickerName || "Quản trị viên";

  const message = `👋 ${kickedUser} đã bị ${kicker} mời rời khỏi nhóm. Chúc may mắn nhé!`;

  try {
    await api.sendMessage(message, threadId);
  } catch (err) {
    console.error("Lỗi gửi tin nhắn kickBye:", err);
  }
}

// Trình xử lý sự kiện nhóm (gộp)
export async function groupEventHandler(api, event, groupSettings) {
  const threadId = event.threadId;

  // Nếu chưa có config thì tạo mặc định
  if (!groupSettings[threadId]) {
    groupSettings[threadId] = {
      welcomeGroup: true,
      byeGroup: true,
      memberApprove: false
    };
  }

  try {
    switch (event.type) {
      case "member_join": {
        if (groupSettings[threadId].welcomeGroup) {
          const newMember = event.joinedUserName || "Thành viên mới";
          const msg = `🎉 Thằng oắc con ${newMember} đã tham gia nhóm!`;
          await api.sendMessage(msg, threadId);
        }
        break;
      }

      case "member_leave": {
        if (groupSettings[threadId].byeGroup) {
          const leftMember = event.leftUserName || "Thành viên";
          const msg = `👋 Thằng Oắc con ${leftMember} đã rời khỏi nhóm. Hẹn gặp lại sau!`;
          await api.sendMessage(msg, threadId);
        }
        break;
      }

      case "member_kicked": {
        await handleKickBye(api, event, groupSettings);
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error("Lỗi xử lý sự kiện nhóm:", err);
  }
}
