const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const ADMIN_ID = "7321386746";

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function telegram(method, data) {
  const response = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.description || "Telegram API error");
  }

  return result;
}

async function sendMessage(chatId, text, extra = {}) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...extra,
  });
}

async function handleUpdate(update) {
  // استقبال الضغط على زر إرسال شكوى
  if (update.callback_query) {
    const callback = update.callback_query;
    const chatId = callback.message?.chat?.id;
    const user = callback.from;

    await telegram("answerCallbackQuery", {
      callback_query_id: callback.id,
    });

    if (callback.data === "new_complaint") {
      if (callback.message?.chat?.type !== "private") return;

      await sendMessage(
        chatId,
        "اكتب شكواك في رسالة واحدة، وسيتم إرسالها مباشرة إلى فريق SHARKS.\n\nللإلغاء اضغط /cancel",
        {
          reply_markup: {
            force_reply: true,
            input_field_placeholder: "اكتب تفاصيل الشكوى هنا...",
          },
        }
      );
    }

    return;
  }

  const message = update.message;
  if (!message || !message.from || !message.chat) return;

  const chatId = message.chat.id;
  const user = message.from;
  const text = (message.text || "").trim();

  // البوت مخصص للمحادثات الشخصية
  if (message.chat.type !== "private") return;

  if (text === "/start") {
    await sendMessage(
      chatId,
      "أهلاً بك في SHARKS Support.\n\nنحن هنا لمساعدتك. يمكنك إرسال شكوى أو الإبلاغ عن مشكلة تخص SHARKS.",
      {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "إرسال شكوى",
                callback_data: "new_complaint",
              },
            ],
          ],
        },
      }
    );
    return;
  }

  if (text === "/cancel") {
    await sendMessage(chatId, "تم إلغاء العملية.");
    return;
  }

  // التحقق من أن الرسالة رد على طلب كتابة الشكوى
  const reply = message.reply_to_message;
  const isComplaintReply =
    reply &&
    reply.from?.is_bot &&
    reply.text?.startsWith("اكتب شكواك في رسالة واحدة");

  if (!isComplaintReply) {
    await sendMessage(
      chatId,
      "لإرسال شكوى، اضغط على زر «إرسال شكوى» أولاً.",
      {
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "إرسال شكوى",
                callback_data: "new_complaint",
              },
            ],
          ],
        },
      }
    );
    return;
  }

  if (!text || text.length < 5) {
    await sendMessage(chatId, "اكتب تفاصيل أوضح للشكوى، ثم أرسلها ردًا على رسالة البوت.");
    return;
  }

  if (text.length > 3500) {
    await sendMessage(chatId, "الشكوى طويلة جدًا. اختصرها إلى 3500 حرف كحد أقصى.");
    return;
  }

  const username = user.username
    ? `@${user.username}`
    : "لا يوجد Username";

  const complaint =
    "شكوى جديدة - SHARKS\n\n" +
    `الاسم: ${user.first_name || "غير معروف"}\n` +
    `Username: ${username}\n` +
    `User ID: ${user.id}\n\n` +
    "تفاصيل الشكوى:\n" +
    text;

  // إرسال الشكوى إلى حساب الإدارة
  await sendMessage(ADMIN_ID, complaint);

  // تأكيد الاستلام للمستخدم
  await sendMessage(
    chatId,
    "تم إرسال شكواك بنجاح إلى إدارة SHARKS.\n\nشكرًا لمساعدتنا في تحسين الخدمة."
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  if (!BOT_TOKEN || !WEBHOOK_SECRET) {
    return res.status(500).send("Missing environment variables");
  }

  const receivedSecret = req.headers["x-telegram-bot-api-secret-token"];

  if (receivedSecret !== WEBHOOK_SECRET) {
    return res.status(401).send("Unauthorized");
  }

  try {
    await handleUpdate(req.body);
    return res.status(200).send("OK");
  } catch (error) {
    console.error("Webhook error:", error);
    return res.status(500).send("Internal Server Error");
  }
}
