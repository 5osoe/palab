/* =========================================
   PALAB — COLOR SYSTEM ARCHITECT
   app.js v2.0
   Features: Generate, Lock, Copy, Save, Export, Extract,
             Copy CSS Vars, WCAG Contrast, Ctrl+Z History
   ========================================= */

'use strict';

/* =========================================
   STATE
   ========================================= */
const state = {
    colors: [],
    locked: [false, false, false, false, false],
    saved: [],
    history: [],          // NEW: undo stack
    maxHistory: 20
};

// Load saved palettes from localStorage
try {
    state.saved = JSON.parse(localStorage.getItem('palab_v4_saved')) || [];
} catch(e) {
    state.saved = [];
}

/* =========================================
   DOM REFERENCES
   ========================================= */
const DOM = {
    palette:      document.getElementById('paletteContainer'),
    algo:         document.getElementById('algoSelect'),
    toast:        document.getElementById('toast'),
    savedList:    document.getElementById('savedList'),
    imgInput:     document.getElementById('imgInput'),
    imgPreview:   document.getElementById('imgPreview'),
    extractedRow: document.getElementById('extractedColors'),
    wcagPanel:    document.getElementById('wcagPanel'),
    installBtn:   document.getElementById('installBtn'),
};

/* =========================================
   ICONS (SVG)
   ========================================= */
const Icons = {
    locked: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18 11V7C18 3.68629 15.3137 1 12 1C8.68629 1 6 3.68629 6 7V11H4C2.89543 11 2 11.8954 2 13V20C2 21.1046 2.89543 22 4 22H20C21.1046 22 22 21.1046 22 20V13C22 11.8954 21.1046 11 20 11H18ZM16 11H8V7C8 4.79086 9.79086 3 12 3C14.2091 3 16 4.79086 16 7V11Z"/>
    </svg>`,
    unlocked: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
    </svg>`
};

/* =========================================
   UTILS
   ========================================= */
const Utils = {
    random: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,

    hslToHex(h, s, l) {
        l /= 100;
        const a = s * Math.min(l, 1 - l) / 100;
        const f = n => {
            const k = (n + h / 30) % 12;
            const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
            return Math.round(255 * color).toString(16).padStart(2, '0');
        };
        return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
    },

    hexToRgb(hex) {
        const r = parseInt(hex.substr(1, 2), 16);
        const g = parseInt(hex.substr(3, 2), 16);
        const b = parseInt(hex.substr(5, 2), 16);
        return { r, g, b };
    },

    getContrastYIQ(hex) {
        const { r, g, b } = Utils.hexToRgb(hex);
        const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
        return yiq >= 128 ? '#18181b' : '#ffffff';
    },

    // NEW: Calculate relative luminance for WCAG
    relativeLuminance(hex) {
        const { r, g, b } = Utils.hexToRgb(hex);
        const toLinear = c => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    },

    // NEW: Calculate contrast ratio between two colors
    contrastRatio(hex1, hex2) {
        const l1 = Utils.relativeLuminance(hex1);
        const l2 = Utils.relativeLuminance(hex2);
        const lighter = Math.max(l1, l2);
        const darker  = Math.min(l1, l2);
        return ((lighter + 0.05) / (darker + 0.05)).toFixed(2);
    },

    showToast(msg) {
        DOM.toast.textContent = msg;
        DOM.toast.classList.add('visible');
        setTimeout(() => DOM.toast.classList.remove('visible'), 2000);
    }
};

/* =========================================
   ALGORITHMS
   ========================================= */
const Algos = {
    random:         ()      => ({ h: Utils.random(0, 360), s: Utils.random(20, 90), l: Utils.random(20, 80) }),
    monochromatic:  (h, i)  => ({ h, s: Utils.random(50, 90), l: 15 + (i * 15) }),
    analogous:      (h, i)  => ({ h: (h + (i * 30)) % 360, s: 70, l: Utils.random(40, 60) }),
    pastel:         ()      => ({ h: Utils.random(0, 360), s: 60, l: 85 }),
    vibrant:        ()      => ({ h: Utils.random(0, 360), s: 95, l: 55 }),
    darkmode:       ()      => ({ h: Utils.random(0, 360), s: 30, l: Utils.random(10, 25) }),
    complementary:  (h, i)  => ({ h: i < 3 ? h : (h + 180) % 360, s: 70, l: 50 }),
    triadic: (h, i) => {
        let deg = 0;
        if (i > 1) deg = 120;
        if (i > 3) deg = 240;
        return { h: (h + deg) % 360, s: 80, l: 60 };
    }
};

