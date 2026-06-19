/**
 * TemplateCraft Studio - Script Logic
 * Client-side template parsing, dynamic variable form syncing,
 * preview compilation, input validation, and localStorage persistence.
 */

// --- Application Presets ---
const PRESETS = {
    'welcome-email': `Hi {{name}},\n\nWelcome to {{company_name}}! We are thrilled to have you join our {{department}} team as a {{job_title}}.\n\nYour official start date is set for {{start_date}}.\n\nBest regards,\n{{sender_name}}`,
    
    'shipping-conf': `Dear {{customer_name}},\n\nGreat news! Your order {{order_id}} has been shipped via {{carrier}} on {{ship_date}}.\n\nYou can track your package using the tracking link: {{tracking_url}}\n\nThank you for choosing {{company_name}}!`,
    
    'project-update': `Project Status Update: {{project_name}}\n\nHello {{stakeholder_name}},\n\nAs of {{update_date}}, the status of project {{project_name}} is {{project_status}}.\n\nKey accomplishments this period:\n- {{accomplishment_1}}\n- {{accomplishment_2}}\n\nOur next milestone is "{{next_milestone}}", targeted for {{milestone_date}}.\n\nFeel free to reach out if you have any questions.\n\nBest,\n{{manager_name}}`
};

// --- Application State ---
const state = {
    template: '',
    variables: {}, // key-value map: { variable_name: current_value }
    theme: 'dark', // 'dark' | 'light'
    isCompiled: false
};

// --- DOM Elements ---
const elements = {
    templateEditor: document.getElementById('template-editor'),
    charCounter: document.getElementById('char-counter'),
    presetSelect: document.getElementById('preset-select'),
    themeToggle: document.getElementById('theme-toggle'),
    variablesCount: document.getElementById('variables-count'),
    variableSearch: document.getElementById('variable-search'),
    placeholdersForm: document.getElementById('placeholders-form'),
    placeholdersEmpty: document.getElementById('placeholders-empty'),
    previewOutput: document.getElementById('preview-output'),
    previewEmpty: document.getElementById('preview-empty'),
    previewStatus: document.getElementById('preview-status'),
    btnDetect: document.getElementById('btn-detect'),
    btnPreview: document.getElementById('btn-preview'),
    btnCopy: document.getElementById('btn-copy'),
    btnClear: document.getElementById('btn-clear'),
    toastContainer: document.getElementById('toast-container')
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // Initialise Lucide icons
    if (window.lucide) {
        window.lucide.createIcons();
    }
    
    loadStateFromStorage();
    setupEventListeners();
});

// --- Event Listeners Setup ---
function setupEventListeners() {
    // Live template parsing with simple debounce
    let parseTimeout;
    elements.templateEditor.addEventListener('input', () => {
        clearTimeout(parseTimeout);
        parseTimeout = setTimeout(syncPlaceholders, 150);
    });

    // Preset selection change
    elements.presetSelect.addEventListener('change', (e) => {
        const presetKey = e.target.value;
        if (PRESETS[presetKey]) {
            loadPreset(PRESETS[presetKey]);
        }
    });

    // Theme toggling
    elements.themeToggle.addEventListener('click', toggleTheme);

    // Variable search/filtering
    elements.variableSearch.addEventListener('input', (e) => {
        renderPlaceholderInputs(e.target.value.trim().toLowerCase());
    });

    // Control buttons
    elements.btnDetect.addEventListener('click', forcePlaceholderSync);
    elements.btnPreview.addEventListener('click', handlePreviewAction);
    elements.btnCopy.addEventListener('click', copyToClipboard);
    elements.btnClear.addEventListener('click', handleClearAction);
}

// --- Theme Management ---
function toggleTheme() {
    const activeTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = activeTheme === 'light' ? 'dark' : 'light';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    state.theme = newTheme;
    localStorage.setItem('templatecraft_theme', newTheme);
    
    showToast(`Switched to ${newTheme} theme`, 'info');
}

// --- Regex Variable Parser ---
/**
 * Scans the template text and extracts unique placeholder variables.
 * Preserves the order of their appearance in the text.
 * Matches: {{variable_name}}, {{ variable }}, etc.
 */
function extractPlaceholders(text) {
    const regex = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;
    const detected = [];
    let match;
    
    while ((match = regex.exec(text)) !== null) {
        const varName = match[1];
        if (!detected.includes(varName)) {
            detected.push(varName);
        }
    }
    return detected;
}

// --- Sync State & DOM Fields ---
/**
 * Automatically runs on textarea changes to update the inputs form.
 * To protect user input focus, it only re-renders the list when keys are added/removed.
 */
