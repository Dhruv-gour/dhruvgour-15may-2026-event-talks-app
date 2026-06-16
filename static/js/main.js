/* -------------------------------------------------------------
   BigQuery Release Notes Tracker - Client Script
   ------------------------------------------------------------- */

document.addEventListener('DOMContentLoaded', () => {
    // App State
    let releaseData = [];
    let activeFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const timelineContainer = document.getElementById('timeline-container');
    const refreshBtn = document.getElementById('refresh-btn');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const lastUpdatedDisplay = document.getElementById('last-updated-display');
    const filterPillsContainer = document.getElementById('filter-pills-container');
    const toastContainer = document.getElementById('toast-container');
    
    // Stats Cards Elements
    const statCards = {
        all: document.getElementById('stat-all'),
        feature: document.getElementById('stat-feature'),
        change: document.getElementById('stat-change'),
        issue: document.getElementById('stat-issue')
    };

    // Stats Counts Elements
    const countAll = document.getElementById('count-all');
    const countFeature = document.getElementById('count-feature');
    const countChange = document.getElementById('count-change');
    const countIssue = document.getElementById('count-issue');

    // Initialize
    fetchReleases();

    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderFeed();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderFeed();
    });

    // Filter Pill Clicks
    filterPillsContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;

        // Update active class
        document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');

        activeFilter = pill.dataset.filter;
        updateActiveStatCard();
        renderFeed();
    });

    // Stats Card Clicks (Dual-purpose filter navigation)
    Object.keys(statCards).forEach(key => {
        statCards[key].addEventListener('click', () => {
            // Find corresponding pill and trigger click
            const pill = document.querySelector(`.pill[data-filter="${key}"]`);
            if (pill) {
                pill.click();
            } else if (key === 'all') {
                document.querySelector('.pill[data-filter="all"]').click();
            }
        });
    });

    // Toast Notification Creator
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        // Custom SVG icon based on type
        let iconSvg = '';
        if (type === 'success') {
            iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--color-feature)" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
        } else {
            iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--color-issue)" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
        }

        toast.innerHTML = `
            ${iconSvg}
            <span>${message}</span>
        `;

        toastContainer.appendChild(toast);
        
        // Trigger reflow for animation
        setTimeout(() => toast.classList.add('show'), 50);

        // Remove toast after duration
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    // Normalizes release types to general categories (Feature, Change, Issue, Other)
    function normalizeType(typeStr) {
        if (!typeStr) return 'other';
        const type = typeStr.toLowerCase().trim();
        if (type.includes('feature')) return 'feature';
        if (type.includes('change') || type.includes('deprecation') || type.includes('update')) return 'change';
        if (type.includes('issue') || type.includes('bug') || type.includes('fix') || type.includes('error')) return 'issue';
        return 'other';
    }

    // Sync Stats cards highlight
    function updateActiveStatCard() {
        Object.values(statCards).forEach(card => card.classList.remove('active-filter'));
        
        if (statCards[activeFilter]) {
            statCards[activeFilter].classList.add('active-filter');
        } else if (activeFilter === 'all') {
            statCards.all.classList.add('active-filter');
        }
    }

    // Fetch releases data from API
    async function fetchReleases(forceRefresh = false) {
        setLoadingState(true);
        
        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.success) {
                releaseData = data.entries || [];
                
                // Format Fetch Time
                const fetchTime = new Date(data.fetched_at);
                const timeString = fetchTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                lastUpdatedDisplay.textContent = `Last updated: ${timeString}`;
                
                // Update stats counts
                calculateStats();
                
                // Render feed
                renderFeed();
                
                if (forceRefresh) {
                    showToast('Release notes successfully updated!', 'success');
                }
            } else {
                throw new Error(data.error || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showToast(`Error: ${error.message}`, 'error');
            
            // Render empty state or keep old details if available
            if (releaseData.length === 0) {
                renderErrorState(error.message);
            }
        } finally {
            setLoadingState(false);
        }
    }

    // Set Loading UI State
    function setLoadingState(isLoading) {
        if (isLoading) {
            refreshBtn.classList.add('spinning');
            refreshBtn.disabled = true;
            refreshBtn.querySelector('span').textContent = 'Refreshing...';
            
            // Show Skeleton Loader if empty
            if (releaseData.length === 0) {
                timelineContainer.innerHTML = `
                    <div class="skeleton-loader">
                        <div class="skeleton-card">
                            <div class="skeleton-header"></div>
                            <div class="skeleton-content"></div>
                            <div class="skeleton-content short"></div>
                        </div>
                        <div class="skeleton-card">
                            <div class="skeleton-header"></div>
                            <div class="skeleton-content"></div>
                            <div class="skeleton-content"></div>
                        </div>
                    </div>
                `;
            }
        } else {
            refreshBtn.classList.remove('spinning');
            refreshBtn.disabled = false;
            refreshBtn.querySelector('span').textContent = 'Refresh';
        }
    }

    // Calculate count stats across all downloaded entries
    function calculateStats() {
        let totalItems = 0;
        let features = 0;
        let changes = 0;
        let issues = 0;

        releaseData.forEach(entry => {
            const items = entry.items || [];
            items.forEach(item => {
                totalItems++;
                const category = normalizeType(item.type);
                if (category === 'feature') features++;
                else if (category === 'change') changes++;
                else if (category === 'issue') issues++;
            });
        });

        countAll.textContent = totalItems;
        countFeature.textContent = features;
        countChange.textContent = changes;
        countIssue.textContent = issues;
    }

    // Render feed based on search and filters
    function renderFeed() {
        timelineContainer.innerHTML = '';
        
        let matchCount = 0;
        
        releaseData.forEach((entry, entryIndex) => {
            // Filter items within each entry first
            const filteredItems = (entry.items || []).filter(item => {
                const category = normalizeType(item.type);
                
                // Pill Category Filter Check
                if (activeFilter !== 'all' && activeFilter !== category) {
                    // Treat 'other' carefully
                    if (activeFilter === 'other' && (category === 'feature' || category === 'change' || category === 'issue')) {
                        return false;
                    }
                    if (activeFilter !== 'other') {
                        return false;
                    }
                }
                
                // Search Input Query Filter Check
                if (searchQuery) {
                    const descMatch = item.description.toLowerCase().includes(searchQuery);
                    const typeMatch = item.type.toLowerCase().includes(searchQuery);
                    const dateMatch = entry.date.toLowerCase().includes(searchQuery);
                    return descMatch || typeMatch || dateMatch;
                }
                
                return true;
            });

            // If entry has items that match the filters, render it
            if (filteredItems.length > 0) {
                matchCount++;
                const card = document.createElement('article');
                card.className = 'release-card glass-panel';
                card.style.animationDelay = `${Math.min(entryIndex * 0.05, 0.4)}s`;
                
                // Header details
                const cardHeader = document.createElement('div');
                cardHeader.className = 'card-header';
                
                const cardTitle = document.createElement('h2');
                cardTitle.className = 'card-title';
                cardTitle.textContent = entry.date;
                
                const cardLink = document.createElement('a');
                cardLink.className = 'card-link';
                cardLink.href = entry.link;
                cardLink.target = '_blank';
                cardLink.rel = 'noopener noreferrer';
                cardLink.innerHTML = `
                    <span>Official Notes</span>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="7" y1="17" x2="17" y2="7"></line>
                        <polyline points="7 7 17 7 17 17"></polyline>
                    </svg>
                `;
                
                cardHeader.appendChild(cardTitle);
                cardHeader.appendChild(cardLink);
                card.appendChild(cardHeader);

                // Body content / Items
                const cardBody = document.createElement('div');
                cardBody.className = 'card-body';
                
                filteredItems.forEach(item => {
                    const itemDiv = document.createElement('div');
                    itemDiv.className = 'release-item';
                    
                    const category = normalizeType(item.type);
                    
                    const badge = document.createElement('span');
                    badge.className = `item-type-badge badge-${category}`;
                    badge.textContent = item.type;
                    
                    const description = document.createElement('div');
                    description.className = 'item-description';
                    description.innerHTML = item.description; // HTML safe from docs feed
                    
                    itemDiv.appendChild(badge);
                    itemDiv.appendChild(description);
                    cardBody.appendChild(itemDiv);
                });
                
                card.appendChild(cardBody);
                timelineContainer.appendChild(card);
            }
        });

        // Show empty state if no release cards match query
        if (matchCount === 0) {
            renderNoResultsState();
        }
    }

    // Render "No Results" state
    function renderNoResultsState() {
        timelineContainer.innerHTML = `
            <div class="no-results">
                <span class="no-results-icon">🔍</span>
                <h3>No Release Notes Found</h3>
                <p>Try adjusting your search terms or selecting a different category filter.</p>
            </div>
        `;
    }

    // Render Error State
    function renderErrorState(errorMessage) {
        timelineContainer.innerHTML = `
            <div class="no-results" style="border-color: rgba(239, 68, 68, 0.2)">
                <span class="no-results-icon">⚠️</span>
                <h3 style="color: var(--color-issue)">Connection Failed</h3>
                <p>${errorMessage}</p>
                <button class="btn btn-primary" style="margin-top: 1.5rem;" onclick="location.reload()">Reload Application</button>
            </div>
        `;
    }
});
