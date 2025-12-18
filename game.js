/**
 * Piano Tiles Game - Modern JavaScript Implementation
 * Author: Tham Blog (https://thamblog.com)
 * License: MIT
 */

class PianoTiles {
    constructor() {
        this.laneCount = 4;
        this.tileHeight = 150;
        this.tiles = [];
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.gameMode = 'classic';
        this.isPlaying = false;
        this.isPaused = false;
        this.gameSpeed = 400; // pixels per second
        this.baseSpeed = 400;
        this.tilesRemaining = 50;
        this.timeRemaining = 30;
        this.lastFrameTime = 0;
        this.animationId = null;
        this.spawnInterval = null;
        this.timerInterval = null;

        // Audio context for sound effects
        this.audioContext = null;
        this.notes = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
        this.noteIndex = 0;

        // DOM Elements
        this.screens = {
            start: document.getElementById('start-screen'),
            game: document.getElementById('game-screen'),
            gameover: document.getElementById('gameover-screen')
        };
        this.tilesContainer = document.getElementById('tiles-container');
        this.gameBoard = document.getElementById('game-board');
        this.statLabel = document.getElementById('stat-label');
        this.statValue = document.getElementById('stat-value');
        this.timerStat = document.getElementById('timer-stat');
        this.timerValue = document.getElementById('timer-value');
        this.comboDisplay = document.getElementById('combo-display');
        this.comboValue = document.getElementById('combo-value');
        this.pauseOverlay = document.getElementById('pause-overlay');

        // High scores
        this.highScores = this.loadHighScores();

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateHighScoreDisplay();
        this.updateTileHeight();
        window.addEventListener('resize', () => this.updateTileHeight());
    }

    updateTileHeight() {
        const boardHeight = this.gameBoard?.offsetHeight || 600;
        this.tileHeight = Math.floor(boardHeight / 4);
        document.documentElement.style.setProperty('--tile-height', `${this.tileHeight}px`);
    }