/* =========================================
   CORE LOGIC
   ========================================= */
function generate() {
    // Push current to history before generating
    if (state.colors.length > 0) {
        state.history.push({
            colors: [...state.colors],
            locked: [...state.locked]
        });
        if (state.history.length > state.maxHistory) {
            state.history.shift();
        }
    }

    const mode  = DOM.algo.value;
    const baseH = Utils.random(0, 360);
    const newColors = [];

    for (let i = 0; i < 5; i++) {
        if (state.locked[i] && state.colors[i]) {
            newColors.push(state.colors[i]);
            continue;
        }
        const algoFunc = Algos[mode] || Algos.random;
        const c = algoFunc(baseH, i);
        c.hex = Utils.hslToHex(c.h, c.s, c.l);
        newColors.push(c);
    }

    state.colors = newColors;
    renderFull();
    renderWCAG();
}

// NEW: Undo last generation
function undo() {
    if (state.history.length === 0) {
        Utils.showToast('No history to undo');
        return;
    }
    const prev = state.history.pop();
    state.colors = prev.colors;
    state.locked = prev.locked;
    renderFull();
    renderWCAG();
    Utils.showToast('↩ Undone');
}

/* =========================================
   RENDERING
   ========================================= */
function renderFull() {
    const fragment = document.createDocumentFragment();

    state.colors.forEach((c, idx) => {
        const strip = document.createElement('div');
        strip.className = `color-strip ${state.locked[idx] ? 'is-locked' : ''}`;
        strip.style.backgroundColor = c.hex;
        strip.dataset.index = idx;

        const textColor = Utils.getContrastYIQ(c.hex);
        const lockIcon  = state.locked[idx] ? Icons.locked : Icons.unlocked;

        // Contrast vs white and black for the badge
        const vsWhite = Utils.contrastRatio(c.hex, '#ffffff');
        const vsBlack = Utils.contrastRatio(c.hex, '#000000');
        const bestContrast = Math.max(parseFloat(vsWhite), parseFloat(vsBlack));
        const passAA = bestContrast >= 4.5;

        strip.innerHTML = `
            <div class="lock-indicator" style="color: ${textColor}">
                ${Icons.locked}
            </div>
            <div class="strip-actions" style="color: ${textColor}">
                <button class="action-btn" title="Lock Color">
                    ${lockIcon}
                </button>
            </div>
            <div class="strip-info font-mono" style="color: ${textColor}">
                <span class="hex-code">${c.hex}</span>
                <span class="hsl-code">${c.h}° ${c.s}% ${c.l}%</span>
                <span class="contrast-badge ${passAA ? 'pass' : 'fail'}">
                    ${bestContrast}:1 ${passAA ? '✓ AA' : '✗ AA'}
                </span>
            </div>
        `;

        fragment.appendChild(strip);
    });

    DOM.palette.innerHTML = '';
    DOM.palette.appendChild(fragment);
}

// NEW: Render WCAG contrast panel
function renderWCAG() {
    if (!DOM.wcagPanel) return;
    DOM.wcagPanel.innerHTML = '';

    const frag = document.createDocumentFragment();
    state.colors.forEach(c => {
        const vsWhite = Utils.contrastRatio(c.hex, '#ffffff');
        const vsBlack = Utils.contrastRatio(c.hex, '#000000');
        const bestRatio = Math.max(parseFloat(vsWhite), parseFloat(vsBlack));
        const passAA  = bestRatio >= 4.5;
        const passAAA = bestRatio >= 7.0;

        const card = document.createElement('div');
        card.className = 'wcag-card';
        card.innerHTML = `
            <div class="wcag-swatch" style="background:${c.hex}"></div>
            <div class="wcag-ratio">${bestRatio}:1</div>
            <div class="wcag-label ${passAA ? 'wcag-pass' : 'wcag-fail'} wcag-aa">
                AA ${passAA ? '✓' : '✗'}
            </div>
            <div class="wcag-label ${passAAA ? 'wcag-pass' : 'wcag-fail'}">
                AAA ${passAAA ? '✓' : '✗'}
            </div>
        `;
        frag.appendChild(card);
    });
    DOM.wcagPanel.appendChild(frag);
}

