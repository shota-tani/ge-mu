/**
 * Cyberpunk Neon Breaker - Game Logic
 */

class NeonBreakerGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // Core game state
    this.state = 'START'; // START, PLAYING, PAUSED, GAMEOVER, CLEAR
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.stage = 1;
    this.lives = 3;
    this.maxLives = 5;
    this.highScore = parseInt(localStorage.getItem('neon_breaker_highscore')) || 0;
    
    // Keyboard inputs
    this.keys = {
      ArrowLeft: false,
      ArrowRight: false,
      Space: false
    };
    
    // Mouse tracking
    this.mouse = {
      x: this.canvas.width / 2,
      active: false
    };

    // Paddle parameters
    this.paddle = {
      x: 0,
      y: 540,
      width: 120,
      targetWidth: 120, // For smooth expansion animation
      height: 16,
      speed: 10,
      laserActive: false,
      laserTimer: 0,
      laserDuration: 8000, // 8 seconds of lasers
      laserCooldown: 0,
      laserCooldownMax: 15, // frame delay between laser shots
      color: '#00f0ff'
    };
    
    // Game entities
    this.balls = [];
    this.bricks = [];
    this.particles = [];
    this.powerups = [];
    this.lasers = [];
    
    // Floor Shield (Photon Shield powerup)
    this.shieldActive = false;
    this.shieldDuration = 0;
    
    // Screen shake variables
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    
    // Colors
    this.colors = {
      blue: '#00f0ff',
      pink: '#ff007f',
      purple: '#9d00ff',
      green: '#39ff14',
      yellow: '#fff200',
      red: '#ff3131',
      orange: '#ff5e00',
      immortal: '#e2b13c'
    };

    // Frame counters
    this.frameCount = 0;

    // Powerup configuration
    this.powerupTypes = [
      { type: 'MULTIBALL', char: 'M', color: '#ff007f', name: 'MULTIBALL' },
      { type: 'LASER', char: 'L', color: '#fff200', name: 'LASER CANNON' },
      { type: 'EXPAND', char: 'E', color: '#39ff14', name: 'PADDLE EXPAND' },
      { type: 'SHIELD', char: 'S', color: '#00f0ff', name: 'PHOTON SHIELD' },
      { type: 'SLOW', char: 'W', color: '#9d00ff', name: 'SLOW-MOTION' }
    ];
    
    this.initEventListeners();
    this.updateHUD();
    
    // Animation frame handle
    this.animationFrameId = null;
  }

  // Set up event listeners for inputs
  initEventListeners() {
    // Keydown handlers
    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.ArrowLeft = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.ArrowRight = true;
      if (e.code === 'Space') {
        this.keys.Space = true;
        this.handleActionInput();
        e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.togglePause();
      }
    });

    // Keyup handlers
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.ArrowLeft = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.ArrowRight = false;
      if (e.code === 'Space') this.keys.Space = false;
    });

    // Mouse handlers
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      this.mouse.x = (e.clientX - rect.left) * scaleX;
      this.mouse.active = true;
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mouse.active = false;
    });

    this.canvas.addEventListener('click', (e) => {
      this.handleActionInput();
    });

    // UI Buttons
    document.getElementById('start-btn').addEventListener('click', () => this.startGame());
    document.getElementById('restart-btn').addEventListener('click', () => this.startGame());
    document.getElementById('next-btn').addEventListener('click', () => this.nextStage());
    
    // Audio Synth switch
    const audioToggle = document.getElementById('audio-toggle');
    audioToggle.addEventListener('change', (e) => {
      if (window.audioSynth) {
        window.audioSynth.setMute(!e.target.checked);
      }
    });

    // Handle highscore display initial load
    document.getElementById('highscore-val').textContent = this.padZero(this.highScore, 6);
  }

  // Handle Action Button (Space or Click) - launching ball or shooting lasers
  handleActionInput() {
    if (this.state === 'PLAYING') {
      // 1. Launch sticking ball
      let launchedAny = false;
      this.balls.forEach(ball => {
        if (ball.sticky) {
          ball.sticky = false;
          // Set direction slightly randomized up
          const angle = -Math.PI / 3 - Math.random() * (Math.PI / 3); // between -60 and -120 deg
          ball.vx = ball.speed * Math.cos(angle);
          ball.vy = ball.speed * Math.sin(angle);
          launchedAny = true;
        }
      });

      // 2. Shoot lasers if active
      if (!launchedAny && this.paddle.laserActive && this.paddle.laserCooldown <= 0) {
        this.shootLasers();
      }
    }
  }

  // Start a new game / Reset statistics
  startGame() {
    // Initialize audio on user interaction
    if (window.audioSynth) {
      window.audioSynth.init();
      const mute = !document.getElementById('audio-toggle').checked;
      window.audioSynth.setMute(mute);
      if (!mute) {
        window.audioSynth.playSystemStart();
      }
    }

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.stage = 1;
    this.lives = 3;
    this.paddle.targetWidth = 120;
    this.paddle.width = 120;
    this.paddle.laserActive = false;
    this.paddle.laserTimer = 0;
    this.shieldActive = false;
    
    this.balls = [];
    this.powerups = [];
    this.lasers = [];
    this.particles = [];
    
    this.buildStage();
    this.addBall(true); // Add initial sticky ball
    
    this.state = 'PLAYING';
    this.hideAllOverlays();
    this.updateHUD();

    if (window.audioSynth && !window.audioSynth.bgmInterval) {
      window.audioSynth.startBgm();
    }

    // Start loop
    if (!this.animationFrameId) {
      this.gameLoop();
    }
  }

  // Advance to next stage
  nextStage() {
    this.stage++;
    this.paddle.targetWidth = 120;
    this.paddle.width = 120;
    this.paddle.laserActive = false;
    this.paddle.laserTimer = 0;
    this.shieldActive = false;
    
    this.balls = [];
    this.powerups = [];
    this.lasers = [];
    this.particles = [];
    
    this.buildStage();
    this.addBall(true);
    
    this.state = 'PLAYING';
    this.hideAllOverlays();
    this.updateHUD();

    if (window.audioSynth) {
      window.audioSynth.startBgm();
    }
  }

  // Build grid of bricks based on level
  buildStage() {
    this.bricks = [];
    const rows = 4 + Math.min(this.stage, 3);
    const cols = 10;
    const padding = 6;
    const topOffset = 80;
    
    const brickWidth = (this.canvas.width - (padding * (cols + 1))) / cols;
    const brickHeight = 24;

    // Load Stage Maps
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let type = 'normal';
        let hp = 1;
        let points = 100;
        let color = '';
        
        // Dynamic map patterns based on stage
        if (this.stage === 1) {
          // Level 1: Simple stripe patterns
          if (r === 0) { type = 'hard'; hp = 2; points = 200; }
        } else if (this.stage === 2) {
          // Level 2: Alternate grids & explosive blocks
          if ((r + c) % 2 === 0) {
            type = 'hard'; hp = 2; points = 200;
          }
          if (r === 2 && (c === 2 || c === 7)) {
            type = 'explosive'; hp = 1; points = 250;
          }
        } else if (this.stage === 3) {
          // Level 3: Immortal shields and explosive cores
          if (r === 1 && (c === 3 || c === 4 || c === 5 || c === 6)) {
            type = 'immortal'; hp = Infinity; points = 0;
          }
          if (r === 0) {
            type = 'hard'; hp = 3; points = 300;
          }
          if (r === rows - 1 && (c === 1 || c === 8)) {
            type = 'explosive'; hp = 1; points = 250;
          }
        } else {
          // Level 4+: Chaotic patterns
          const rand = Math.random();
          if (rand < 0.15) {
            type = 'immortal'; hp = Infinity; points = 0;
          } else if (rand < 0.3) {
            type = 'explosive'; hp = 1; points = 250;
          } else if (rand < 0.5) {
            type = 'hard'; hp = 2 + Math.floor(Math.random() * 2); points = 300;
          }
        }

        // Color selection
        if (type === 'normal') {
          // Color stripes
          const normalColors = [this.colors.pink, this.colors.blue, this.colors.green];
          color = normalColors[r % normalColors.length];
        } else if (type === 'hard') {
          color = hp === 3 ? this.colors.purple : this.colors.orange;
        } else if (type === 'immortal') {
          color = this.colors.immortal;
        } else if (type === 'explosive') {
          color = this.colors.red;
        }

        this.bricks.push({
          x: padding + c * (brickWidth + padding),
          y: topOffset + r * (brickHeight + padding),
          width: brickWidth,
          height: brickHeight,
          type: type,
          hp: hp,
          maxHp: hp,
          color: color,
          points: points
        });
      }
    }
  }

  // Create ball helper
  addBall(sticky = false, x = null, y = null, vx = 0, vy = 0) {
    const ballSpeed = 6 + Math.min(this.stage * 0.5, 4); // Scales slightly with stage
    this.balls.push({
      x: x !== null ? x : this.paddle.x + this.paddle.width / 2,
      y: y !== null ? y : this.paddle.y - 10,
      vx: vx,
      vy: vy,
      radius: 8,
      speed: ballSpeed,
      sticky: sticky,
      color: '#fff'
    });
  }

  // Toggle Pause Mode
  togglePause() {
    if (this.state !== 'PLAYING' && this.state !== 'PAUSED') return;

    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      document.getElementById('pause-screen').classList.add('active');
      if (window.audioSynth) window.audioSynth.stopBgm();
    } else {
      this.state = 'PLAYING';
      document.getElementById('pause-screen').classList.remove('active');
      if (window.audioSynth && document.getElementById('audio-toggle').checked) {
        window.audioSynth.startBgm();
      }
    }
  }

  // Main Game Loop
  gameLoop() {
    this.frameCount++;
    
    this.update();
    this.render();
    
    if (this.state === 'PLAYING' || this.state === 'PAUSED') {
      this.animationFrameId = requestAnimationFrame(() => this.gameLoop());
    } else {
      this.animationFrameId = null;
    }
  }

  // Update Game Logic
  update() {
    if (this.state !== 'PLAYING') return;

    this.updateScreenShake();
    this.updatePaddle();
    this.updateLasers();
    this.updateBalls();
    this.updatePowerups();
    this.updateParticles();
    this.checkStageProgress();
  }

  // Move paddle and apply boundary checks
  updatePaddle() {
    // Smooth width transitions (expand / normal)
    if (this.paddle.width !== this.paddle.targetWidth) {
      const diff = this.paddle.targetWidth - this.paddle.width;
      this.paddle.width += diff * 0.1; // Lerp
    }

    // Input-based movement
    if (this.mouse.active) {
      // Direct mouse tracking
      this.paddle.x = this.mouse.x - this.paddle.width / 2;
    } else {
      // Keyboard tracking
      if (this.keys.ArrowLeft) {
        this.paddle.x -= this.paddle.speed;
      }
      if (this.keys.ArrowRight) {
        this.paddle.x += this.paddle.speed;
      }
    }

    // Boundary constraints
    if (this.paddle.x < 0) this.paddle.x = 0;
    if (this.paddle.x + this.paddle.width > this.canvas.width) {
      this.paddle.x = this.canvas.width - this.paddle.width;
    }

    // Powerup: Laser Timer Countdown
    if (this.paddle.laserActive) {
      this.paddle.laserTimer -= 16.67; // approx ms per frame
      if (this.paddle.laserCooldown > 0) this.paddle.laserCooldown--;

      // Render Active Laser powerup badge
      this.renderPowerupHUD('LASER', this.paddle.laserTimer, this.paddle.laserDuration);

      if (this.paddle.laserTimer <= 0) {
        this.paddle.laserActive = false;
        this.removePowerupHUD('LASER');
      }
    }

    // Shield (Floor Bar) duration check
    if (this.shieldActive) {
      this.shieldDuration -= 16.67;
      this.renderPowerupHUD('SHIELD', this.shieldDuration, 10000); // 10s base shield
      if (this.shieldDuration <= 0) {
        this.shieldActive = false;
        this.removePowerupHUD('SHIELD');
      }
    }
  }

  // Fire twin lasers from paddle corners
  shootLasers() {
    this.paddle.laserCooldown = this.paddle.laserCooldownMax;
    
    // Add two laser bullets
    this.lasers.push({
      x: this.paddle.x + 10,
      y: this.paddle.y,
      vy: -10,
      width: 4,
      height: 15,
      color: this.colors.yellow
    });

    this.lasers.push({
      x: this.paddle.x + this.paddle.width - 14,
      y: this.paddle.y,
      vy: -10,
      width: 4,
      height: 15,
      color: this.colors.yellow
    });

    if (window.audioSynth) {
      window.audioSynth.playLaser();
    }
  }

  // Update and move lasers, check laser collisions with bricks
  updateLasers() {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const laser = this.lasers[i];
      laser.y += laser.vy;

      // Offscreen checks
      if (laser.y + laser.height < 0) {
        this.lasers.splice(i, 1);
        continue;
      }

      // Hit brick collision
      let hit = false;
      for (let j = 0; j < this.bricks.length; j++) {
        const brick = this.bricks[j];
        if (this.checkRectOverlap(laser, brick)) {
          this.damageBrick(j, brick.x + brick.width / 2, brick.y + brick.height / 2);
          hit = true;
          break;
        }
      }

      if (hit) {
        this.lasers.splice(i, 1);
      }
    }
  }

  // Move, bounce, and manage balls
  updateBalls() {
    // If no balls somehow, spawn one
    if (this.balls.length === 0) {
      this.addBall(true);
      return;
    }

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];

      // Sticky state holds ball on top of paddle
      if (ball.sticky) {
        ball.x = this.paddle.x + this.paddle.width / 2;
        ball.y = this.paddle.y - ball.radius;
        continue;
      }

      // Standard physics movement
      ball.x += ball.vx;
      ball.y += ball.vy;

      // 1. Wall Collisions (Left & Right)
      if (ball.x - ball.radius < 0) {
        ball.x = ball.radius;
        ball.vx = -ball.vx;
        this.triggerScreenShake(2, 5);
        if (window.audioSynth) window.audioSynth.playWallHit();
      } else if (ball.x + ball.radius > this.canvas.width) {
        ball.x = this.canvas.width - ball.radius;
        ball.vx = -ball.vx;
        this.triggerScreenShake(2, 5);
        if (window.audioSynth) window.audioSynth.playWallHit();
      }

      // 2. Wall Collision (Ceiling)
      if (ball.y - ball.radius < 0) {
        ball.y = ball.radius;
        ball.vy = -ball.vy;
        this.triggerScreenShake(2, 5);
        if (window.audioSynth) window.audioSynth.playWallHit();
      }

      // 3. Photon Floor Shield Bounce (Safe save)
      if (this.shieldActive && ball.y + ball.radius >= 585 && ball.y - ball.radius < 595) {
        ball.y = 585 - ball.radius;
        ball.vy = -Math.abs(ball.vy);
        this.shieldActive = false; // Consume shield
        this.removePowerupHUD('SHIELD');
        this.triggerScreenShake(6, 12);
        this.spawnImpactParticles(ball.x, 588, this.colors.blue, 25);
        if (window.audioSynth) window.audioSynth.playPaddleHit();
        continue;
      }

      // 4. Floor Drop (Death check)
      if (ball.y - ball.radius > this.canvas.height) {
        this.balls.splice(i, 1);
        
        // If this was the last ball, lose a life
        if (this.balls.length === 0) {
          this.loseLife();
        }
        continue;
      }

      // 5. Paddle Collision
      if (ball.vy > 0 && // Moving downwards
          ball.y + ball.radius >= this.paddle.y && 
          ball.y - ball.radius <= this.paddle.y + this.paddle.height &&
          ball.x >= this.paddle.x && 
          ball.x <= this.paddle.x + this.paddle.width) {
        
        // Reset combo on paddle touch
        this.combo = 0;
        this.updateHUD();

        // Calculate bounce angle based on where ball hits paddle
        const hitPoint = (ball.x - this.paddle.x) / this.paddle.width; // 0 to 1
        const angle = -Math.PI / 6 - hitPoint * (Math.PI / 1.5); // Ranges between -30deg and -150deg
        
        ball.vx = ball.speed * Math.cos(angle);
        ball.vy = ball.speed * Math.sin(angle);
        
        // Ensure ball doesn't get stuck inside paddle
        ball.y = this.paddle.y - ball.radius;
        
        this.triggerScreenShake(3, 8);
        this.spawnImpactParticles(ball.x, ball.y + ball.radius, this.colors.blue, 8);
        if (window.audioSynth) window.audioSynth.playPaddleHit();
      }

      // 6. Brick Collision
      for (let j = 0; j < this.bricks.length; j++) {
        const brick = this.bricks[j];
        const collision = this.checkBallRectCollision(ball, brick);
        
        if (collision) {
          // Resolve overlap and bounce
          if (collision.side === 'left' || collision.side === 'right') {
            ball.vx = -ball.vx;
            if (collision.side === 'left') ball.x = brick.x - ball.radius;
            else ball.x = brick.x + brick.width + ball.radius;
          } else {
            ball.vy = -ball.vy;
            if (collision.side === 'top') ball.y = brick.y - ball.radius;
            else ball.y = brick.y + brick.height + ball.radius;
          }

          // Damage brick
          this.damageBrick(j, ball.x, ball.y);
          break; // Process one collision per frame for each ball
        }
      }
    }
  }

  // Handle damaging a brick, splitting it or triggering explosion
  damageBrick(index, hitX, hitY) {
    const brick = this.bricks[index];
    if (brick.type === 'immortal') {
      this.spawnImpactParticles(hitX, hitY, this.colors.immortal, 6);
      this.triggerScreenShake(2, 6);
      if (window.audioSynth) window.audioSynth.playWallHit();
      return;
    }

    brick.hp--;
    
    // Play SFX
    if (window.audioSynth) {
      window.audioSynth.playBrickBreak(brick.maxHp > 1 && brick.hp > 0);
    }

    if (brick.hp <= 0) {
      // Add Score with Combo Modifier
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const comboMultiplier = 1 + Math.floor(this.combo / 5) * 0.5; // +50% score every 5 combo hits
      this.score += Math.floor(brick.points * comboMultiplier);
      this.updateHUD();

      // Screen shake and explosions
      this.triggerScreenShake(brick.type === 'explosive' ? 12 : 5, brick.type === 'explosive' ? 20 : 10);
      this.spawnImpactParticles(brick.x + brick.width / 2, brick.y + brick.height / 2, brick.color, 20);

      // Handle explosive brick side effects
      if (brick.type === 'explosive') {
        this.triggerExplosiveBrick(brick.x + brick.width / 2, brick.y + brick.height / 2);
      }

      // Check powerup spawn
      this.checkPowerupSpawn(brick.x + brick.width / 2, brick.y + brick.height);

      // Remove the brick
      this.bricks.splice(index, 1);
    } else {
      // Brick damaged but not destroyed - switch color to look damaged
      if (brick.hp === 1) {
        brick.color = this.colors.pink; // normal pink color
      } else if (brick.hp === 2) {
        brick.color = this.colors.orange; // transition
      }
      this.spawnImpactParticles(hitX, hitY, brick.color, 8);
    }
  }

  // Trigger explosive damage in an area
  triggerExplosiveBrick(ex, ey) {
    const radius = 100; // Damage radius
    
    // Draw blast ripple effect with particles
    for (let i = 0; i < 40; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 8;
      this.particles.push({
        x: ex,
        y: ey,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: this.colors.red,
        size: 3 + Math.random() * 5,
        life: 1,
        maxLife: 30 + Math.random() * 20
      });
    }

    // Traverse bricks backwards to damage multiple
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const brick = this.bricks[i];
      const bx = brick.x + brick.width / 2;
      const by = brick.y + brick.height / 2;
      const dist = Math.hypot(bx - ex, by - ey);

      if (dist <= radius) {
        this.damageBrick(i, bx, by);
      }
    }
  }

  // Powerup drop logic
  checkPowerupSpawn(x, y) {
    const probability = 0.22; // 22% drop rate
    if (Math.random() < probability) {
      const randomType = this.powerupTypes[Math.floor(Math.random() * this.powerupTypes.length)];
      this.powerups.push({
        x: x,
        y: y,
        type: randomType.type,
        char: randomType.char,
        color: randomType.color,
        name: randomType.name,
        vy: 2.2, // falling speed
        size: 20
      });
    }
  }

  // Update and handle powerup drops
  updatePowerups() {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      pu.y += pu.vy;

      // Offscreen check
      if (pu.y - pu.size > this.canvas.height) {
        this.powerups.splice(i, 1);
        continue;
      }

      // Check collision with paddle
      if (pu.y + pu.size / 2 >= this.paddle.y &&
          pu.y - pu.size / 2 <= this.paddle.y + this.paddle.height &&
          pu.x + pu.size / 2 >= this.paddle.x &&
          pu.x - pu.size / 2 <= this.paddle.x + this.paddle.width) {
        
        this.applyPowerup(pu);
        this.powerups.splice(i, 1);
      }
    }
  }

  // Apply powerup effects
  applyPowerup(pu) {
    if (window.audioSynth) {
      window.audioSynth.playPowerupCollect();
    }
    this.score += 500; // Powerup collect bonus
    this.updateHUD();

    // Trigger visual collector particles
    this.spawnImpactParticles(pu.x, this.paddle.y, pu.color, 15);

    switch (pu.type) {
      case 'MULTIBALL':
        // Double all current balls, up to 9 balls max
        const curLen = this.balls.length;
        if (curLen < 6) {
          for (let i = 0; i < curLen; i++) {
            const b = this.balls[i];
            // Spawn two new balls with offset angles
            this.addBall(false, b.x, b.y, b.vx * 0.9 + 1, -Math.abs(b.vy));
            this.addBall(false, b.x, b.y, b.vx * 0.9 - 1, -Math.abs(b.vy));
          }
        } else {
          // If already crowded, add a couple of fresh ones
          this.addBall(false);
          this.addBall(false);
        }
        break;

      case 'LASER':
        this.paddle.laserActive = true;
        this.paddle.laserTimer = this.paddle.laserDuration;
        this.paddle.laserCooldown = 0;
        break;

      case 'EXPAND':
        this.paddle.targetWidth = 180;
        this.renderPowerupHUD('EXPAND', 10000, 10000);
        // Shrink back to normal size after 10s
        if (this.expandTimer) clearTimeout(this.expandTimer);
        this.expandTimer = setTimeout(() => {
          this.paddle.targetWidth = 120;
          this.removePowerupHUD('EXPAND');
        }, 10000);
        break;

      case 'SHIELD':
        this.shieldActive = true;
        this.shieldDuration = 10000; // 10 seconds floor protection
        break;

      case 'SLOW':
        this.balls.forEach(ball => {
          ball.vx *= 0.65;
          ball.vy *= 0.65;
          ball.speed *= 0.65;
        });
        this.renderPowerupHUD('SLOW', 6000, 6000);
        
        // Restore speed after 6s
        if (this.slowTimer) clearTimeout(this.slowTimer);
        this.slowTimer = setTimeout(() => {
          this.balls.forEach(ball => {
            const curSpeed = Math.hypot(ball.vx, ball.vy);
            const targetSpeed = 6 + Math.min(this.stage * 0.5, 4);
            if (curSpeed > 0) {
              ball.vx = (ball.vx / curSpeed) * targetSpeed;
              ball.vy = (ball.vy / curSpeed) * targetSpeed;
            }
            ball.speed = targetSpeed;
          });
          this.removePowerupHUD('SLOW');
        }, 6000);
        break;
    }
  }

  // Update particle positions and decay
  updateParticles() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08; // slight gravity for sparks
      p.life++;

      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
  }

  // Create sparks on block crash or bounces
  spawnImpactParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 5;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: color,
        size: 1.5 + Math.random() * 3,
        life: 0,
        maxLife: 20 + Math.random() * 20
      });
    }
  }

  // Decrement player life and check game over
  loseLife() {
    this.lives--;
    this.combo = 0;
    this.updateHUD();

    if (this.lives <= 0) {
      this.gameOver();
    } else {
      // Re-spawn single sticky ball on paddle
      this.balls = [];
      this.addBall(true);
      this.triggerScreenShake(15, 25);
    }
  }

  // Game over state
  gameOver() {
    this.state = 'GAMEOVER';
    
    // Save highscore
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('neon_breaker_highscore', this.highScore);
      document.getElementById('highscore-val').textContent = this.padZero(this.highScore, 6);
    }

    document.getElementById('final-score').textContent = this.score;
    document.getElementById('max-combo').textContent = `x${this.maxCombo}`;
    document.getElementById('final-stage').textContent = this.stage;

    document.getElementById('gameover-screen').classList.add('active');
    
    if (window.audioSynth) {
      window.audioSynth.playGameOver();
    }
  }

  // Stage clear check
  checkStageProgress() {
    // If no breakable bricks left, clear stage
    const breakableBricks = this.bricks.filter(b => b.type !== 'immortal');
    if (breakableBricks.length === 0) {
      this.stageClear();
    }
  }

  // Stage clear state
  stageClear() {
    this.state = 'CLEAR';
    
    const timeBonus = 1000 * this.stage;
    this.score += timeBonus;
    this.updateHUD();

    document.getElementById('clear-stage').textContent = this.stage;
    document.getElementById('bonus-val').textContent = `+${timeBonus}`;

    document.getElementById('clear-screen').classList.add('active');

    if (window.audioSynth) {
      window.audioSynth.playStageClear();
    }
  }

  // Manage UI elements overlay hides
  hideAllOverlays() {
    document.getElementById('start-screen').classList.remove('active');
    document.getElementById('gameover-screen').classList.remove('active');
    document.getElementById('clear-screen').classList.remove('active');
    document.getElementById('pause-screen').classList.remove('active');
    document.getElementById('active-powerups').innerHTML = '';
  }

  // Handle active powerups progress badges in overlay DOM
  renderPowerupHUD(type, remaining, duration) {
    const parent = document.getElementById('active-powerups');
    let badge = document.getElementById(`pu-badge-${type}`);

    const percent = Math.max(0, (remaining / duration) * 100);
    const label = this.powerupTypes.find(p => p.type === type)?.name || type;

    if (!badge) {
      badge = document.createElement('div');
      badge.id = `pu-badge-${type}`;
      badge.className = 'powerup-badge';
      badge.innerHTML = `
        <div>
          <div>${label}</div>
          <div class="time-bar" style="width: 100%;"></div>
        </div>
      `;
      parent.appendChild(badge);
    } else {
      const bar = badge.querySelector('.time-bar');
      if (bar) bar.style.width = `${percent}%`;
    }
  }

  removePowerupHUD(type) {
    const badge = document.getElementById(`pu-badge-${type}`);
    if (badge) {
      badge.remove();
    }
  }

  // Update top headers
  updateHUD() {
    document.getElementById('score-val').textContent = this.padZero(this.score, 6);
    document.getElementById('combo-val').textContent = `x${this.combo}`;
    document.getElementById('stage-val').textContent = this.stage;

    // Render hearts/shields
    const livesContainer = document.getElementById('lives-container');
    livesContainer.innerHTML = '';
    
    // Draw skewed bars for lives
    for (let i = 0; i < this.maxLives; i++) {
      const segment = document.createElement('div');
      segment.className = 'shield-segment' + (i >= this.lives ? ' lost' : '');
      livesContainer.appendChild(segment);
    }
  }

  // Trigger screen shake duration
  triggerScreenShake(intensity, duration) {
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    
    // Also toggle a small DOM effect on canvas wrapper
    const wrapper = document.getElementById('canvas-wrapper');
    wrapper.classList.remove('shake');
    // Trigger reflow to restart css animation
    void wrapper.offsetWidth;
    wrapper.classList.add('shake');
  }

  // Keep screen shake variables ticking down
  updateScreenShake() {
    if (this.shakeDuration > 0) {
      this.shakeDuration--;
      if (this.shakeDuration <= 0) {
        this.shakeIntensity = 0;
      }
    }
  }

  // Pad integer values for HUD
  padZero(num, size) {
    let s = num + "";
    while (s.length < size) s = "0" + s;
    return s;
  }

  // Helper Rect overlaps (for lasers/powerups etc)
  checkRectOverlap(r1, r2) {
    return r1.x < r2.x + r2.width &&
           r1.x + r1.width > r2.x &&
           r1.y < r2.y + r2.height &&
           r1.y + r1.height > r2.y;
  }

  // Box vs Circle collision helper returning overlap direction
  checkBallRectCollision(ball, rect) {
    // Find closest point on rectangle to circle center
    const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.height));

    // Calculate distance between closest point and circle center
    const distanceX = ball.x - closestX;
    const distanceY = ball.y - closestY;
    const distanceSquared = (distanceX * distanceX) + (distanceY * distanceY);

    if (distanceSquared < ball.radius * ball.radius) {
      // Overlap detected. Determine collision side.
      const overlapX = ball.radius - Math.abs(distanceX);
      const overlapY = ball.radius - Math.abs(distanceY);
      
      let side = '';
      if (closestX === rect.x) side = 'left';
      else if (closestX === rect.x + rect.width) side = 'right';
      else if (closestY === rect.y) side = 'top';
      else if (closestY === rect.y + rect.height) side = 'bottom';
      
      // Fallback side logic based on minimum overlap
      if (!side) {
        side = overlapX < overlapY ? (ball.x < rect.x ? 'left' : 'right') : (ball.y < rect.y ? 'top' : 'bottom');
      }

      return { side };
    }
    return null;
  }

  // --- RENDER FUNCTIONS ---
  
  render() {
    // Clear screen
    this.ctx.fillStyle = 'rgba(10, 10, 22, 0.9)'; // Keep slight trails for speed aesthetics
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Apply Screen Shake if active
    this.ctx.save();
    if (this.shakeDuration > 0) {
      const dx = (Math.random() - 0.5) * this.shakeIntensity;
      const dy = (Math.random() - 0.5) * this.shakeIntensity;
      this.ctx.translate(dx, dy);
    }

    this.drawBackgroundGrid();
    this.drawBricks();
    this.drawShield();
    this.drawPaddle();
    this.drawLasers();
    this.drawBalls();
    this.drawPowerups();
    this.drawParticles();

    this.ctx.restore();
  }

  // Draw background scrolling effect or digital grid lines in canvas
  drawBackgroundGrid() {
    this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.03)';
    this.ctx.lineWidth = 1;
    
    // Vertical grid lines
    for (let x = 0; x < this.canvas.width; x += 40) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.canvas.height);
      this.ctx.stroke();
    }
    
    // Horizontal grid lines
    for (let y = 0; y < this.canvas.height; y += 40) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.canvas.width, y);
      this.ctx.stroke();
    }
  }

  // Draw Paddle
  drawPaddle() {
    // Standard Neon styling
    this.ctx.save();
    
    // Outer shadow glow
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = this.paddle.laserActive ? this.colors.pink : this.colors.blue;
    
    // Paddle Base Color
    this.ctx.fillStyle = this.paddle.laserActive ? this.colors.pink : this.colors.blue;
    
    // Draw skewed/futuristic paddle shape
    this.ctx.beginPath();
    this.ctx.moveTo(this.paddle.x + 10, this.paddle.y);
    this.ctx.lineTo(this.paddle.x + this.paddle.width - 10, this.paddle.y);
    this.ctx.lineTo(this.paddle.x + this.paddle.width, this.paddle.y + this.paddle.height);
    this.ctx.lineTo(this.paddle.x, this.paddle.y + this.paddle.height);
    this.ctx.closePath();
    this.ctx.fill();

    // Inner details / cores
    this.ctx.shadowBlur = 0; // Turn off glow for internal detailing
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(this.paddle.x + this.paddle.width / 2 - 20, this.paddle.y + 4, 40, 4);

    // Laser nozzles if active
    if (this.paddle.laserActive) {
      this.ctx.fillStyle = this.colors.yellow;
      this.ctx.fillRect(this.paddle.x + 8, this.paddle.y - 4, 4, 6);
      this.ctx.fillRect(this.paddle.x + this.paddle.width - 12, this.paddle.y - 4, 4, 6);
    }
    
    this.ctx.restore();
  }

  // Draw balls
  drawBalls() {
    this.balls.forEach(ball => {
      this.ctx.save();
      this.ctx.shadowBlur = 10;
      this.ctx.shadowColor = this.colors.blue;
      this.ctx.fillStyle = '#ffffff';
      
      this.ctx.beginPath();
      this.ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      this.ctx.fill();
      
      // Core highlight
      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = this.colors.blue;
      this.ctx.beginPath();
      this.ctx.arc(ball.x, ball.y, ball.radius * 0.45, 0, Math.PI * 2);
      this.ctx.fill();
      
      this.ctx.restore();
    });
  }

  // Draw bricks with neon borders & damage indicators
  drawBricks() {
    this.bricks.forEach(brick => {
      this.ctx.save();
      
      // Box style depending on type
      if (brick.type === 'immortal') {
        this.ctx.fillStyle = 'rgba(226, 177, 60, 0.2)';
        this.ctx.strokeStyle = this.colors.immortal;
        this.ctx.lineWidth = 2;
        this.ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
        this.ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);
        
        // Inner digital metal lines
        this.ctx.strokeStyle = 'rgba(226, 177, 60, 0.4)';
        this.ctx.beginPath();
        this.ctx.moveTo(brick.x + 5, brick.y + 5);
        this.ctx.lineTo(brick.x + brick.width - 5, brick.y + brick.height - 5);
        this.ctx.moveTo(brick.x + brick.width - 5, brick.y + 5);
        this.ctx.lineTo(brick.x + 5, brick.y + brick.height - 5);
        this.ctx.stroke();
      } else {
        // Glowing Neon outline
        this.ctx.shadowBlur = 10;
        this.ctx.shadowColor = brick.color;
        
        // Semi-transparent interior fill
        this.ctx.fillStyle = this.hexToRGBA(brick.color, 0.15);
        this.ctx.strokeStyle = brick.color;
        this.ctx.lineWidth = 1.5;

        // Custom borders
        this.ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
        this.ctx.shadowBlur = 0; // Turn off glow for borders
        this.ctx.strokeRect(brick.x, brick.y, brick.width, brick.height);

        // Core glow lines
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.moveTo(brick.x + 4, brick.y + brick.height / 2);
        this.ctx.lineTo(brick.x + brick.width - 4, brick.y + brick.height / 2);
        this.ctx.stroke();
        
        // HP status overlay (dots for multi-HP blocks)
        if (brick.maxHp > 1) {
          this.ctx.fillStyle = '#fff';
          for (let h = 0; h < brick.hp; h++) {
            this.ctx.beginPath();
            this.ctx.arc(brick.x + 10 + h * 8, brick.y + brick.height - 6, 2.5, 0, Math.PI * 2);
            this.ctx.fill();
          }
        }
      }
      
      this.ctx.restore();
    });
  }

  // Draw Lasers
  drawLasers() {
    this.lasers.forEach(laser => {
      this.ctx.save();
      this.ctx.fillStyle = laser.color;
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = laser.color;
      
      this.ctx.fillRect(laser.x, laser.y, laser.width, laser.height);
      this.ctx.restore();
    });
  }

  // Draw dropping powerups (Spinning capsule shape with letter inside)
  drawPowerups() {
    this.powerups.forEach(pu => {
      this.ctx.save();
      
      // Neon Glow
      this.ctx.shadowBlur = 12;
      this.ctx.shadowColor = pu.color;
      
      // Capsule border
      this.ctx.strokeStyle = pu.color;
      this.ctx.lineWidth = 2;
      this.ctx.fillStyle = 'rgba(5, 5, 15, 0.85)';
      
      this.ctx.beginPath();
      this.ctx.arc(pu.x, pu.y - pu.size / 4, pu.size / 2, Math.PI, 0);
      this.ctx.lineTo(pu.x + pu.size / 2, pu.y + pu.size / 4);
      this.ctx.arc(pu.x, pu.y + pu.size / 4, pu.size / 2, 0, Math.PI);
      this.ctx.lineTo(pu.x - pu.size / 2, pu.y - pu.size / 4);
      this.ctx.closePath();
      
      this.ctx.fill();
      this.ctx.stroke();

      // Text icon inside
      this.ctx.shadowBlur = 0;
      this.ctx.fillStyle = '#fff';
      this.ctx.font = 'bold 12px Orbitron';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(pu.char, pu.x, pu.y);
      
      this.ctx.restore();
    });
  }

  // Draw Floor Shield
  drawShield() {
    if (!this.shieldActive) return;

    this.ctx.save();
    this.ctx.strokeStyle = this.colors.blue;
    this.ctx.shadowBlur = 15;
    this.ctx.shadowColor = this.colors.blue;
    this.ctx.lineWidth = 4;

    this.ctx.beginPath();
    this.ctx.moveTo(0, 588);
    this.ctx.lineTo(this.canvas.width, 588);
    this.ctx.stroke();

    // Pulse detail
    this.ctx.shadowBlur = 0;
    this.ctx.strokeStyle = '#fff';
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.moveTo(0, 588);
    this.ctx.lineTo(this.canvas.width, 588);
    this.ctx.stroke();

    this.ctx.restore();
  }

  // Draw particles
  drawParticles() {
    this.particles.forEach(p => {
      this.ctx.fillStyle = p.color;
      const opacity = 1 - (p.life / p.maxLife);
      this.ctx.globalAlpha = opacity;
      
      this.ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    this.ctx.globalAlpha = 1.0; // Reset global alpha
  }

  // Utility to convert hex strings to rgba easily
  hexToRGBA(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}

// Initial Setup on load
window.addEventListener('DOMContentLoaded', () => {
  window.game = new NeonBreakerGame();
});