function syncPlaceholders() {
    const text = elements.templateEditor.value;
    state.template = text;
    
    const detected = extractPlaceholders(text);
    const existingKeys = Object.keys(state.variables);
    
    // Check if the list of keys changed
    const hasChanged = detected.length !== existingKeys.length || 
                       detected.some((v, idx) => existingKeys[idx] !== v);
    
    if (hasChanged) {
        const updatedVariables = {};
        detected.forEach(v => {
            // Carry over old values if available, else blank
            updatedVariables[v] = state.variables[v] || '';
        });
        state.variables = updatedVariables;
        
        renderPlaceholderInputs(elements.variableSearch.value.trim().toLowerCase());
    }
    
    // Update simple visual counts
    elements.charCounter.textContent = `${text.length} character${text.length !== 1 ? 's' : ''}`;
    elements.variablesCount.textContent = `${detected.length} Detected`;
    
    // Toggle placeholder list visibility / empty states
    if (detected.length > 0) {
        elements.placeholdersEmpty.style.display = 'none';
        document.getElementById('search-box-wrapper').style.display = 'block';
    } else {
        elements.placeholdersEmpty.style.display = 'flex';
        document.getElementById('search-box-wrapper').style.display = 'none';
    }
    
    setPreviewOutOfSync();
    saveStateToStorage();
}

/**
 * Creates and renders form inputs for variables in the DOM.
 */
function renderPlaceholderInputs(filterQuery = '') {
    const keys = Object.keys(state.variables);
    
    // Remove previous elements except empty state
    const cards = elements.placeholdersForm.querySelectorAll('.placeholder-field-card');
    cards.forEach(card => card.remove());
    
    if (keys.length === 0) {
        return;
    }
    
    keys.forEach(key => {
        // Skip if query filter mismatch
        if (filterQuery && !key.toLowerCase().includes(filterQuery)) {
            return;
        }
        
        const val = state.variables[key];
        const isFilled = val.trim().length > 0;
        const statusClass = isFilled ? 'status-filled' : 'status-empty';
        
        const card = document.createElement('div');
        card.className = 'placeholder-field-card';
        card.dataset.varKey = key;
        
        card.innerHTML = `
            <div class="placeholder-header">
                <label for="input-${key}">
                    <span class="status-dot ${statusClass}" id="dot-${key}"></span>
                    ${key.replace(/_/g, ' ')}
                </label>
                <span class="placeholder-warning">Value is required</span>
            </div>
            <div class="placeholder-input-wrapper">
                <input 
                    type="text" 
                    id="input-${key}" 
                    value="${escapeHTML(val)}" 
                    placeholder="Enter value for ${key.replace(/_/g, ' ')}..."
                    autocomplete="off"
                />
            </div>
        `;
        
        // Input change listener to update state in real-time
        const input = card.querySelector('input');
        input.addEventListener('input', (e) => {
            const newVal = e.target.value;
            state.variables[key] = newVal;
            
            // Toggle visual filled indicators
            const dot = card.querySelector(`#dot-${key}`);
            if (newVal.trim().length > 0) {
                dot.className = 'status-dot status-filled';
                card.classList.remove('invalid');
            } else {
                dot.className = 'status-dot status-empty';
            }
            
            setPreviewOutOfSync();
            saveStateToStorage();
        });
        
        elements.placeholdersForm.appendChild(card);
    });
}

// --- Preview Generation & Compilation ---
function setPreviewOutOfSync() {
    state.isCompiled = false;
    elements.btnCopy.disabled = true;
    
    // Reset status badges back to Draft
    elements.previewStatus.className = 'status-indicator';
    elements.previewStatus.querySelector('.status-text').textContent = 'Draft';
}

function handlePreviewAction() {
    const keys = Object.keys(state.variables);
    
    // Handle edge case where no template text is present
    if (!state.template.trim()) {
        showToast('Please enter template text before generating a preview.', 'warning');
        elements.templateEditor.focus();
        return;
    }
    
    // Validation: check for empty inputs
    const emptyKeys = keys.filter(k => state.variables[k].trim() === '');
    
    if (emptyKeys.length > 0) {
        // Show validation warnings on the dynamic cards
        emptyKeys.forEach((key, index) => {
            const card = elements.placeholdersForm.querySelector(`[data-var-key="${key}"]`);
            if (card) {
                card.classList.add('invalid');
                
                // Focus the first empty field
                if (index === 0) {
                    const input = card.querySelector('input');
                    if (input) input.focus();
                }
            }
        });
        
        showToast('Please fill out all placeholders to compile.', 'warning');
        return;
    }
    
    // Compile and render HTML Preview
    let compiledHTML = escapeHTML(state.template);
    
    // Perform replacement with highlighted span tags
    compiledHTML = compiledHTML.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (match, varName) => {
        const val = state.variables[varName];
        return val !== undefined ? `<span class="preview-filled-value">${escapeHTML(val)}</span>` : match;
    });
    
    elements.previewOutput.innerHTML = compiledHTML;
    elements.previewOutput.style.display = 'block';
    elements.previewEmpty.style.display = 'none';
    
    // Update status labels
    elements.previewStatus.className = 'status-indicator compiled';
    elements.previewStatus.querySelector('.status-text').textContent = 'Compiled';
    
    // Enable copies
    elements.btnCopy.disabled = false;
    state.isCompiled = true;
    
    showToast('Preview compiled successfully!', 'success');
}

