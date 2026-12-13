import { ref } from 'vue'

const key = 'roadbook_sound'
export const soundEnabled = ref(false)
try { soundEnabled.value = localStorage.getItem(key) === 'on' } catch {}
let context: AudioContext | undefined

// Short user-triggered tones. No audio resources or running clock while idle.
export function chime(notes = [523, 784]) {
  if (!soundEnabled.value || !window.AudioContext) return
  try {
    const audio = context ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
    notes.forEach((hz, i) => {
      const t = audio.currentTime + i * .075
      const osc = audio.createOscillator(), gain = audio.createGain()
      osc.frequency.value = hz
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(.065, t + .01)
      gain.gain.exponentialRampToValueAtTime(.0001, t + .28)
      osc.connect(gain).connect(audio.destination)
      osc.start(t)
      osc.stop(t + .29)
    })
  } catch { /* Optional on devices with limited audio support. */ }
}

export function toggleSound() {
  soundEnabled.value = !soundEnabled.value
  try { localStorage.setItem(key, soundEnabled.value ? 'on' : 'off') } catch {}
  chime()
}
