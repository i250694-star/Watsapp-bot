const fs = require('fs');
const path = require('path');

// ─── CONFIG ──────────────────────────────────────────────────────────────────
// 1. Run /groupid in your friends group (owner-only; the bot DMs you the JID)
//    and paste the @g.us JID below before pushing for tonight's 12:00 AM wish.
const REAL_GROUP_JID = '';

// 2. Abdur Rehman's WhatsApp number (country code + number, no '+' or spaces),
//    e.g. '923001234567'. Leave empty if you don't want to tag a specific number yet.
const FRIEND_NUMBER = '';

// 3. Explicit +05:00 timestamp so Microsoft Azure (UTC) fires at exact local midnight.
const COUNTDOWN_START_MS = new Date('2026-12-09T23:59:55+05:00').getTime();

// 4. Image to send with the wish (replace birthday.jpg with his real pic later).
const IMAGE_PATH = path.join(__dirname, 'birthday.jpg');

// ─────────────────────────────────────────────────────────────────────────────

let scheduled = false;
let completed = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildFriendJid(friendNumber = FRIEND_NUMBER) {
  const clean = String(friendNumber || '').replace(/\D/g, '');
  return clean ? `${clean}@s.whatsapp.net` : null;
}

/**
 * Runs the 5-second live-edited countdown and sends the birthday poster + wish
 * while silently mentioning all group members.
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

  await sleep(1000);

  await sock.sendMessage(groupJid, {
    text: isTest ? '🎉 *SURPRISE! (TEST)* 🎉' : '🎉 *IT’S 12:00 AM!* 🎉',
    edit: countdownMsg.key,
  });

  // 2. Collect all group members so everyone gets notified silently
  let mentions = friendJid ? [friendJid] : [];
  try {
    const meta = await sock.groupMetadata(groupJid);
    const participantJids = meta.participants.map((p) => p.id);
    mentions = Array.from(new Set([...(friendJid ? [friendJid] : []), ...participantJids]));
  } catch (err) {
    console.warn('[Birthday] Could not fetch group metadata:', err.message);
  }

  // 3. Build the birthday message
  const tagLine = friendTagNumber ? `@${friendTagNumber}\n\n` : '\n';
  const wishText =
    `👑🔥 *HAPPY BIRTHDAY ABDUR REHMAN!* 🔥👑\n` +
    tagLine +
    `Another year older, still the same legend. 🙌\n` +
    `Wishing you a year full of big wins, good health, peace of mind, and non-stop success. ` +
    `Glad to have you in the squad, brother — have an unforgettable day! 🎂✨`;

  if (fs.existsSync(IMAGE_PATH)) {
    await sock.sendMessage(groupJid, {
      image: fs.readFileSync(IMAGE_PATH),
      caption: wishText,
      mentions,
    });
  } else {
    await sock.sendMessage(groupJid, {
      text: wishText,
      mentions,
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
