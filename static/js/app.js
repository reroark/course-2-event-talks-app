// Global state
let allUpdates = [];
let filteredUpdates = [];
let currentFilter = 'all';
let searchQuery = '';
let selectedUpdateId = null;

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const lastUpdatedText = document.getElementById('last-updated');
const loadingContainer = document.getElementById('loading-container');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const notesFeed = document.getElementById('notes-feed');
const feedTimeline = document.getElementById('feed-timeline');
const searchInput = document.getElementById('search-input');
const filterBtns = document.querySelectorAll('.filter-btn');

// Share Panel Elements
const sharePanel = document.getElementById('share-panel');
const selectedBadge = document.getElementById('selected-badge');
const selectedDate = document.getElementById('selected-date');
const selectedPreview = document.getElementById('selected-preview');
const tweetBtn = document.getElementById('tweet-btn');
const closeShareBtn = document.getElementById('close-share-btn');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    
    // Event listeners
    refreshBtn.addEventListener('click', fetchReleaseNotes);
    retryBtn.addEventListener('click', fetchReleaseNotes);
    
    // Search input handler
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        applyFiltersAndSearch();
    });
    
    // Filter button handlers
    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterBtns.forEach(b => b.classList.remove('active'));
            const target = e.currentTarget;
            target.classList.add('active');
            currentFilter = target.getAttribute('data-filter');
            applyFiltersAndSearch();
        });
    });
    
    // Share panel event listeners
    closeShareBtn.addEventListener('click', clearSelection);
    tweetBtn.addEventListener('click', shareSelectedOnTwitter);
});

// Fetch Release Notes from API
async function fetchReleaseNotes() {
    showLoading(true);
    clearSelection();
    
    try {
        const response = await fetch('/api/releases');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        if (data.status === 'success') {
            processFeedEntries(data.releases);
            showLoading(false);
            const now = new Date();
            lastUpdatedText.textContent = `Last updated: ${now.toLocaleTimeString()}`;
        } else {
            throw new Error(data.message || 'Unknown backend error');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        errorMessage.textContent = `Error details: ${error.message}`;
        showLoading(false);
        showError(true);
    }
}

// Process XML feed entries and extract individual updates
function processFeedEntries(entries) {
    allUpdates = [];
    
    entries.forEach(entry => {
        const parsed = parseUpdatesFromEntry(entry);
        allUpdates.push(...parsed);
    });
    
    // Sort all updates by raw updated date descending
    allUpdates.sort((a, b) => new Date(b.updatedRaw) - new Date(a.updatedRaw));
    
    applyFiltersAndSearch();
}

// Parse updates from raw entry HTML
function parseUpdatesFromEntry(entry) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(entry.content, 'text/html');
    
    const updates = [];
    const children = Array.from(doc.body.children);
    
    let currentType = null;
    let currentContentElements = [];
    
    function saveCurrentUpdate() {
        if (currentContentElements.length > 0) {
            // If no H3 was preceding, default type is "Feature"
            const finalType = currentType || 'Feature';
            
            const contentHtml = currentContentElements.map(el => el.outerHTML).join('');
            
            // Create clear text preview
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = contentHtml;
            const textPreview = tempDiv.textContent || tempDiv.innerText || "";
            
            updates.push({
                id: `${entry.id}_${updates.length}`.replace(/[^a-zA-Z0-9-_]/g, '_'),
                date: entry.title,
                updatedRaw: entry.updated,
                link: entry.link,
                type: finalType,
                contentHtml: contentHtml,
                textPreview: textPreview.trim()
            });
        }
        currentContentElements = [];
    }
    
    children.forEach(child => {
        if (child.tagName === 'H3') {
            saveCurrentUpdate();
            currentType = child.textContent.trim();
        } else {
            currentContentElements.push(child);
        }
    });
    
    saveCurrentUpdate();
    return updates;
}

// Filter and search
function applyFiltersAndSearch() {
    filteredUpdates = allUpdates.filter(update => {
        // Apply category filter
        if (currentFilter !== 'all' && update.type !== currentFilter) {
            return false;
        }
        
        // Apply search query
        if (searchQuery) {
            const matchText = `${update.type} ${update.date} ${update.textPreview}`.toLowerCase();
            return matchText.includes(searchQuery);
        }
        
        return true;
    });
    
    renderTimeline();
}

