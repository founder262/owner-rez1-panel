// Notification sound + voice hook for new bookings
// Uses Web Audio API for chime + SpeechSynthesis for voice announcement (English / Tamil)
import { useCallback } from "react";

const NOTIFICATION_SOUND_KEY = "rez1-notification-sound";
const NOTIFICATION_VOICE_LANG_KEY = "rez1-owner-notif-voice-lang";

export type NotificationVoiceLang = "en" | "ta";

export const getNotificationSoundEnabled = (): boolean => {
  const stored = localStorage.getItem(NOTIFICATION_SOUND_KEY);
  return stored === null ? true : stored === "true";
};

export const setNotificationSoundEnabled = (enabled: boolean) => {
  localStorage.setItem(NOTIFICATION_SOUND_KEY, String(enabled));
};

export const getNotificationVoiceLang = (): NotificationVoiceLang => {
  const stored = localStorage.getItem(NOTIFICATION_VOICE_LANG_KEY);
  return stored === "ta" ? "ta" : "en";
};

export const setNotificationVoiceLang = (lang: NotificationVoiceLang) => {
  localStorage.setItem(NOTIFICATION_VOICE_LANG_KEY, lang);
};

// Keep reference to active utterance to prevent Chromium garbage-collection bug
let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

const loadVoices = () => {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const list = speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
};

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  speechSynthesis.addEventListener("voiceschanged", loadVoices);
}

let audioCtx: AudioContext | null = null;
const getAudioContext = () => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioCtx;
};

export const primeAudioContext = () => {
  try {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    loadVoices();
  } catch (_) {}
};

const playChime = async () => {
  try {
    const audioContext = getAudioContext();
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const playTone = (freq: number, startTime: number, duration: number) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(freq, startTime);
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.25, startTime + 0.04);
      gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    };

    const now = audioContext.currentTime;
    playTone(587.33, now, 0.2);
    playTone(880.0, now + 0.14, 0.28);
  } catch (e) {
    console.warn("Chime failed:", e);
  }
};

const formatTimeForTamil = (slotTime: string): string => {
  if (!slotTime) return "";
  const match = slotTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return slotTime;
  const h = parseInt(match[1], 10);
  const m = match[2];
  const ap = match[3].toUpperCase();
  let period = "காலை";
  if (ap === "PM") {
    if (h === 12 || h < 4) period = "மதியம்";
    else if (h < 7) period = "மாலை";
    else period = "இரவு";
  }
  return `${period} ${h}:${m}`;
};

const pickVoice = (lang: NotificationVoiceLang): SpeechSynthesisVoice | undefined => {
  loadVoices();
  const voices = cachedVoices;

  if (lang === "ta") {
    const preferredTamil = ["Google தமிழ்", "Microsoft Pallavi", "Microsoft Valluvar"];
    const exact = voices.find((v) => preferredTamil.some((n) => v.name.includes(n)));
    if (exact) return exact;
    return voices.find(
      (v) => v.lang.toLowerCase().startsWith("ta") || v.name.toLowerCase().includes("tamil")
    );
  }

  const preferredNames = [
    "Google US English",
    "Microsoft Ravi",
    "Microsoft Heera",
    "Microsoft David",
    "Microsoft Mark",
    "Google UK English Female",
    "Samantha",
  ];

  return (
    voices.find((v) => preferredNames.some((pv) => v.name.includes(pv))) ||
    voices.find((v) => v.lang.startsWith("en-IN")) ||
    voices.find((v) => v.lang.startsWith("en"))
  );
};

const speakSlotTime = (slotTime: string, service?: string) => {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    console.warn("SpeechSynthesis not supported in this browser");
    return;
  }

  if (speechSynthesis.speaking || speechSynthesis.pending) {
    speechSynthesis.cancel();
  }
  if (speechSynthesis.paused) {
    speechSynthesis.resume();
  }

  const runSpeak = () => {
    loadVoices();
    const lang = getNotificationVoiceLang();
    const voice = pickVoice(lang);
    const tamilTime = formatTimeForTamil(slotTime);

    const text =
      lang === "ta"
        ? `புதிய முன்பதிவு வந்துள்ளது. நேரம் ${tamilTime}`
        : service
          ? `New booking for ${service} at ${slotTime}`
          : `New booking at ${slotTime}`;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === "ta" ? "ta-IN" : "en-IN";
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1;

    if (voice) {
      utterance.voice = voice;
    }

    activeUtterance = utterance;
    utterance.onend = () => {
      if (activeUtterance === utterance) activeUtterance = null;
    };
    utterance.onerror = (e) => {
      console.warn("Speech synthesis error:", e);
      if (activeUtterance === utterance) activeUtterance = null;
    };

    if (speechSynthesis.paused) {
      speechSynthesis.resume();
    }
    speechSynthesis.speak(utterance);
  };

  setTimeout(runSpeak, 350);
};

export const useNotificationSound = () => {
  const playBookingSound = useCallback(async (slotTime?: string, service?: string, force = false) => {
    if (!force && !getNotificationSoundEnabled()) return;

    await playChime();
    if (slotTime) {
      speakSlotTime(slotTime, service);
    }
  }, []);

  return { playBookingSound };
};
