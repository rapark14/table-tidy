import { messagesToPrune, cardsToTrim, staleCombats, chunks } from "./logic.mjs";

const ID = "table-tidy";
const BIG = 200;          // a prune this large asks the GM once per world first
const CHUNK = 100;        // messages deleted per request
const get = key => game.settings.get(ID, key);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Only one GM does the deleting: the active GM Foundry picks. */
const leadGM = () => game.users.activeGM?.isSelf ?? false;

Hooks.once("init", () => {
  game.settings.register(ID, "prune", {
    name: "Prune chat during play", scope: "world", config: true, type: Boolean, default: true,
    hint: "Deletes the oldest chat messages as new ones arrive, so the world keeps only the latest ones. Deleted messages are gone for good."
  });
  game.settings.register(ID, "keep", {
    name: "Messages to keep", scope: "world", config: true, type: Number, default: 100,
    range: { min: 25, max: 1000, step: 25 },
    hint: "Pruning starts once the chat is 20 messages over this, then trims back to it."
  });
  game.settings.register(ID, "combats", {
    name: "Clear orphaned combats", scope: "world", config: true, type: Boolean, default: true,
    hint: "Removes combats whose scene was deleted, and combats that never started and have nobody in them. Ending a combat already removes it."
  });
  game.settings.register(ID, "sidebarCap", {
    name: "Chat cards drawn in the sidebar", scope: "client", config: true, type: Number, default: 50,
    range: { min: 0, max: 200, step: 10 }, requiresReload: true,
    hint: "Older cards drop out of the sidebar as new ones arrive, and load again when you scroll up. 0 turns this off."
  });
  game.settings.register(ID, "bigPruneOK", { scope: "world", config: false, type: Boolean, default: false });

  const cap = game.settings.get(ID, "sidebarCap");
  if (cap > 0) CONFIG.ChatMessage.batchSize = cap;
});

/* ---------------- Chat pruning (lead GM) ---------------- */

let pruning = false, pausedThisLoad = false;

async function prune() {
  if (pruning || pausedThisLoad || !leadGM() || !get("prune")) return;
  const ids = messagesToPrune(game.messages.contents.map(m => ({ id: m.id, timestamp: m.timestamp })), get("keep"));
  if (!ids.length) return;
  pruning = true;
  try {
    if (ids.length > BIG && !get("bigPruneOK")) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Table Tidy" },
        content: `<p>This world has <b>${game.messages.size}</b> chat messages. Table Tidy keeps the latest <b>${get("keep")}</b> and will permanently delete the <b>${ids.length}</b> older ones now, a few at a time, so play can carry on.</p>`,
        yes: { label: "Delete them" }, no: { label: "Not now" }, rejectClose: false
      });
      if (!ok) { pausedThisLoad = true; ui.notifications.info("Table Tidy: chat pruning is paused until you reload."); return; }
      await game.settings.set(ID, "bigPruneOK", true);
    }
    let done = 0;
    for (const batch of chunks(ids, CHUNK)) {
      const live = batch.filter(id => game.messages.has(id));
      if (live.length) await ChatMessage.implementation.deleteDocuments(live);
      done += live.length;
      if (ids.length > CHUNK) await sleep(400);
    }
    if (done > BIG) ui.notifications.info(`Table Tidy: deleted ${done} old chat messages.`);
  } catch (err) {
    console.error(`${ID} | chat prune failed`, err);
  } finally {
    pruning = false;
  }
}
const pruneSoon = foundry.utils.debounce(prune, 3000);

/* ---------------- Sidebar cap (every client) ---------------- */

function atBottom(scroll) {
  return scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 60;
}

function trimSidebar() {
  const cap = get("sidebarCap");
  if (!(cap > 0) || !ui.chat?.rendered) return;
  const scroll = ui.chat.element.querySelector(".chat-scroll");
  if (!scroll || !atBottom(scroll)) return;   // reading back through the log: leave it alone
  const ids = [...ui.chat.element.querySelectorAll(".chat-log > li.message")].map(li => li.dataset.messageId);
  // Removes the card from the sidebar only (not the message); Foundry re-draws it when you scroll up.
  for (const id of cardsToTrim(ids, cap)) ui.chat.deleteMessage(id);
}
const trimSoon = foundry.utils.debounce(trimSidebar, 800);

/* ---------------- Orphaned combats (lead GM) ---------------- */

async function clearCombats() {
  if (!leadGM() || !get("combats")) return;
  const scenes = new Set(game.scenes.map(s => s.id));
  const ids = staleCombats(game.combats.map(c => ({
    id: c.id, scene: c._source.scene ?? null, started: c.started, combatants: c.combatants.size,
    active: c.active || c === game.combat
  })), scenes);
  if (ids.length) {
    await Combat.implementation.deleteDocuments(ids).catch(err => console.error(`${ID} | combat clean-up failed`, err));
    console.log(`${ID} | removed ${ids.length} orphaned combat(s)`);
  }
}

/* ---------------- Wiring ---------------- */

Hooks.once("ready", () => {
  pruneSoon();
  clearCombats();
  trimSoon();
});
Hooks.on("createChatMessage", () => { pruneSoon(); trimSoon(); });
Hooks.on("deleteScene", () => clearCombats());
Hooks.on("updateSetting", s => { if (s.key === `${ID}.keep` || s.key === `${ID}.prune`) pruneSoon(); });