// Render the timeline UI
function renderTimeline() {
    feedTimeline.innerHTML = '';
    
    if (filteredUpdates.length === 0) {
        feedTimeline.innerHTML = `
            <div class="loading-container">
                <i class="fa-solid fa-folder-open" style="font-size: 3rem; color: var(--text-muted); margin-bottom: 1rem;"></i>
                <h3>No updates match your criteria</h3>
                <p>Try clearing your search query or choosing a different filter.</p>
            </div>
        `;
        return;
    }
    
    // Group updates by date
    const grouped = {};
    filteredUpdates.forEach(update => {
        if (!grouped[update.date]) {
            grouped[update.date] = [];
        }
        grouped[update.date].push(update);
    });
    
    // Render groups
    for (const [date, updates] of Object.entries(grouped)) {
        const groupEl = document.createElement('div');
        groupEl.className = 'day-group';
        
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-header';
        dateHeader.textContent = date;
        groupEl.appendChild(dateHeader);
        
        const listEl = document.createElement('div');
        listEl.className = 'updates-list';
        
        updates.forEach(update => {
            const card = document.createElement('div');
            card.className = `update-card ${selectedUpdateId === update.id ? 'selected' : ''}`;
            card.setAttribute('data-id', update.id);
            card.setAttribute('data-type', update.type);
            
            // Icon according to type
            let badgeClass = 'badge-unknown';
            let iconClass = 'fa-solid fa-circle-info';
            if (update.type === 'Feature') {
                badgeClass = 'badge-feature';
                iconClass = 'fa-solid fa-star';
            } else if (update.type === 'Issue') {
                badgeClass = 'badge-issue';
                iconClass = 'fa-solid fa-triangle-exclamation';
            } else if (update.type === 'Deprecation') {
                badgeClass = 'badge-deprecation';
                iconClass = 'fa-solid fa-ban';
            }
            
            card.innerHTML = `
                <div class="card-header">
                    <span class="badge ${badgeClass}">
                        <i class="${iconClass}"></i> ${update.type}
                    </span>
                    <span class="card-actions">
                        <i class="fa-solid fa-check-double select-indicator"></i> Select to Tweet
                    </span>
                </div>
                <div class="card-body">
                    ${update.contentHtml}
                </div>
            `;
            
            // Add click listener
            card.addEventListener('click', (e) => {
                // Ignore clicks on links within the card to allow default link navigation
                if (e.target.tagName === 'A') {
                    return;
                }
                selectUpdate(update);
            });
            
            listEl.appendChild(card);
        });
        
        groupEl.appendChild(listEl);
        feedTimeline.appendChild(groupEl);
    }
}

// Select an update card
function selectUpdate(update) {
    selectedUpdateId = update.id;
    
    // Toggle active classes on cards
    document.querySelectorAll('.update-card').forEach(card => {
        if (card.getAttribute('data-id') === update.id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    // Update Share panel info
    selectedBadge.className = `badge badge-${update.type.toLowerCase()}`;
    selectedBadge.innerHTML = `<i class="${update.type === 'Feature' ? 'fa-solid fa-star' : update.type === 'Issue' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-ban'}"></i> ${update.type}`;
    selectedDate.textContent = update.date;
    selectedPreview.textContent = update.textPreview;
    
    // Show Share panel
    sharePanel.classList.add('visible');
}

// Clear selected update card
function clearSelection() {
    selectedUpdateId = null;
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
    });
    sharePanel.classList.remove('visible');
}

// Tweet the selected update
function shareSelectedOnTwitter() {
    if (!selectedUpdateId) return;
    
    const update = allUpdates.find(u => u.id === selectedUpdateId);
    if (!update) return;
    
    // Format text
    const prefix = `BigQuery [${update.type}] (${update.date}): `;
    const suffix = ` #GoogleCloud #BigQuery`;
    
    // Standard Twitter text limit is 280 characters.
    // X links are auto-shortened to t.co which consumes exactly 23 characters.
    // Let's perform careful truncation on the description text to avoid overflow.
    // Total len = prefix + description + link (23) + suffix
    const reservedChars = prefix.length + 23 + suffix.length + 12; // 12 extra for formatting: quotes, spaces, etc.
    const maxDescLength = 280 - reservedChars;
    
    let description = update.textPreview;
    if (description.length > maxDescLength) {
        description = description.substring(0, maxDescLength - 3) + '...';
    }
    
    const tweetText = `${prefix}"${description}"\n\nDetails: ${update.link}${suffix}`;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    window.open(twitterUrl, '_blank', 'width=550,height=420,referrerpolicy=no-referrer');
}

// UI State Toggles
function showLoading(isLoading) {
    if (isLoading) {
        loadingContainer.classList.remove('hidden');
        errorContainer.classList.add('hidden');
        notesFeed.classList.add('hidden');
        refreshIcon.classList.add('spinning');
        refreshBtn.disabled = true;
    } else {
        loadingContainer.classList.add('hidden');
        refreshIcon.classList.remove('spinning');
        refreshBtn.disabled = false;
    }
}

function showError(isError) {
    if (isError) {
        errorContainer.classList.remove('hidden');
        notesFeed.classList.add('hidden');
        loadingContainer.classList.add('hidden');
    } else {
        errorContainer.classList.add('hidden');
    }
}

function showFeed(isShow) {
    if (isShow) {
        notesFeed.classList.remove('hidden');
        errorContainer.classList.add('hidden');
    } else {
        notesFeed.classList.add('hidden');
    }
}

// Helper override of showLoading to also display the feed if successful
const originalShowLoading = showLoading;
showLoading = function(isLoading) {
    originalShowLoading(isLoading);
    if (!isLoading) {
        showFeed(true);
    }
};
