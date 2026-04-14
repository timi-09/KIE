/* ════════════════════════════════════════════════════════════════════════════
   KIE.AI Studio — Client-Side Application Logic
   ════════════════════════════════════════════════════════════════════════════ */

(() => {
    'use strict';

    // ── Constants ────────────────────────────────────────────────────────────
    const API_BASE = 'https://api.kie.ai/api/v1/jobs';
    const STORAGE_KEYS = {
        apiKey:       'kie_api_key',
        tasks:        'kie_tasks',
        history:      'kie_history',
        pollInterval: 'kie_poll_interval',
    };

    // ── State ───────────────────────────────────────────────────────────────
    let state = {
        apiKey: '',
        tasks: [],          // active tasks being polled
        history: [],        // all tasks ever submitted
        pollInterval: 5000,
        pollTimer: null,
        uploadedFile: null,
        uploadedFileUrl: null,
    };

    // ── DOM Refs ─────────────────────────────────────────────────────────────
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const dom = {
        // Header
        apiStatus:       $('#api-status'),
        btnSettings:     $('#btn-settings'),

        // Input mode
        inputModeTabs:   $('#input-mode-tabs'),
        tabText:         $('#tab-text'),
        tabImage:        $('#tab-image'),
        tabVideo:        $('#tab-video'),
        tabAudio:        $('#tab-audio'),

        // Form
        modelSelect:     $('#model-select'),
        promptInput:     $('#prompt-input'),
        charCount:       $('#char-count'),
        aspectRatio:     $('#aspect-ratio'),
        duration:        $('#duration'),
        soundToggle:     $('#sound-toggle'),
        btnGenerate:     $('#btn-generate'),

        // Media upload
        mediaUploadGroup: $('#media-upload-group'),
        uploadZone:      $('#upload-zone'),
        fileInput:       $('#file-input'),
        uploadPreview:   $('#upload-preview'),
        previewImage:    $('#preview-image'),
        previewVideo:    $('#preview-video'),
        previewAudio:    $('#preview-audio'),
        btnRemoveMedia:  $('#btn-remove-media'),

        // Views
        viewTabs:        $('#view-tabs'),
        queueView:       $('#queue-view'),
        galleryView:     $('#gallery-view'),
        historyView:     $('#history-view'),
        queueEmpty:      $('#queue-empty'),
        galleryEmpty:    $('#gallery-empty'),
        historyEmpty:    $('#history-empty'),
        taskList:        $('#task-list'),
        galleryGrid:     $('#gallery-grid'),
        historyList:     $('#history-list'),
        queueBadge:      $('#queue-badge'),

        // Settings modal
        settingsModal:   $('#settings-modal'),
        apiKeyInput:     $('#api-key-input'),
        btnToggleKey:    $('#btn-toggle-key'),
        pollIntervalSel: $('#poll-interval'),
        btnSaveSettings: $('#btn-save-settings'),
        btnCloseSettings: $('#btn-close-settings'),
        btnClearData:    $('#btn-clear-data'),

        // Preview modal
        previewModal:    $('#preview-modal'),
        previewTitle:    $('#preview-title'),
        modalVideo:      $('#modal-video'),
        previewDetails:  $('#preview-details'),
        btnDownload:     $('#btn-download'),
        btnClosePreview: $('#btn-close-preview'),

        // Toasts
        toastContainer:  $('#toast-container'),
    };

    // ── Initialization ───────────────────────────────────────────────────────
    function init() {
        loadState();
        updateApiStatus();
        bindEvents();
        renderQueue();
        renderGallery();
        renderHistory();
        startPolling();
    }

    function loadState() {
        state.apiKey       = localStorage.getItem(STORAGE_KEYS.apiKey) || '';
        state.tasks        = JSON.parse(localStorage.getItem(STORAGE_KEYS.tasks) || '[]');
        state.history      = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
        state.pollInterval = parseInt(localStorage.getItem(STORAGE_KEYS.pollInterval) || '5000', 10);
    }

    function saveState() {
        localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(state.tasks));
        localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
    }

    // ── Event Bindings ──────────────────────────────────────────────────────
    function bindEvents() {
        // Settings
        dom.btnSettings.addEventListener('click', openSettings);
        dom.btnCloseSettings.addEventListener('click', closeSettings);
        dom.settingsModal.addEventListener('click', (e) => { if (e.target === dom.settingsModal) closeSettings(); });
        dom.btnSaveSettings.addEventListener('click', saveSettings);
        dom.btnToggleKey.addEventListener('click', toggleKeyVisibility);
        dom.btnClearData.addEventListener('click', clearAllData);

        // Input mode tabs
        dom.inputModeTabs.addEventListener('click', (e) => {
            const tab = e.target.closest('.tab');
            if (!tab) return;
            $$('#input-mode-tabs .tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            const mode = tab.dataset.mode;
            handleInputModeChange(mode);
        });

        // View tabs
        dom.viewTabs.addEventListener('click', (e) => {
            const tab = e.target.closest('.view-tab');
            if (!tab) return;
            $$('.view-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            $$('.view').forEach(v => v.classList.remove('active'));
            $(`#${tab.dataset.view}-view`).classList.add('active');
        });

        // Prompt
        dom.promptInput.addEventListener('input', () => {
            dom.charCount.textContent = `${dom.promptInput.value.length} / 2000`;
        });

        // Generate
        dom.btnGenerate.addEventListener('click', handleGenerate);

        // Media upload
        dom.uploadZone.addEventListener('click', () => dom.fileInput.click());
        dom.fileInput.addEventListener('change', handleFileSelect);
        dom.uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); dom.uploadZone.classList.add('drag-over'); });
        dom.uploadZone.addEventListener('dragleave', () => dom.uploadZone.classList.remove('drag-over'));
        dom.uploadZone.addEventListener('drop', handleFileDrop);
        dom.btnRemoveMedia.addEventListener('click', removeMedia);

        // Preview modal
        dom.btnClosePreview.addEventListener('click', closePreview);
        dom.previewModal.addEventListener('click', (e) => { if (e.target === dom.previewModal) closePreview(); });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (!dom.settingsModal.classList.contains('hidden')) closeSettings();
                if (!dom.previewModal.classList.contains('hidden')) closePreview();
            }
        });
    }

    // ── Input Mode ──────────────────────────────────────────────────────────
    function handleInputModeChange(mode) {
        if (mode === 'text') {
            dom.mediaUploadGroup.classList.add('hidden');
        } else {
            dom.mediaUploadGroup.classList.remove('hidden');
            // Update file input accept attribute
            const accepts = {
                image: 'image/*',
                video: 'video/*',
                audio: 'audio/*',
            };
            dom.fileInput.setAttribute('accept', accepts[mode] || '*/*');
        }
        updateModelOptions(mode);
    }

    function updateModelOptions(mode) {
        const modelSelect = dom.modelSelect;
        const options = {
            text: `
                <optgroup label="── Kling ──">
                    <option value="kling-2.6/text-to-video" selected>Kling 2.6 — Text to Video</option>
                    <option value="kling-3.0">Kling 3.0</option>
                </optgroup>
                <optgroup label="── Sora2 ──">
                    <option value="sora2/text-to-video">Sora2 — Text to Video</option>
                    <option value="sora2-pro/text-to-video">Sora2 Pro — Text to Video</option>
                </optgroup>
                <optgroup label="── Hailuo ──">
                    <option value="hailuo-pro/text-to-video">Hailuo Pro — Text to Video</option>
                    <option value="hailuo-standard/text-to-video">Hailuo Standard — Text to Video</option>
                </optgroup>
                <optgroup label="── Wan ──">
                    <option value="wan-2.7/text-to-video">Wan 2.7 — Text to Video</option>
                </optgroup>
                <optgroup label="── Grok Imagine ──">
                    <option value="grok-imagine/text-to-video">Grok Imagine — Text to Video</option>
                </optgroup>
                <optgroup label="── Seedance ──">
                    <option value="seedance-2.0">Seedance 2.0</option>
                    <option value="seedance-2.0-fast">Seedance 2.0 Fast</option>
                </optgroup>
            `,
            image: `
                <optgroup label="── Kling ──">
                    <option value="kling-2.6/image-to-video" selected>Kling 2.6 — Image to Video</option>
                </optgroup>
                <optgroup label="── Sora2 ──">
                    <option value="sora2/image-to-video">Sora2 — Image to Video</option>
                    <option value="sora2-pro/image-to-video">Sora2 Pro — Image to Video</option>
                </optgroup>
                <optgroup label="── Hailuo ──">
                    <option value="hailuo-pro/image-to-video">Hailuo Pro — Image to Video</option>
                </optgroup>
                <optgroup label="── Wan ──">
                    <option value="wan-2.7/image-to-video">Wan 2.7 — Image to Video</option>
                </optgroup>
                <optgroup label="── Grok Imagine ──">
                    <option value="grok-imagine/image-to-video">Grok Imagine — Image to Video</option>
                </optgroup>
            `,
            video: `
                <optgroup label="── Wan ──">
                    <option value="wan-2.6/video-to-video" selected>Wan 2.6 — Video to Video</option>
                </optgroup>
                <optgroup label="── Topaz ──">
                    <option value="topaz/video-upscale">Topaz — Video Upscale</option>
                </optgroup>
                <optgroup label="── Grok Imagine ──">
                    <option value="grok-imagine/upscale">Grok Imagine — Video Upscale</option>
                </optgroup>
            `,
            audio: `
                <optgroup label="── Wan ──">
                    <option value="wan-2.2-a14b/speech-to-video-turbo" selected>Wan 2.2 — Speech to Video</option>
                </optgroup>
                <optgroup label="── Infinitalk ──">
                    <option value="infinitalk/from-audio">Infinitalk — From Audio</option>
                </optgroup>
            `,
        };
        modelSelect.innerHTML = options[mode] || options.text;
    }

    // ── Media Upload ────────────────────────────────────────────────────────
    function handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) processUpload(file);
    }

    function handleFileDrop(e) {
        e.preventDefault();
        dom.uploadZone.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file) processUpload(file);
    }

    function processUpload(file) {
        state.uploadedFile = file;

        // Hide upload zone, show preview
        dom.uploadZone.classList.add('hidden');
        dom.uploadPreview.classList.remove('hidden');

        // Clear all previews
        dom.previewImage.classList.add('hidden');
        dom.previewVideo.classList.add('hidden');
        dom.previewAudio.classList.add('hidden');

        const url = URL.createObjectURL(file);
        state.uploadedFileUrl = url;

        if (file.type.startsWith('image/')) {
            dom.previewImage.src = url;
            dom.previewImage.classList.remove('hidden');
        } else if (file.type.startsWith('video/')) {
            dom.previewVideo.src = url;
            dom.previewVideo.classList.remove('hidden');
        } else if (file.type.startsWith('audio/')) {
            dom.previewAudio.src = url;
            dom.previewAudio.classList.remove('hidden');
        }

        toast('info', `File "${file.name}" loaded`);
    }

    function removeMedia() {
        if (state.uploadedFileUrl) URL.revokeObjectURL(state.uploadedFileUrl);
        state.uploadedFile = null;
        state.uploadedFileUrl = null;
        dom.uploadZone.classList.remove('hidden');
        dom.uploadPreview.classList.add('hidden');
        dom.fileInput.value = '';
    }

    // ── Settings ────────────────────────────────────────────────────────────
    function openSettings() {
        dom.apiKeyInput.value = state.apiKey;
        dom.pollIntervalSel.value = state.pollInterval;
        dom.settingsModal.classList.remove('hidden');
    }

    function closeSettings() {
        dom.settingsModal.classList.add('hidden');
    }

    function saveSettings() {
        state.apiKey = dom.apiKeyInput.value.trim();
        state.pollInterval = parseInt(dom.pollIntervalSel.value, 10);
        localStorage.setItem(STORAGE_KEYS.apiKey, state.apiKey);
        localStorage.setItem(STORAGE_KEYS.pollInterval, state.pollInterval);
        updateApiStatus();
        restartPolling();
        closeSettings();
        toast('success', 'Settings saved');
    }

    function toggleKeyVisibility() {
        dom.apiKeyInput.type = dom.apiKeyInput.type === 'password' ? 'text' : 'password';
    }

    function clearAllData() {
        if (!confirm('This will clear all saved tasks, history, and your API key. Continue?')) return;
        localStorage.removeItem(STORAGE_KEYS.apiKey);
        localStorage.removeItem(STORAGE_KEYS.tasks);
        localStorage.removeItem(STORAGE_KEYS.history);
        state.apiKey = '';
        state.tasks = [];
        state.history = [];
        updateApiStatus();
        renderQueue();
        renderGallery();
        renderHistory();
        closeSettings();
        toast('info', 'All data cleared');
    }

    function updateApiStatus() {
        if (state.apiKey) {
            dom.apiStatus.classList.add('connected');
            dom.apiStatus.querySelector('.status-text').textContent = 'Connected';
        } else {
            dom.apiStatus.classList.remove('connected');
            dom.apiStatus.querySelector('.status-text').textContent = 'No API Key';
        }
    }

    // ── Task Generation ─────────────────────────────────────────────────────
    async function handleGenerate() {
        const prompt = dom.promptInput.value.trim();
        if (!prompt) {
            toast('warning', 'Please enter a prompt');
            dom.promptInput.focus();
            return;
        }
        if (!state.apiKey) {
            toast('error', 'Please set your API key in Settings');
            openSettings();
            return;
        }

        const model     = dom.modelSelect.value;
        const ratio     = dom.aspectRatio.value;
        const duration  = dom.duration.value;
        const sound     = dom.soundToggle.checked;
        const activeTab = document.querySelector('#input-mode-tabs .tab.active')?.dataset.mode || 'text';

        // Build request body
        const body = {
            model: model,
            input: {
                prompt: prompt,
                aspect_ratio: ratio,
                duration: duration,
                sound: sound,
            }
        };

        // If there's an uploaded file and mode is not text, convert to base64
        if (state.uploadedFile && activeTab !== 'text') {
            try {
                const base64 = await fileToBase64(state.uploadedFile);
                if (activeTab === 'image') {
                    body.input.image = base64;
                } else if (activeTab === 'video') {
                    body.input.video = base64;
                } else if (activeTab === 'audio') {
                    body.input.audio = base64;
                }
            } catch (err) {
                toast('error', 'Failed to process uploaded file');
                return;
            }
        }

        // Disable button
        dom.btnGenerate.disabled = true;
        dom.btnGenerate.innerHTML = '<span class="spinner"></span>Submitting...';

        try {
            const res = await fetch(`${API_BASE}/createTask`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${state.apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });

            const data = await res.json();

            if (data.code === 200 && data.data?.taskId) {
                const task = {
                    taskId:    data.data.taskId,
                    model:     model,
                    prompt:    prompt,
                    state:     'pending',
                    createdAt: Date.now(),
                    resultUrls: [],
                    aspectRatio: ratio,
                    duration:  duration,
                };
                state.tasks.push(task);
                state.history.unshift({ ...task });
                saveState();
                renderQueue();
                renderHistory();
                updateQueueBadge();

                // Clear prompt
                dom.promptInput.value = '';
                dom.charCount.textContent = '0 / 2000';

                toast('success', `Task submitted! ID: ${task.taskId.slice(-8)}`);

                // Switch to queue view
                $$('.view-tab').forEach(t => t.classList.remove('active'));
                $('#view-queue').classList.add('active');
                $$('.view').forEach(v => v.classList.remove('active'));
                dom.queueView.classList.add('active');
            } else {
                toast('error', data.msg || 'Failed to create task');
            }
        } catch (err) {
            console.error('Generate error:', err);
            toast('error', `Request failed: ${err.message}`);
        }

        dom.btnGenerate.disabled = false;
        dom.btnGenerate.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            Generate Video
        `;
    }

    // ── Polling ─────────────────────────────────────────────────────────────
    function startPolling() {
        if (state.pollTimer) clearInterval(state.pollTimer);
        state.pollTimer = setInterval(pollActiveTasks, state.pollInterval);
        // Also poll immediately
        pollActiveTasks();
    }

    function restartPolling() {
        startPolling();
    }

    async function pollActiveTasks() {
        const activeTasks = state.tasks.filter(t => t.state !== 'success' && t.state !== 'failed');
        if (activeTasks.length === 0 || !state.apiKey) return;

        for (const task of activeTasks) {
            try {
                const res = await fetch(`${API_BASE}/recordInfo?taskId=${task.taskId}`, {
                    headers: { 'Authorization': `Bearer ${state.apiKey}` },
                });
                const data = await res.json();

                if (data.code === 200 && data.data) {
                    const prev = task.state;
                    task.state = data.data.state || task.state;

                    if (task.state === 'success') {
                        // Parse result URLs
                        try {
                            const result = JSON.parse(data.data.resultJson || '{}');
                            task.resultUrls = result.resultUrls || [];
                        } catch { task.resultUrls = []; }

                        task.costTime = data.data.costTime;
                        task.completeTime = data.data.completeTime;

                        // Update history entry
                        const histIdx = state.history.findIndex(h => h.taskId === task.taskId);
                        if (histIdx !== -1) {
                            state.history[histIdx] = { ...task };
                        }

                        saveState();
                        renderQueue();
                        renderGallery();
                        renderHistory();
                        updateQueueBadge();

                        if (prev !== 'success') {
                            toast('success', `Video ready! "${task.prompt.slice(0, 40)}..."`);
                        }
                    } else if (task.state === 'failed') {
                        task.failMsg = data.data.failMsg || 'Unknown error';

                        const histIdx = state.history.findIndex(h => h.taskId === task.taskId);
                        if (histIdx !== -1) {
                            state.history[histIdx] = { ...task };
                        }

                        saveState();
                        renderQueue();
                        renderHistory();
                        updateQueueBadge();

                        if (prev !== 'failed') {
                            toast('error', `Task failed: ${task.failMsg}`);
                        }
                    } else {
                        // Still processing — update render
                        saveState();
                        renderQueue();
                    }
                }
            } catch (err) {
                console.warn(`Poll error for ${task.taskId}:`, err);
            }
        }
    }

    // ── Rendering: Queue ────────────────────────────────────────────────────
    function renderQueue() {
        const active = state.tasks.filter(t => t.state !== 'success' && t.state !== 'failed');
        const completed = state.tasks.filter(t => t.state === 'success' || t.state === 'failed');

        if (state.tasks.length === 0) {
            dom.queueEmpty.classList.remove('hidden');
            dom.taskList.innerHTML = '';
            return;
        }

        dom.queueEmpty.classList.add('hidden');

        const allTasks = [...active, ...completed.slice(0, 5)]; // Show active + last 5 completed
        dom.taskList.innerHTML = allTasks.map(task => {
            const stateClass = task.state === 'success' ? 'success' :
                               task.state === 'failed' ? 'failed' :
                               task.state === 'processing' ? 'running' : 'pending';

            const statusIcon = task.state === 'success' ? '✓' :
                               task.state === 'failed' ? '✗' : '◉';

            const statusText = task.state === 'success' ? 'Completed' :
                               task.state === 'failed' ? 'Failed' :
                               task.state === 'processing' ? 'Processing' : 'Queued';

            const timeAgo = formatTimeAgo(task.createdAt);

            let actionBtn = '';
            if (task.state === 'success' && task.resultUrls.length > 0) {
                actionBtn = `<button class="btn btn-xs btn-primary" onclick="window.__openPreview('${task.taskId}')">View</button>`;
            }

            return `
                <div class="task-card state-${stateClass}">
                    <div class="task-card-header">
                        <span class="task-card-model">${formatModel(task.model)}</span>
                        <span class="task-card-time">${timeAgo}</span>
                    </div>
                    <div class="task-card-prompt">${escapeHtml(task.prompt)}</div>
                    <div class="task-card-footer">
                        <span class="task-status ${stateClass}">
                            ${statusIcon} ${statusText}${(stateClass === 'pending' || stateClass === 'running') ? '<span class="status-dots"></span>' : ''}
                        </span>
                        <div class="task-progress">
                            <div class="task-progress-bar ${(stateClass === 'pending' || stateClass === 'running') ? 'indeterminate' : ''}"
                                 style="width: ${task.state === 'success' ? '100' : task.state === 'failed' ? '100' : '0'}%">
                            </div>
                        </div>
                        ${actionBtn}
                    </div>
                </div>
            `;
        }).join('');

        updateQueueBadge();
    }

    // ── Rendering: Gallery ──────────────────────────────────────────────────
    function renderGallery() {
        const completed = state.tasks.filter(t => t.state === 'success' && t.resultUrls.length > 0);

        // Also include completed from history
        const historyCompleted = state.history.filter(h =>
            h.state === 'success' && h.resultUrls && h.resultUrls.length > 0
        );

        // Merge and deduplicate
        const allCompleted = [...completed];
        historyCompleted.forEach(h => {
            if (!allCompleted.find(c => c.taskId === h.taskId)) {
                allCompleted.push(h);
            }
        });

        // Sort by createdAt descending
        allCompleted.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        if (allCompleted.length === 0) {
            dom.galleryEmpty.classList.remove('hidden');
            dom.galleryGrid.innerHTML = '';
            return;
        }

        dom.galleryEmpty.classList.add('hidden');
        dom.galleryGrid.innerHTML = allCompleted.map(task => `
            <div class="gallery-card" onclick="window.__openPreview('${task.taskId}')">
                <div class="gallery-card-video">
                    <video src="${task.resultUrls[0]}" muted preload="metadata"
                           onmouseenter="this.play()" onmouseleave="this.pause();this.currentTime=0;"></video>
                    <div class="gallery-card-play">
                        <svg viewBox="0 0 24 24" fill="white" stroke="none"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                    </div>
                </div>
                <div class="gallery-card-info">
                    <span class="task-card-model">${formatModel(task.model)}</span>
                    <p>${escapeHtml(task.prompt)}</p>
                    <div class="gallery-date">${new Date(task.createdAt).toLocaleDateString()}</div>
                </div>
            </div>
        `).join('');
    }

    // ── Rendering: History ──────────────────────────────────────────────────
    function renderHistory() {
        if (state.history.length === 0) {
            dom.historyEmpty.classList.remove('hidden');
            dom.historyList.innerHTML = '';
            return;
        }

        dom.historyEmpty.classList.add('hidden');
        dom.historyList.innerHTML = state.history.slice(0, 50).map(task => {
            const stateClass = task.state === 'success' ? 'success' :
                               task.state === 'failed' ? 'failed' : 'pending';
            const icon = task.state === 'success' ? '✓' :
                         task.state === 'failed' ? '✗' : '◎';

            return `
                <div class="history-item" onclick="window.__openPreview('${task.taskId}')">
                    <div class="history-item-icon ${stateClass}">${icon}</div>
                    <div class="history-item-body">
                        <div class="prompt-text">${escapeHtml(task.prompt)}</div>
                        <div class="meta-text">${formatModel(task.model)} · ${formatTimeAgo(task.createdAt)}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // ── Preview Modal ───────────────────────────────────────────────────────
    window.__openPreview = function(taskId) {
        // Find in tasks or history
        const task = state.tasks.find(t => t.taskId === taskId) ||
                     state.history.find(h => h.taskId === taskId);
        if (!task) return;

        if (task.state !== 'success' || !task.resultUrls || task.resultUrls.length === 0) {
            toast('info', 'Video not ready yet');
            return;
        }

        dom.previewTitle.textContent = formatModel(task.model);
        dom.modalVideo.src = task.resultUrls[0];
        dom.btnDownload.href = task.resultUrls[0];

        dom.previewDetails.innerHTML = `
            <p><strong>Prompt:</strong> ${escapeHtml(task.prompt)}</p>
            <p><strong>Model:</strong> ${task.model}</p>
            <p><strong>Created:</strong> ${new Date(task.createdAt).toLocaleString()}</p>
            ${task.costTime ? `<p><strong>Generation Time:</strong> ${(task.costTime / 1000).toFixed(1)}s</p>` : ''}
        `;

        dom.previewModal.classList.remove('hidden');
    };

    function closePreview() {
        dom.previewModal.classList.add('hidden');
        dom.modalVideo.pause();
        dom.modalVideo.src = '';
    }

    // ── Queue Badge ─────────────────────────────────────────────────────────
    function updateQueueBadge() {
        const active = state.tasks.filter(t => t.state !== 'success' && t.state !== 'failed').length;
        dom.queueBadge.textContent = active;
        dom.queueBadge.style.display = active > 0 ? 'inline-flex' : 'none';
    }

    // ── Toast System ────────────────────────────────────────────────────────
    function toast(type, message) {
        const icons = {
            success: '✓',
            error:   '✗',
            info:    'ℹ',
            warning: '⚠',
        };

        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.innerHTML = `
            <span class="toast-icon">${icons[type] || 'ℹ'}</span>
            <span>${escapeHtml(message)}</span>
        `;
        dom.toastContainer.appendChild(el);

        setTimeout(() => {
            el.classList.add('closing');
            setTimeout(() => el.remove(), 300);
        }, 4000);
    }

    // ── Utilities ───────────────────────────────────────────────────────────
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function formatModel(model) {
        // e.g. "kling-2.6/text-to-video" → "Kling 2.6"
        const map = {
            'kling-2.6/text-to-video': 'Kling 2.6',
            'kling-2.6/image-to-video': 'Kling 2.6 I2V',
            'kling-3.0': 'Kling 3.0',
            'sora2/text-to-video': 'Sora2',
            'sora2/image-to-video': 'Sora2 I2V',
            'sora2-pro/text-to-video': 'Sora2 Pro',
            'sora2-pro/image-to-video': 'Sora2 Pro I2V',
            'hailuo-pro/text-to-video': 'Hailuo Pro',
            'hailuo-pro/image-to-video': 'Hailuo Pro I2V',
            'hailuo-standard/text-to-video': 'Hailuo Std',
            'wan-2.7/text-to-video': 'Wan 2.7',
            'wan-2.7/image-to-video': 'Wan 2.7 I2V',
            'wan-2.6/video-to-video': 'Wan 2.6 V2V',
            'grok-imagine/text-to-video': 'Grok',
            'grok-imagine/image-to-video': 'Grok I2V',
            'grok-imagine/upscale': 'Grok Upscale',
            'seedance-2.0': 'Seedance 2.0',
            'seedance-2.0-fast': 'Seedance Fast',
            'topaz/video-upscale': 'Topaz',
            'infinitalk/from-audio': 'Infinitalk',
            'wan-2.2-a14b/speech-to-video-turbo': 'Wan Speech',
        };
        return map[model] || model.split('/').pop().replace(/-/g, ' ');
    }

    function formatTimeAgo(ts) {
        const diff = Date.now() - ts;
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Just now';
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        return `${days}d ago`;
    }

    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // ── Boot ────────────────────────────────────────────────────────────────
    init();
})();