// --- Copy to Clipboard ---
function copyToClipboard() {
    if (!state.isCompiled) {
        showToast('Please compile the preview before copying.', 'warning');
        return;
    }
    
    // Generate clean text without HTML span elements
    const cleanText = state.template.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (match, varName) => {
        const val = state.variables[varName];
        return val !== undefined ? val : match;
    });
    
    navigator.clipboard.writeText(cleanText)
        .then(() => {
            showToast('Copied successfully!', 'success');
        })
        .catch(err => {
            console.error('Copy failed: ', err);
            showToast('Failed to copy to clipboard.', 'warning');
        });
}

// --- Presets loader ---
function loadPreset(presetText) {
    elements.templateEditor.value = presetText;
    state.variables = {};
    elements.variableSearch.value = '';
    
    syncPlaceholders();
    
    // Set preview block to empty status
    elements.previewOutput.style.display = 'none';
    elements.previewEmpty.style.display = 'flex';
    setPreviewOutOfSync();
    
    showToast('Preset template loaded.', 'info');
}

// --- Clear Form ---
function handleClearAction() {
    elements.templateEditor.value = '';
    state.template = '';
    state.variables = {};
    elements.variableSearch.value = '';
    
    // Clear selections
    elements.presetSelect.value = '';
    
    syncPlaceholders();
    
    // Wipe preview outputs
    elements.previewOutput.style.display = 'none';
    elements.previewEmpty.style.display = 'flex';
    setPreviewOutOfSync();
    
    showToast('Workspace cleared.', 'info');
}

// --- Force Detection Actions ---
function forcePlaceholderSync() {
    syncPlaceholders();
    const keys = Object.keys(state.variables);
    
    if (keys.length > 0) {
        showToast(`Placeholder scan complete. Found ${keys.length} variable(s).`, 'success');
        // Auto-focus the first placeholder input field to promote usability
        const firstCard = elements.placeholdersForm.querySelector('.placeholder-field-card input');
        if (firstCard) firstCard.focus();
    } else {
        showToast('No placeholder tags (e.g. {{name}}) detected in template.', 'info');
    }
}

// --- Storage Persistence ---
function saveStateToStorage() {
    try {
        localStorage.setItem('templatecraft_template', state.template);
        localStorage.setItem('templatecraft_values', JSON.stringify(state.variables));
    } catch (e) {
        console.warn('Unable to write to localStorage: ', e);
    }
}

function loadStateFromStorage() {
    try {
        // Theme setting
        const storedTheme = localStorage.getItem('templatecraft_theme');
        if (storedTheme) {
            state.theme = storedTheme;
            document.documentElement.setAttribute('data-theme', storedTheme);
        } else {
            // Default check system match
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            state.theme = prefersDark ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', state.theme);
        }
        
        // Template & placeholder values
        const storedTemplate = localStorage.getItem('templatecraft_template');
        const storedValues = localStorage.getItem('templatecraft_values');
        
        if (storedTemplate !== null) {
            elements.templateEditor.value = storedTemplate;
            state.template = storedTemplate;
            
            if (storedValues) {
                state.variables = JSON.parse(storedValues);
            }
            
            // Sync variables DOM
            syncPlaceholders();
        } else {
            // Load standard welcome email preset on fresh boot
            loadPreset(PRESETS['welcome-email']);
        }
    } catch (e) {
        console.error('Failed to load storage session details: ', e);
    }
}

// --- Floating Toast Notifications ---
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Choose Lucide icon based on alert type
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    if (type === 'warning') iconName = 'alert-triangle';
    
    toast.innerHTML = `
        <div class="toast-icon">
            <i data-lucide="${iconName}"></i>
        </div>
        <span>${message}</span>
    `;
    
    elements.toastContainer.appendChild(toast);
    
    // Initialize icons for the dynamic element
    if (window.lucide) {
        window.lucide.createIcons();
    }
    
    // Automatic removal timeout
    setTimeout(() => {
        toast.classList.add('toast-exit');
        toast.addEventListener('transitionend', () => {
            toast.remove();
        });
    }, 3500);
}

// --- HTML Escaping Helper ---
function escapeHTML(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
