// Notification sound + native Indian female voice hook for new bookings
// Uses Web Audio API for chime + pre-rendered natural Tamil (PallaviNeural) / English (NeerjaNeural) MP3 audio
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
      gainNode.gain.linearRampToValueAtTime(0.22, startTime + 0.04);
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

let activeAudio: HTMLAudioElement | null = null;

const playVoiceClip = (lang: NotificationVoiceLang) => {
  try {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }

    const src = lang === "ta" ? "/audio/new-booking-ta.mp3?v=2" : "/audio/new-booking-en.mp3?v=2";
    const audio = new Audio(src);
    audio.volume = 1.0;
    audio.load();
    activeAudio = audio;
    audio.play().catch((err) => {
      console.warn("Audio clip playback blocked or failed:", err);
    });
  } catch (e) {
    console.warn("Voice playback error:", e);
  }
};

export const useNotificationSound = () => {
  const playBookingSound = useCallback(async (slotTime?: string, _service?: string, force = false) => {
    if (!force && !getNotificationSoundEnabled()) return;

    await playChime();
    if (slotTime || force) {
      const lang = getNotificationVoiceLang();
      setTimeout(() => playVoiceClip(lang), 350);
    }
  }, []);

  return { playBookingSound };
};
