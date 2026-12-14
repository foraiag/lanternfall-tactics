// LANTERNFALL audio: procedural WebAudio only — no sound files. Short
// two/three-note motifs per event kind; starts on first interaction,
// M toggles mute. Every failure path is silent by design.
const MOTIFS = {
  select: [[540, 0, .07], [810, .045, .08]],
  move: [[190, 0, .06], [240, .06, .055]],
  attack: [[420, 0, .08], [240, .04, .1]],
  hit: [[130, 0, .16], [70, .035, .16]],
  miss: [[340, 0, .08], [220, .07, .12]],
  death: [[160, 0, .14], [100, .1, .16], [55, .2, .2]],
  heal: [[400, 0, .15], [600, .09, .17], [800, .18, .22]],
  ward: [[650, 0, .13], [975, .06, .18]],
  blast: [[90, 0, .24], [55, .07, .28]],
  warning: [[220, 0, .16], [220, .23, .16]],
  victory: [[392, 0, .25], [494, .16, .25], [587, .32, .3], [784, .51, .65]],
  defeat: [[294, 0, .3], [247, .23, .3], [196, .46, .6]]
};
const PERCUSSIVE = new Set(['hit', 'death', 'blast', 'attack']);

export function createAudio() {
  let context = null;
  let master = null;

  const audio = {
    muted: false,

    unlock() {
      if (!context) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        try {
          context = new Ctor();
          master = context.createGain();
          master.gain.value = audio.muted ? 0 : .16;
          master.connect(context.destination);
        } catch {
          return;
        }
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    },

    toggle() {
      audio.muted = !audio.muted;
      if (master) {
        master.gain.setTargetAtTime(
          audio.muted ? 0 : .16, context.currentTime, .025);
      }
    },

    play(kind) {
      if (!context || audio.muted || context.state !== 'running') return;
      const notes = MOTIFS[kind] ?? MOTIFS.select;
      for (const [frequency, delay, duration] of notes) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        const start = context.currentTime + delay;
        osc.type = PERCUSSIVE.has(kind) ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(frequency, start);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(30, frequency * .74), start + duration);
        gain.gain.setValueAtTime(.001, start);
        gain.gain.exponentialRampToValueAtTime(.6, start + .009);
        gain.gain.exponentialRampToValueAtTime(.001, start + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + duration + .02);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      }
    }
  };
  return audio;
}