/* =========================================
   APP INTERACTIONS
   ========================================= */
const app = {
    toggleLock(idx) {
        state.locked[idx] = !state.locked[idx];
        const strip = DOM.palette.children[idx];
        if (strip) {
            const btn = strip.querySelector('.action-btn');
            if (state.locked[idx]) {
                strip.classList.add('is-locked');
                btn.innerHTML = Icons.locked;
            } else {
                strip.classList.remove('is-locked');
                btn.innerHTML = Icons.unlocked;
            }
        }
    },

    copy(hex) {
        navigator.clipboard.writeText(hex).catch(() => {
            // Fallback for older browsers
            const ta = document.createElement('textarea');
            ta.value = hex;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        });
        Utils.showToast(`Copied ${hex}`);
    },

    // NEW: Copy all colors as CSS custom properties
    copyCSSVars() {
        const vars = state.colors.map((c, i) =>
            `  --color-${i + 1}: ${c.hex}; /* HSL: ${c.h}° ${c.s}% ${c.l}% */`
        ).join('\n');
        const css = `:root {\n${vars}\n}`;

        navigator.clipboard.writeText(css).catch(() => {
            const ta = document.createElement('textarea');
            ta.value = css;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        });
        Utils.showToast('CSS Variables Copied!');
    },

    save() {
        state.saved.unshift({
            colors: [...state.colors],
            date: new Date().toLocaleDateString()
        });
        try {
            localStorage.setItem('palab_v4_saved', JSON.stringify(state.saved));
        } catch(e) {
            // Storage full or unavailable
        }
        app.renderSaved();
        Utils.showToast('Palette Saved ✓');
    },

    deleteSaved(e, idx) {
        e.stopPropagation();
        state.saved.splice(idx, 1);
        try {
            localStorage.setItem('palab_v4_saved', JSON.stringify(state.saved));
        } catch(e) {}
        app.renderSaved();
    },

    renderSaved() {
        DOM.savedList.innerHTML = '';
        if (state.saved.length === 0) {
            DOM.savedList.innerHTML = '<div class="text-muted" style="padding:16px; text-align:center;">No saved palettes yet.</div>';
            return;
        }
        const frag = document.createDocumentFragment();
        state.saved.forEach((p, idx) => {
            const item = document.createElement('div');
            item.className = 'saved-item';
            item.onclick = () => {
                state.colors = p.colors;
                state.locked.fill(false);
                renderFull();
                renderWCAG();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            };

            let miniHtml = '<div class="mini-preview">';
            p.colors.forEach(c => miniHtml += `<div class="mini-swatch" style="background:${c.hex}"></div>`);
            miniHtml += '</div>';

            item.innerHTML = `
                ${miniHtml}
                <span class="saved-date">${p.date}</span>
                <button class="delete-btn" title="Delete">×</button>
            `;
            item.querySelector('.delete-btn').onclick = (e) => app.deleteSaved(e, idx);
            frag.appendChild(item);
        });
        DOM.savedList.appendChild(frag);
    },

    export() {
        const cvs = document.getElementById('exportCanvas');
        const ctx = cvs.getContext('2d');
        cvs.width = 1500; cvs.height = 800;

        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, 1500, 800);

        const w = 1500 / 5;
        state.colors.forEach((c, i) => {
            ctx.fillStyle = c.hex;
            ctx.fillRect(i * w, 0, w, 650);
            ctx.fillStyle = Utils.getContrastYIQ(c.hex);
            ctx.font = 'bold 28px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(c.hex, i * w + w / 2, 710);
            ctx.font = '18px monospace';
            ctx.fillText(`${c.h}° ${c.s}% ${c.l}%`, i * w + w / 2, 738);
        });

        // Watermark
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('PaLab.', 1480, 790);

        const link = document.createElement('a');
        link.download = `PaLab-${Date.now()}.png`;
        link.href = cvs.toDataURL();
        link.click();
        Utils.showToast('Exported PNG!');
    }
};