    setupEventListeners() {
        // Mode selection
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.gameMode = btn.dataset.mode;
                this.startGame();
            });
        });

        // Game controls
        document.getElementById('pause-btn').addEventListener('click', () => this.togglePause());
        document.getElementById('resume-btn').addEventListener('click', () => this.togglePause());
        document.getElementById('quit-btn').addEventListener('click', () => this.quitGame());
        document.getElementById('retry-btn').addEventListener('click', () => this.startGame());
        document.getElementById('menu-btn').addEventListener('click', () => this.showScreen('start'));

        // Touch/click on game board
        this.gameBoard.addEventListener('click', (e) => this.handleClick(e));
        this.gameBoard.addEventListener('touchstart', (e) => this.handleTouch(e), { passive: false });

        // Keyboard controls
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
    }

    handleClick(e) {
        if (!this.isPlaying || this.isPaused) return;

        const rect = this.gameBoard.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const lane = Math.floor(x / (rect.width / this.laneCount));

        this.checkTileHit(lane);
    }

    handleTouch(e) {
        if (!this.isPlaying || this.isPaused) return;
        e.preventDefault();

        const rect = this.gameBoard.getBoundingClientRect();

        for (let touch of e.touches) {
            const x = touch.clientX - rect.left;
            const lane = Math.floor(x / (rect.width / this.laneCount));
            this.checkTileHit(lane);
        }
    }

    handleKeyDown(e) {
        if (!this.isPlaying) return;

        const keyMap = {
            'd': 0, 'D': 0,
            'f': 1, 'F': 1,
            'j': 2, 'J': 2,
            'k': 3, 'K': 3
        };

        if (e.key in keyMap) {
            e.preventDefault();
            this.checkTileHit(keyMap[e.key]);
        }

        if (e.key === 'Escape' || e.key === 'p') {
            this.togglePause();
        }
    }

    checkTileHit(lane) {
        const boardHeight = this.gameBoard.offsetHeight;
        const hitZoneTop = boardHeight - 80 - this.tileHeight;
        const hitZoneBottom = boardHeight - 80;

        // Find tiles in hit zone for this lane
        for (let i = 0; i < this.tiles.length; i++) {
            const tile = this.tiles[i];
            if (tile.lane !== lane || tile.hit) continue;

            const tileBottom = tile.y + this.tileHeight;
            const tileTop = tile.y;

            // Check if tile is in hit zone
            if (tileBottom >= hitZoneTop && tileTop <= hitZoneBottom) {
                this.hitTile(tile, i);
                return;
            }
        }

        // Check if clicked on empty lane (white tile) - game over
        // Only in strict mode or if there's a black tile that was missed
        this.missedClick();
    }

    hitTile(tile, index) {
        tile.hit = true;
        tile.element.classList.add('hit');

        this.score++;
        this.combo++;
        if (this.combo > this.maxCombo) {
            this.maxCombo = this.combo;
        }

        // Play sound
        this.playNote();

        // Update display
        this.updateScoreDisplay();
        this.showCombo();

        // Speed up
        this.gameSpeed = this.baseSpeed + (this.score * 2);

        // Remove tile after animation
        setTimeout(() => {
            if (tile.element.parentNode) {
                tile.element.remove();
            }
            const idx = this.tiles.indexOf(tile);
            if (idx > -1) {
                this.tiles.splice(idx, 1);
            }
        }, 200);

        // Check win condition for classic mode
        if (this.gameMode === 'classic') {
            this.tilesRemaining--;
            this.updateStatDisplay();
            if (this.tilesRemaining <= 0) {
                setTimeout(() => this.endGame(true), 200);
            }
        }
    }

    missedClick() {
        // Small penalty - break combo
        this.combo = 0;
        this.hideCombo();
    }

    showCombo() {
        if (this.combo >= 5) {
            this.comboValue.textContent = this.combo;
            this.comboDisplay.classList.remove('hidden');
        }
    }

    hideCombo() {
        this.comboDisplay.classList.add('hidden');
    }

    playNote() {
        if (!this.audioContext) {
            try {
                this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                return;
            }
        }

        const frequencies = {
            'C4': 261.63, 'D4': 293.66, 'E4': 329.63, 'F4': 349.23,
            'G4': 392.00, 'A4': 440.00, 'B4': 493.88, 'C5': 523.25
        };

        const note = this.notes[this.noteIndex % this.notes.length];
        this.noteIndex++;

        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.type = 'sine';
        oscillator.frequency.value = frequencies[note];

        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);

        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.3);
    }

    startGame() {
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.tiles = [];
        this.noteIndex = 0;
        this.gameSpeed = this.baseSpeed;
        this.isPlaying = true;
        this.isPaused = false;

        // Reset tiles container
        this.tilesContainer.innerHTML = '';

        // Mode-specific setup
        switch (this.gameMode) {
            case 'classic':
                this.tilesRemaining = 50;
                this.statLabel.textContent = 'Remaining';
                this.timerStat.classList.add('hidden');
                break;
            case 'arcade':
                this.timeRemaining = 30;
                this.statLabel.textContent = 'Score';
                this.timerStat.classList.remove('hidden');
                this.startTimer();
                break;
            case 'endless':
                this.statLabel.textContent = 'Score';
                this.timerStat.classList.add('hidden');
                break;
        }

        this.updateStatDisplay();
        this.showScreen('game');

        // Start spawning tiles
        this.spawnTile();
        this.spawnInterval = setInterval(() => this.spawnTile(), 400);

        // Start game loop
        this.lastFrameTime = performance.now();
        this.gameLoop();
    }

    startTimer() {
        this.timerValue.textContent = this.timeRemaining;
        this.timerInterval = setInterval(() => {
            if (this.isPaused) return;
            this.timeRemaining--;
            this.timerValue.textContent = this.timeRemaining;
            if (this.timeRemaining <= 0) {
                this.endGame(true);
            }
        }, 1000);
    }

    spawnTile() {
        if (!this.isPlaying || this.isPaused) return;

        const lane = Math.floor(Math.random() * this.laneCount);
        const tile = {
            lane: lane,
            y: -this.tileHeight,
            hit: false,
            element: null
        };

        const tileEl = document.createElement('div');
        tileEl.className = 'tile black';
        tileEl.style.left = `${(lane / this.laneCount) * 100}%`;
        tileEl.style.top = `${tile.y}px`;

        tile.element = tileEl;
        this.tilesContainer.appendChild(tileEl);
        this.tiles.push(tile);
    }

    gameLoop() {
        if (!this.isPlaying) return;

        const currentTime = performance.now();
        const deltaTime = (currentTime - this.lastFrameTime) / 1000;
        this.lastFrameTime = currentTime;

        if (!this.isPaused) {
            this.updateTiles(deltaTime);
        }

        this.animationId = requestAnimationFrame(() => this.gameLoop());
    }

    updateTiles(deltaTime) {
        const boardHeight = this.gameBoard.offsetHeight;

        for (let i = this.tiles.length - 1; i >= 0; i--) {
            const tile = this.tiles[i];
            if (tile.hit) continue;

            tile.y += this.gameSpeed * deltaTime;
            tile.element.style.top = `${tile.y}px`;

            // Check if tile passed the hit line without being hit
            if (tile.y > boardHeight - 80) {
                this.tileMissed(tile, i);
                return; // Game over
            }
        }
    }

    tileMissed(tile, index) {
        tile.element.classList.add('missed');

        setTimeout(() => {
            this.endGame(false);
        }, 500);
    }

    togglePause() {
        if (!this.isPlaying) return;

        this.isPaused = !this.isPaused;

        if (this.isPaused) {
            this.pauseOverlay.classList.remove('hidden');
        } else {
            this.pauseOverlay.classList.add('hidden');
            this.lastFrameTime = performance.now();
        }
    }

    quitGame() {
        this.isPlaying = false;
        this.isPaused = false;
        this.pauseOverlay.classList.add('hidden');
        clearInterval(this.spawnInterval);
        clearInterval(this.timerInterval);
        cancelAnimationFrame(this.animationId);
        this.showScreen('start');
    }

    endGame(completed) {
        this.isPlaying = false;
        clearInterval(this.spawnInterval);
        clearInterval(this.timerInterval);
        cancelAnimationFrame(this.animationId);

        // Check for new high score
        const isNewRecord = this.score > this.highScores[this.gameMode];
        if (isNewRecord) {
            this.highScores[this.gameMode] = this.score;
            this.saveHighScores();
            this.updateHighScoreDisplay();
        }

        // Update game over screen
        document.getElementById('final-score').textContent = this.score;
        document.getElementById('final-best').textContent = this.highScores[this.gameMode];
        document.getElementById('final-combo').textContent = this.maxCombo;

        const newRecordEl = document.getElementById('new-record');
        if (isNewRecord) {
            newRecordEl.classList.remove('hidden');
        } else {
            newRecordEl.classList.add('hidden');
        }

        setTimeout(() => {
            this.showScreen('gameover');
        }, 300);
    }

    updateScoreDisplay() {
        this.statValue.textContent = this.gameMode === 'classic' ? this.tilesRemaining : this.score;
    }

    updateStatDisplay() {
        if (this.gameMode === 'classic') {
            this.statValue.textContent = this.tilesRemaining;
        } else {
            this.statValue.textContent = this.score;
        }
    }

    showScreen(screenName) {
        Object.values(this.screens).forEach(screen => {
            screen.classList.add('hidden');
        });
        this.screens[screenName].classList.remove('hidden');
    }

    loadHighScores() {
        const saved = localStorage.getItem('piano-tiles-scores');
        if (saved) {
            return JSON.parse(saved);
        }
        return { classic: 0, arcade: 0, endless: 0 };
    }

    saveHighScores() {
        localStorage.setItem('piano-tiles-scores', JSON.stringify(this.highScores));
    }

    updateHighScoreDisplay() {
        document.getElementById('classic-best').textContent = this.highScores.classic;
        document.getElementById('arcade-best').textContent = this.highScores.arcade;
        document.getElementById('endless-best').textContent = this.highScores.endless;
    }
}

// Initialize game when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new PianoTiles();
});
