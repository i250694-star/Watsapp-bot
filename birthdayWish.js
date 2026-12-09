const fs = require('fs');
const path = require('path');

// ─── CONFIG ──────────────────────────────────────────────────────────────────
// 1. Run /groupid in your friends group (the bot DMs you the JID)
//    and paste the @g.us JID below before pushing for tonight's 12:00 AM wish.
const REAL_GROUP_JID = '';

// 2. Abdur Rehman's WhatsApp number (country code + number, no '+' or spaces),
//    e.g. '923001234567'. Leave empty if you don't want to tag a specific number yet.
const FRIEND_NUMBER = '';

// 3. Explicit +05:00 timestamp so Microsoft Azure (UTC) fires at exact local midnight.
const COUNTDOWN_START_MS = new Date('2026-12-09T23:59:55+05:00').getTime();

// 4. Media files in the repo root.
const IMAGE_PATH = path.join(__dirname, 'birthday.jpg');
const STICKER_PATH = path.join(__dirname, 'popper.webp');

// ─────────────────────────────────────────────────────────────────────────────

let scheduled = false;
let completed = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildFriendJid(friendNumber = FRIEND_NUMBER) {
  const clean = String(friendNumber || '').replace(/\D/g, '');
  return clean ? `${clean}@s.whatsapp.net` : null;
}

/**
 * Runs the 5-second live-edited countdown, bursts an animated party-popper
 * confetti sticker, sends the birthday poster + wish (silently mentioning all
 * group members), reacts to it, and drops a hype closer.
 */
async function sendBirthdaySequence(sock, groupJid, options = {}) {
  const { isTest = false, overrideFriendJid = null } = options;
  const friendJid = overrideFriendJid || buildFriendJid();
  const friendTagNumber = friendJid ? friendJid.split('@')[0] : null;

  // 1. Live 5-second countdown (edits the same message in-place)
  const countdownMsg = await sock.sendMessage(groupJid, {
    text: '⏳ *5...*',
  });

  for (const step of ['⏳ *4...*', '⏳ *3...*', '⏳ *2...*', '⏳ *1...*']) {
    await sleep(1000);
    await sock.sendMessage(groupJid, {
      text: step,
      edit: countdownMsg.key,
    });
  }

  // 2. Explosion flash + Boom reveal
  await sleep(900);
  await sock.sendMessage(groupJid, {
    text: '💥',
    edit: countdownMsg.key,
  });

  await sleep(350);
  await sock.sendMessage(groupJid, {
    text: isTest
      ? '🎉🎊💥 *BOOM! SURPRISE!* 💥🎊🎉'
      : '🎉🎊💥 *BOOM! IT’S 12:00 AM!* 💥🎊🎉',
    edit: countdownMsg.key,
  });

  // 3. Animated party-popper confetti burst sticker
  if (fs.existsSync(STICKER_PATH)) {
    await sock.sendMessage(groupJid, {
      sticker: fs.readFileSync(STICKER_PATH),
    });
  }

  await sleep(700);

  // 4. Collect all group members so everyone gets notified silently
  let mentions = friendJid ? [friendJid] : [];
  try {
    const meta = await sock.groupMetadata(groupJid);
    const participantJids = meta.participants.map((p) => p.id);
    mentions = Array.from(new Set([...(friendJid ? [friendJid] : []), ...participantJids]));
  } catch (err) {
    console.warn('[Birthday] Could not fetch group metadata:', err.message);
  }

  // 5. Send the birthday poster + personalized message
  const tagLine = friendTagNumber ? `@${friendTagNumber}\n\n` : '\n';
  const wishText =
    `👑🔥 *HAPPY BIRTHDAY ABDUR REHMAN!* 🔥👑\n` +
    tagLine +
    `To the *best CR* and a true brother — thank you for always having everyone's back, handling all the class updates and chaos with patience, and somehow keeping the whole class together! 🙌\n\n` +
    `Honestly, class life wouldn't be the same without you stepping up every single time. Wishing you a year packed with big wins, top grades, good health, peace of mind, and endless happiness. Have an unforgettable birthday, legend! 🎂✨`;

  let posterMsg = null;
  if (fs.existsSync(IMAGE_PATH)) {
    posterMsg = await sock.sendMessage(groupJid, {
      image: fs.readFileSync(IMAGE_PATH),
      caption: wishText,
      mentions,
    });
  } else {
    posterMsg = await sock.sendMessage(groupJid, {
      text: wishText,
      mentions,
    });
  }

  // 6. Bot reacts to the poster
  if (posterMsg?.key) {
    await sleep(500);
    await sock.sendMessage(groupJid, {
      react: { text: '🥳', key: posterMsg.key },
    });
  }
}

/**
 * Schedules the 11:59:55 PM (+05:00) countdown for the real friends group.
 * Safe across Baileys reconnects: schedules once and never double-sends.
 */
function scheduleBirthdayWish(getSock) {
  if (scheduled || completed) return;
  if (!REAL_GROUP_JID || !REAL_GROUP_JID.endsWith('@g.us')) {
    console.log('[Birthday] REAL_GROUP_JID not set yet — midnight auto-send is paused (use /testbday to test).');
    return;
  }

  const delay = COUNTDOWN_START_MS - Date.now();
  if (delay < -60_000) {
    console.log('[Birthday] Midnight target already passed.');
    return;
  }

  scheduled = true;
  console.log(`[Birthday] Scheduled for Abdur Rehman in ${Math.max(0, Math.round(delay / 1000))}s`);

  setTimeout(async () => {
    if (completed) return;
    const sock = getSock();
    if (!sock) {
      console.error('[Birthday] No active WhatsApp socket at countdown time.');
      return;
    }

    try {
      await sendBirthdaySequence(sock, REAL_GROUP_JID, { isTest: false });
      completed = true;
      console.log('[Birthday] Sent Abdur Rehman birthday surprise!');
    } catch (err) {
      console.error('[Birthday] Failed to send birthday sequence:', err);
    }
  }, Math.max(0, delay));
}

module.exports = {
  sendBirthdaySequence,
  scheduleBirthdayWish,
};
