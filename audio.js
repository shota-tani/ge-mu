class AudioSynthManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmInterval = null;
    this.bgmSequenceStep = 0;
    this.bgmTempo = 110; // BPM
    this.currentBgmNodes = [];
  }

  init() {
    if (this.ctx) return;
    
    // Create audio context
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      console.warn("Web Audio API is not supported in this browser");
      return;
    }
    
    this.ctx = new AudioContextClass();
    
    // Verify context state (unlock audio for browser restrictions)
    if (this.ctx.state === 'suspended') {
      const unlock = () => {
        if (this.ctx) {
          this.ctx.resume().then(() => {
            document.removeEventListener('click', unlock);
            document.removeEventListener('keydown', unlock);
          });
        }
      };
      document.addEventListener('click', unlock);
      document.addEventListener('keydown', unlock);
    }
  }

  setMute(mute) {
    this.enabled = !mute;
    if (mute) {
      this.stopBgm();
    } else {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      this.startBgm();
    }
  }

  // Play a simple custom note helper
  playNote(frequency, type, duration, startOffset = 0, gainStart = 0.1, gainEnd = 0.001) {
    if (!this.enabled || !this.ctx) return null;
    this.init(); // Fallback initialization

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(frequency, this.ctx.currentTime + startOffset);

      gain.gain.setValueAtTime(gainStart, this.ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainEnd, this.ctx.currentTime + startOffset + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(this.ctx.currentTime + startOffset);
      osc.stop(this.ctx.currentTime + startOffset + duration);
      
      return { osc, gain };
    } catch (e) {
      console.error("Audio error:", e);
      return null;
    }
  }

  // SE: Paddle Hit
  playPaddleHit() {
    // A nice clean pulse sound
    this.playNote(220, 'triangle', 0.08, 0, 0.15);
    this.playNote(440, 'sine', 0.08, 0.02, 0.1);
  }

  // SE: Wall Hit
  playWallHit() {
    this.playNote(180, 'sine', 0.08, 0, 0.12);
  }

  // SE: Brick Break
  playBrickBreak(isHard = false) {
    if (!this.enabled || !this.ctx) return;
    this.init();

    // Noise/Crash simulation
    const dur = isHard ? 0.25 : 0.15;
    const baseFreq = isHard ? 120 : 250;

    // Fast falling oscillator
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + dur);

      gain.gain.setValueAtTime(isHard ? 0.15 : 0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch(e) {
      // Audio context might fail silently
    }
  }

  // SE: Laser Shoot
  playLaser() {
    if (!this.enabled || !this.ctx) return;
    this.init();

    const dur = 0.18;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(900, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, this.ctx.currentTime + dur);

      gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.001, this.ctx.currentTime + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch(e) {}
  }

  // SE: Powerup spawned or collected
  playPowerupCollect() {
    // Beautiful arpeggio rise
    const time = 0.08;
    this.playNote(261.63, 'sine', 0.1, 0, 0.15); // C4
    this.playNote(329.63, 'sine', 0.1, 0.05, 0.15); // E4
    this.playNote(392.00, 'sine', 0.1, 0.10, 0.15); // G4
    this.playNote(523.25, 'sine', 0.2, 0.15, 0.15); // C5
  }

  // SE: System Startup
  playSystemStart() {
    const now = 0;
    this.playNote(146.83, 'sawtooth', 0.15, 0, 0.08); // D3
    this.playNote(220.00, 'sawtooth', 0.15, 0.08, 0.08); // A3
    this.playNote(293.66, 'sawtooth', 0.2, 0.16, 0.08); // D4
    this.playNote(440.00, 'sine', 0.4, 0.24, 0.12); // A4
  }

  // SE: Game Over (Defeat)
  playGameOver() {
    this.stopBgm();
    if (!this.enabled || !this.ctx) return;
    this.init();

    // Sad descending detuned notes
    try {
      const notes = [220, 207.65, 196, 174.61]; // A3, G#3, G3, F3
      notes.forEach((freq, idx) => {
        this.playNote(freq, 'sawtooth', 0.3, idx * 0.18, 0.1, 0.001);
        // Add a detuned oscillator for cyberpunk grittiness
        this.playNote(freq - 5, 'sawtooth', 0.3, idx * 0.18, 0.05, 0.001);
      });
    } catch(e){}
  }

  // SE: Stage Clear
  playStageClear() {
    this.stopBgm();
    if (!this.enabled || !this.ctx) return;
    this.init();

    // Energetic synth chords
    const chord = [261.63, 329.63, 392.00, 523.25]; // C major
    chord.forEach((freq, idx) => {
      this.playNote(freq, 'sine', 0.5, idx * 0.05, 0.1);
      this.playNote(freq * 2, 'triangle', 0.4, 0.1 + idx * 0.05, 0.05);
    });
  }

  // BGM Loop generator: A minimal Synthwave Bass & Lead loop
  startBgm() {
    this.stopBgm();
    if (!this.enabled) return;
    this.init();

    const stepDuration = 60 / this.bgmTempo / 2; // Eighth notes
    this.bgmSequenceStep = 0;

    // Simple bass & melody patterns
    // Bass: F - G - A - A (Repeated notes in key)
    const bassRoot = [110, 110, 110, 110, 130.81, 130.81, 146.83, 146.83]; // A2, A2, A2, A2, C3, C3, D3, D3
    // Arpeggio Melody
    const melody = [
      440, 0, 440, 523.25, 0, 587.33, 440, 0,
      440, 0, 440, 523.25, 659.25, 587.33, 523.25, 0
    ];

    this.bgmInterval = setInterval(() => {
      if (!this.enabled || !this.ctx) return;

      try {
        const bassFreqIndex = Math.floor(this.bgmSequenceStep / 2) % bassRoot.length;
        const bassFreq = bassRoot[bassFreqIndex];

        // 1. Play synth bass (pulsing 8th notes)
        if (this.bgmSequenceStep % 2 === 0) {
          this.playNote(bassFreq / 2, 'sawtooth', stepDuration * 0.9, 0, 0.04, 0.005);
        } else {
          this.playNote(bassFreq / 2, 'sawtooth', stepDuration * 0.7, 0, 0.03, 0.005);
        }

        // 2. Play lead synth melody on certain steps
        const melStep = this.bgmSequenceStep % melody.length;
        const melFreq = melody[melStep];
        if (melFreq > 0) {
          // Play soft lead note
          this.playNote(melFreq, 'triangle', stepDuration * 1.5, 0, 0.02, 0.005);
          // Echo effect
          this.playNote(melFreq, 'sine', stepDuration * 1.0, stepDuration * 0.5, 0.01, 0.005);
        }

        // 3. Kick/snare synth beat (just simple low pulse and high noise check)
        const beatStep = this.bgmSequenceStep % 8;
        if (beatStep === 0 || beatStep === 4) { // Kick
          this.playNote(65, 'sine', 0.1, 0, 0.08, 0.01);
        }
        if (beatStep === 2 || beatStep === 6) { // Soft snare/hat
          this.playNote(1500, 'sine', 0.03, 0, 0.015, 0.005); // Simulated snare snap
        }

        this.bgmSequenceStep = (this.bgmSequenceStep + 1) % 64;
      } catch (e) {
        console.error("BGM player error", e);
      }
    }, stepDuration * 1000);
  }

  stopBgm() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

// Global instance
const audio = new AudioSynthManager();
window.audioSynth = audio;