/* =========================================
   IMAGE EXTRACTION
   ========================================= */
function extractColorsFromImage(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
        DOM.imgPreview.src = evt.target.result;
        DOM.imgPreview.style.display = 'block';
        DOM.imgPreview.onload = () => {
            const cvs = document.createElement('canvas');
            const ctx = cvs.getContext('2d');
            // Larger sample for better accuracy
            cvs.width = 150; cvs.height = 150;
            ctx.drawImage(DOM.imgPreview, 0, 0, 150, 150);
            const data = ctx.getImageData(0, 0, 150, 150).data;

            // Quantize colors into buckets for better sampling
            const buckets = {};
            for (let i = 0; i < data.length; i += 16) {
                const r = Math.round(data[i]     / 32) * 32;
                const g = Math.round(data[i + 1] / 32) * 32;
                const b = Math.round(data[i + 2] / 32) * 32;
                const key = `${r},${g},${b}`;
                buckets[key] = (buckets[key] || 0) + 1;
            }

            // Sort by frequency and take top 5
            const sorted = Object.entries(buckets)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([key]) => {
                    const [r, g, b] = key.split(',').map(Number);
                    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
                });

            DOM.extractedRow.innerHTML = '';
            const frag = document.createDocumentFragment();
            sorted.forEach(hex => {
                const d = document.createElement('div');
                d.className = 'extracted-swatch';
                d.style.backgroundColor = hex;
                d.title = hex;
                d.onclick = () => app.copy(hex);
                frag.appendChild(d);
            });
            DOM.extractedRow.appendChild(frag);
        };
    };
    reader.readAsDataURL(file);
}

/* =========================================
   EVENTS
   ========================================= */

// Palette click: lock or copy
DOM.palette.addEventListener('click', (e) => {
    const btn   = e.target.closest('.action-btn');
    const strip = e.target.closest('.color-strip');
    if (!strip) return;
    const idx = parseInt(strip.dataset.index, 10);
    if (btn) app.toggleLock(idx);
    else     app.copy(state.colors[idx].hex);
});

// Image upload
DOM.imgInput.addEventListener('change', (e) => extractColorsFromImage(e.target.files[0]));

// Drag & Drop on upload zone
const dropZone = document.getElementById('dropZone');
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    extractColorsFromImage(e.dataTransfer.files[0]);
});

// Buttons
document.getElementById('generateBtn').addEventListener('click', generate);
document.getElementById('saveBtn').addEventListener('click', app.save);
document.getElementById('exportBtn').addEventListener('click', app.export);
document.getElementById('copyCSSBtn').addEventListener('click', app.copyCSSVars);

// Theme toggle
document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('palab_theme', next); } catch(e) {}
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    // Ignore if typing in an input/select
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;

    if (e.code === 'Space') {
        e.preventDefault();
        generate();
    }
    // Ctrl+Z / Cmd+Z = undo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        undo();
    }
});

/* =========================================
   PWA — INSTALL PROMPT
   ========================================= */
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (DOM.installBtn) DOM.installBtn.classList.add('visible');
});

if (DOM.installBtn) {
    DOM.installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            DOM.installBtn.classList.remove('visible');
            Utils.showToast('App Installed!');
        }
        deferredInstallPrompt = null;
    });
}

/* =========================================
   INIT
   ========================================= */
(function init() {
    // Restore theme preference
    try {
        const savedTheme = localStorage.getItem('palab_theme');
        if (savedTheme) {
            document.documentElement.setAttribute('data-theme', savedTheme);
        } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.setAttribute('data-theme', 'dark');
        }
    } catch(e) {}

    generate();
    app.renderSaved();

    // Register Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {
            // SW registration failed (e.g. file:// protocol), silently ignore
        });
    }
})();
