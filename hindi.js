// Hindi support: Roman Hinglish to Devanagari, and the speech-sound (phoneme) step used by Piper voices.
import { vget } from "./vault.js?v=7";

/* ---------- Roman Hinglish to Devanagari ---------- */
const DICT = {
  hai: "है", hain: "हैं", nahi: "नहीं", nahin: "नहीं", kya: "क्या", kyun: "क्यों", kyu: "क्यों", kyunki: "क्योंकि", kaise: "कैसे", kaisa: "कैसा", kaisi: "कैसी",
  mein: "में", main: "मैं", mai: "मैं", aur: "और", ka: "का", ki: "की", ke: "के", ko: "को", se: "से", par: "पर", pe: "पे", bhai: "भाई", yaar: "यार",
  bahut: "बहुत", bohot: "बहुत", accha: "अच्छा", acha: "अच्छा", achha: "अच्छा", theek: "ठीक", thik: "ठीक", tum: "तुम", tu: "तू", aap: "आप", hum: "हम", ham: "हम",
  mera: "मेरा", meri: "मेरी", mere: "मेरे", tera: "तेरा", teri: "तेरी", tumhara: "तुम्हारा", tumhari: "तुम्हारी", tumhare: "तुम्हारे", hamara: "हमारा", hamari: "हमारी",
  yeh: "यह", ye: "ये", yah: "यह", woh: "वो", wo: "वो", vo: "वो", is: "इस", us: "उस", iss: "इस", uss: "उस", jo: "जो", ji: "जी", haan: "हाँ", ha: "हाँ", na: "ना",
  ab: "अब", abhi: "अभी", tab: "तब", jab: "जब", kab: "कब", kahan: "कहाँ", yahan: "यहाँ", wahan: "वहाँ", jahan: "जहाँ", kaun: "कौन", kaunsa: "कौनसा", kitna: "कितना", kitni: "कितनी",
  kuch: "कुछ", koi: "कोई", sab: "सब", sabhi: "सभी", phir: "फिर", fir: "फिर", lekin: "लेकिन", magar: "मगर", agar: "अगर", toh: "तो", to: "तो", bhi: "भी", hi: "ही",
  tha: "था", thi: "थी", the: "थे", hoga: "होगा", hogi: "होगी", honge: "होंगे", hota: "होता", hoti: "होती", hote: "होते", raha: "रहा", rahi: "रही", rahe: "रहे",
  gaya: "गया", gayi: "गई", gaye: "गए", kiya: "किया", kar: "कर", karna: "करना", karo: "करो", karke: "करके", liye: "लिए", lie: "लिए", wala: "वाला", wali: "वाली", wale: "वाले",
  zindagi: "ज़िंदगी", duniya: "दुनिया", paisa: "पैसा", paise: "पैसे", log: "लोग", logon: "लोगों", dost: "दोस्त", dil: "दिल", pyaar: "प्यार", pyar: "प्यार", sach: "सच", jhooth: "झूठ",
  kaam: "काम", baat: "बात", waqt: "वक़्त", samay: "समय", ek: "एक", do: "दो", teen: "तीन", char: "चार", paanch: "पाँच", matlab: "मतलब", sirf: "सिर्फ़", bas: "बस",
  zabardast: "ज़बरदस्त", chalo: "चलो", dekho: "देखो", suno: "सुनो", samajh: "समझ", jaise: "जैसे", aise: "ऐसे", waise: "वैसे", isliye: "इसलिए", aaj: "आज", kal: "कल",
  success: "सक्सेस", video: "वीडियो", videos: "वीडियोज़", channel: "चैनल", subscribe: "सब्सक्राइब", like: "लाइक", share: "शेयर", comment: "कमेंट", motivation: "मोटिवेशन", business: "बिज़नेस", mobile: "मोबाइल", phone: "फ़ोन", time: "टाइम", life: "लाइफ़", love: "लव", friend: "फ्रेंड", friends: "फ्रेंड्स", school: "स्कूल", office: "ऑफ़िस", problem: "प्रॉब्लम", hello: "हैलो", ok: "ओके", please: "प्लीज़", sorry: "सॉरी", thanks: "थैंक्स", live: "लाइव", free: "फ़्री", online: "ऑनलाइन", padhna: "पढ़ना", padhai: "पढ़ाई", padta: "पड़ता", padti: "पड़ती", pade: "पड़े", kharab: "ख़राब", mushkil: "मुश्किल", aasaan: "आसान", asan: "आसान", insaan: "इंसान", manzil: "मंज़िल", rasta: "रास्ता", raasta: "रास्ता", naam: "नाम", kamaya: "कमाया", nibhana: "निभाना",
  ghar: "घर", sapna: "सपना", mehnat: "मेहनत", safal: "सफल", safalta: "सफलता", sabse: "सबसे", sath: "साथ", saath: "साथ", wapas: "वापस", dobara: "दोबारा", pehle: "पहले", baad: "बाद",
};
const DG = [["chh", "छ"], ["cch", "च्छ"], ["ksh", "क्ष"], ["kh", "ख"], ["gh", "घ"], ["ch", "च"], ["jh", "झ"], ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"], ["sh", "श"], ["gy", "ज्ञ"]];
const CS = { k: "क", g: "ग", c: "क", j: "ज", t: "त", d: "द", n: "न", p: "प", b: "ब", m: "म", y: "य", r: "र", l: "ल", v: "व", w: "व", s: "स", h: "ह", f: "फ़", z: "ज़", q: "क़", x: "क्स" };
const VD = ["aa", "ee", "ii", "oo", "uu", "ai", "au", "ei"];
const VM = { aa: "ा", ee: "ी", ii: "ी", oo: "ू", uu: "ू", ai: "ै", au: "ौ", ei: "े", a: "", i: "ि", u: "ु", e: "े", o: "ो" };
const VI = { aa: "आ", ee: "ई", ii: "ई", oo: "ऊ", uu: "ऊ", ai: "ऐ", au: "औ", ei: "ए", a: "अ", i: "इ", u: "उ", e: "ए", o: "ओ" };
const STOP = new Set(["k", "kh", "g", "gh", "ch", "chh", "j", "jh", "t", "th", "d", "dh", "p", "ph", "b", "bh", "s", "sh", "z"]);

function word(w) {
  const s = w.toLowerCase(); if (DICT[s]) return DICT[s];
  const T = []; let i = 0;
  while (i < s.length) {
    const dg = DG.find(([k]) => s.startsWith(k, i));
    if (dg) { T.push({ c: 1, k: dg[0], d: dg[1] }); i += dg[0].length; continue; }
    if (CS[s[i]]) { T.push({ c: 1, k: s[i], d: CS[s[i]] }); i++; continue; }
    const v = VD.find((k) => s.startsWith(k, i)) || (VM[s[i]] !== undefined ? s[i] : null);
    if (v) { T.push({ v }); i += v.length; continue; }
    T.push({ x: s[i] }); i++;
  }
  // "c" is soft before e and i
  T.forEach((t, j) => { if (t.k === "c" && T[j + 1]?.v && /^[ei]/.test(T[j + 1].v)) t.d = "स"; });
  // final nasal vowels: hain, mein, hoon
  const L = T.length; let tail = "";
  if (L >= 2 && T[L - 1].k === "n" && T[L - 2].v && ["ai", "ei", "oo"].includes(T[L - 2].v)) { tail = { ai: "ैं", ei: "ें", oo: "ूँ" }[T[L - 2].v]; T.length = L - 2; if (T.length && T[T.length - 1].v === undefined) {} }
  let out = "", prev = null;
  T.forEach((t, j) => {
    const nx = T[j + 1], last = j === T.length - 1 && !tail;
    if (t.c) {
      // n before any stop, m before p or b: anusvara after a vowel
      if (prev?.v && (t.k === "n" && nx?.c && STOP.has(nx.k) || t.k === "m" && nx?.c && ["p", "ph", "b", "bh"].includes(nx.k))) { out += "ं"; prev = { m: 1 }; return; }
      if (prev?.c && (prev.k === t.k || prev.k === "s" || prev.k === "sh" || t.k === "y" || t.k === "r" || t.k === "h")) out += "्";
      out += t.d; prev = t; return;
    }
    if (t.v) {
      if (prev?.c) out += last && t.v === "a" ? "ा" : last && t.v === "i" ? "ी" : last && t.v === "u" ? "ू" : VM[t.v];
      else out += prev?.v && t.v === "a" ? "आ" : prev?.v && last && t.v === "i" ? "ई" : VI[t.v];
      prev = t; return;
    }
    out += t.x; prev = { x: 1 };
  });
  return out + tail;
}
export const toDevanagari = (text) => text.replace(/[A-Za-z]+/g, word);
export const hasLatin = (text) => /[A-Za-z]/.test(text);

/* ---------- Phonemizer runtime (runs on the main thread, loaded from the on-device vault) ---------- */
let factory = null; const urls = {};
const blobUrl = async (k, type) => urls[k] ??= URL.createObjectURL(new Blob([await vget("piper/rt." + k)], { type }));
async function getFactory() {
  if (factory) return factory;
  if (!(await vget("piper/rt.js"))) throw new Error("The Hindi runtime is not installed. Download a Hindi voice first.");
  const src = await blobUrl("js", "text/javascript");
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("The Hindi runtime could not load.")); document.head.appendChild(s); });
  if (!window.createPiperPhonemize) throw new Error("The Hindi runtime is damaged. Delete it and download again.");
  return factory = window.createPiperPhonemize;
}
export const warmPhonemizer = async () => { await getFactory(); await blobUrl("wasm", "application/wasm"); await blobUrl("data", "application/octet-stream"); };
// One call for the whole script. Returns one list of sound ids per sentence.
export async function phonemize(texts, lang = "hi", key = "phoneme_ids") {
  const make = await getFactory(), wasm = await blobUrl("wasm", "application/wasm"), data = await blobUrl("data", "application/octet-stream"), lines = [];
  await new Promise((ok, no) => {
    make({ print: (s) => { try { lines.push(JSON.parse(s)[key]); } catch {} }, printErr: () => {}, locateFile: (u) => u.endsWith(".wasm") ? wasm : u.endsWith(".data") ? data : u })
      .then((m) => { try { m.callMain(["-l", lang, "--input", JSON.stringify(texts.map((text) => ({ text }))), "--espeak_data", "/espeak-ng-data"]); } catch {} ok(); }, no);
  });
  if (!lines.length) throw new Error("The text could not be converted to speech sounds.");
  return lines;
}
