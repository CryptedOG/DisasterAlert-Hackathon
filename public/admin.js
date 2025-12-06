// admin.js — Enhanced Admin Dashboard

const adminApp = document.getElementById('admin-app');
const state = { view: 'dashboard', department: null };
let INCIDENTS = [];
let DEPARTMENTS = [];
let ANALYTICS = null;
let currentUser = null;
let authToken = null;

// Check authentication
async function checkAdminAuth() {
  // Get token from URL or localStorage
  const urlParams = new URLSearchParams(window.location.search);
  authToken = urlParams.get('token') || localStorage.getItem('token');
  
  if (!authToken) {
    window.location.href = 'login.html?error=Please login as admin';
    return false;
  }

  try {
    const response = await fetch('/api/auth/me', {
      headers: { 
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      window.location.href = 'login.html?error=Invalid or expired session';
      return false;
    }

    const data = await response.json();
    currentUser = data.user;

    if (currentUser.role !== 'admin') {
      window.location.href = 'login.html?error=Admin access required';
      return false;
    }

    return true;
  } catch (err) {
    window.location.href = 'login.html?error=Authentication failed';
    return false;
  }
}

// Helper function to add auth header
function getAuthHeaders() {
  return {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json'
  };
}

function el(tag, cls='', inner=''){ 
  const e = document.createElement(tag); 
  if(cls) e.className = cls; 
  if(inner) e.innerHTML = inner; 
  return e; 
}

// API calls
async function fetchIncidents() {
  try {
    // Incidents endpoint is public for viewing
    const url = state.department ? `/api/incidents?department=${state.department}` : '/api/incidents';
    const response = await fetch(url);
    INCIDENTS = await response.json();
    render();
  } catch (err) {
    console.error('Failed to fetch incidents:', err);
  }
}

async function fetchDepartments() {
  try {
    // Departments endpoint is public, no auth needed
    const response = await fetch('/api/departments');
    DEPARTMENTS = await response.json();
    render();
  } catch (err) {
    console.error('Failed to fetch departments:', err);
  }
}

async function fetchAnalytics() {
  try {
    const response = await fetch('/api/analytics', {
      headers: getAuthHeaders()
    });
    ANALYTICS = await response.json();
    render();
  } catch (err) {
    console.error('Failed to fetch analytics:', err);
  }
}

async function updateStatus(id, status, department) {
  try {
    const response = await fetch(`/api/incidents/${id}/status`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status, department })
    });
    if (response.ok) {
      await fetchIncidents();
    }
  } catch (err) {
    console.error('Failed to update status:', err);
  }
}

function sidebar(){
  const s = el('div','sidebar');
  s.appendChild(el('div','brand','DisasterAlert — Admin'));
  
  const items = [
    { id:'dashboard', label:'Dashboard' },
    { id:'incidents', label:'Incidents' },
    { id:'analytics', label:'Analytics' },
    { id:'settings', label:'Settings' }
  ];
  
  items.forEach(it=>{
    const ni = el('div','nav-item ' + (state.view===it.id?'active':''), it.label);
    ni.onclick = ()=> { state.view = it.id; render(); };
    s.appendChild(ni);
  });

  // Department filter
  const deptFilter = el('div','dept-filter');
  deptFilter.innerHTML = '<div style="margin-top:20px;padding-top:20px;border-top:1px solid rgba(255,255,255,0.1)"><strong>Department Filter</strong></div>';
  const allBtn = el('button','dept-btn ' + (!state.department ? 'active' : ''), 'All');
  allBtn.onclick = () => { state.department = null; fetchIncidents(); };
  deptFilter.appendChild(allBtn);
  
  DEPARTMENTS.forEach(dept => {
    const btn = el('button','dept-btn ' + (state.department===dept.name ? 'active' : ''), dept.name);
    btn.onclick = () => { state.department = dept.name; fetchIncidents(); };
    deptFilter.appendChild(btn);
  });
  s.appendChild(deptFilter);

  s.appendChild(el('div','small',`Logged in as: ${currentUser?.username || 'admin'}`));
  
  // Logout button
  const logoutBtn = el('button','dept-btn');
  logoutBtn.textContent = 'Logout';
  logoutBtn.style.marginTop = '20px';
  logoutBtn.onclick = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: getAuthHeaders()
      });
    } catch (e) {}
    localStorage.removeItem('token');
    window.location.href = 'login.html';
  };
  s.appendChild(logoutBtn);
  
  return s;
}

// Get current IST datetime
function getCurrentISTDateTime() {
  const now = new Date();
  const utcTime = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
  const istTime = new Date(utcTime + (5.5 * 60 * 60 * 1000));
  
  const day = String(istTime.getDate()).padStart(2, '0');
  const month = String(istTime.getMonth() + 1).padStart(2, '0');
  const year = istTime.getFullYear();
  const hours = String(istTime.getHours()).padStart(2, '0');
  const minutes = String(istTime.getMinutes()).padStart(2, '0');
  const seconds = String(istTime.getSeconds()).padStart(2, '0');
  
  return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
}

// Initialize admin heatmap
function initAdminHeatmap() {
  const container = document.getElementById('admin-heatmap-container');
  if (!container || !window.L) return;

  const incidentsWithCoords = INCIDENTS.filter(i => i.latitude && i.longitude);
  
  if (incidentsWithCoords.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:20px;color:var(--muted)">No incidents with location data</div>';
    return;
  }

  // Calculate center from incidents
  const avgLat = incidentsWithCoords.reduce((sum, i) => sum + i.latitude, 0) / incidentsWithCoords.length;
  const avgLng = incidentsWithCoords.reduce((sum, i) => sum + i.longitude, 0) / incidentsWithCoords.length;

  const map = L.map(container).setView([avgLat, avgLng], 12);
  
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
  }).addTo(map);

  // Add markers for incidents with different colors based on status
  incidentsWithCoords.forEach(incident => {
    let markerColor = '#3388ff'; // Default blue
    if (incident.status === 'Resolved') markerColor = '#22c55e'; // Green
    else if (incident.status === 'In Progress') markerColor = '#f59e0b'; // Orange
    else if (incident.status === 'Verified') markerColor = '#3b82f6'; // Blue
    else markerColor = '#ef4444'; // Red for Reported

    const marker = L.marker([incident.latitude, incident.longitude], {
      icon: L.divIcon({
        className: 'incident-marker',
        html: `<div style="background: ${markerColor}; width: 16px; height: 16px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.3);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      })
    }).addTo(map);
    
    const exactLocation = getExactLocation(incident);
    const timeDisplay = formatTime(incident);
    marker.bindPopup(`
      <b>${incident.title}</b><br>
      Category: ${incident.category}<br>
      Status: ${incident.status}<br>
      Location: ${exactLocation}<br>
      Reported: ${timeDisplay}
    `);
  });

  // Fit bounds to show all incidents
  if (incidentsWithCoords.length > 0) {
    const group = new L.featureGroup(incidentsWithCoords.map(i => 
      L.marker([i.latitude, i.longitude])
    ));
    map.fitBounds(group.getBounds().pad(0.1));
  }
}

function content(){
  const c = el('div','content');
  const hr = el('div','header-row');
  const headerLeft = el('div');
  headerLeft.innerHTML = `<strong>Admin Dashboard</strong><div class="small" style="margin-top:4px">Current Time: ${getCurrentISTDateTime()} IST</div>`;
  hr.appendChild(headerLeft);
  c.appendChild(hr);

  if(state.view === 'dashboard'){
    const pending = INCIDENTS.filter(i => i.status === 'Reported').length;
    const active = INCIDENTS.filter(i => i.status === 'Verified' || i.status === 'In Progress').length;
    const total = INCIDENTS.length;

    const cards = el('div','cards');
    cards.appendChild(el('div','card',`<h3>${pending}</h3><div class="small">Pending</div>`));
    cards.appendChild(el('div','card',`<h3>${active}</h3><div class="small">Active</div>`));
    cards.appendChild(el('div','card',`<h3>${total}</h3><div class="small">Total</div>`));
    c.appendChild(cards);

    const recent = el('div','list');
    recent.innerHTML = '<strong>Recent Incidents</strong>';
    INCIDENTS.slice(0, 5).forEach(it=>{
      const row = el('div','list-item');
      const exactLocation = getExactLocation(it);
      const timeDisplay = formatTime(it);
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <strong>#${it.id}</strong> ${it.title}
            <div class="small">📍 ${exactLocation}</div>
            <div class="small" style="margin-top:4px;color:var(--accent)">🕐 Reported: ${timeDisplay}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <select class="status-select" data-id="${it.id}" onchange="handleStatusChange(${it.id}, this.value)">
              <option ${it.status==='Reported'?'selected':''}>Reported</option>
              <option ${it.status==='Verified'?'selected':''}>Verified</option>
              <option ${it.status==='In Progress'?'selected':''}>In Progress</option>
              <option ${it.status==='Resolved'?'selected':''}>Resolved</option>
            </select>
            <select class="dept-select" data-id="${it.id}" onchange="handleDeptChange(${it.id}, this.value)">
              <option value="">No Department</option>
              ${DEPARTMENTS.map(d => `<option ${it.department===d.name?'selected':''}>${d.name}</option>`).join('')}
            </select>
          </div>
        </div>
      `;
      recent.appendChild(row);
    });
    c.appendChild(recent);

    // Add heatmap section
    const heatmapSection = el('div','list');
    heatmapSection.style.marginTop = '20px';
    heatmapSection.innerHTML = '<strong>Incident Heatmap</strong>';
    const heatmapContainer = el('div');
    heatmapContainer.id = 'admin-heatmap-container';
    heatmapContainer.style.width = '100%';
    heatmapContainer.style.height = '400px';
    heatmapContainer.style.marginTop = '12px';
    heatmapContainer.style.borderRadius = '8px';
    heatmapContainer.style.background = '#f0f0f0';
    heatmapSection.appendChild(heatmapContainer);
    c.appendChild(heatmapSection);
    
    // Initialize map after DOM is ready
    setTimeout(() => initAdminHeatmap(), 100);
    
  } else if(state.view === 'incidents'){
    const list = el('div','list');
    list.innerHTML = '<strong>All Incidents</strong>';
    if (INCIDENTS.length === 0) {
      list.innerHTML += '<div class="small" style="padding:20px">No incidents found</div>';
    } else {
      INCIDENTS.forEach(it=>{
        const r = el('div','list-item');
        const exactLocation = getExactLocation(it);
        const timeDisplay = formatTime(it);
        r.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div>
              <strong>#${it.id}</strong> ${it.title}
              <div class="small">${it.category}</div>
              <div class="small" style="margin-top:4px">📍 ${exactLocation}</div>
              <div class="small" style="margin-top:4px;color:var(--accent)">🕐 Reported: ${timeDisplay}</div>
              ${it.image_url ? `<img src="${it.image_url}" style="width:200px;margin-top:8px;border-radius:4px" alt="incident">` : ''}
            </div>
            <div>
              <span class="status-badge ${it.status.toLowerCase().replace(' ','-')}">${it.status}</span>
              ${it.department ? `<div class="small">Dept: ${it.department}</div>` : ''}
            </div>
          </div>
        `;
        list.appendChild(r);
      });
    }
    c.appendChild(list);
    
  } else if(state.view === 'analytics'){
    if (ANALYTICS) {
      // By category
      const catCard = el('div','card');
      catCard.innerHTML = '<h3>By Category</h3>';
      ANALYTICS.byCategory.forEach(item => {
        catCard.innerHTML += `<div class="small">${item.category}: ${item.count}</div>`;
      });
      c.appendChild(catCard);

      // Top areas
      const areaCard = el('div','card');
      areaCard.innerHTML = '<h3>Top Problem Areas</h3>';
      ANALYTICS.topAreas.forEach(item => {
        areaCard.innerHTML += `<div class="small">${item.location}: ${item.count} incidents</div>`;
      });
      c.appendChild(areaCard);

      // By status
      const statusCard = el('div','card');
      statusCard.innerHTML = '<h3>By Status</h3>';
      ANALYTICS.byStatus.forEach(item => {
        statusCard.innerHTML += `<div class="small">${item.status}: ${item.count}</div>`;
      });
      c.appendChild(statusCard);

      // Monthly trend
      const monthlyCard = el('div','card');
      monthlyCard.innerHTML = '<h3>Monthly Trend</h3>';
      ANALYTICS.monthly.forEach(item => {
        monthlyCard.innerHTML += `<div class="small">${item.month}: ${item.count} incidents</div>`;
      });
      c.appendChild(monthlyCard);
    } else {
      c.appendChild(el('div','card','<h3>Loading analytics...</h3>'));
    }
    
  } else if(state.view === 'settings'){
    c.appendChild(el('div','list','<strong>Settings</strong><div class="small">Manage users, departments, notifications</div>'));
  }

  return c;
}

// Format time - use reported_datetime if available, otherwise calculate IST from created_at
function formatTime(incident) {
  // If reported_datetime is available, use it directly
  if (incident.reported_datetime) {
    return incident.reported_datetime;
  }
  
  // Otherwise, calculate IST time from created_at
  if (!incident.created_at) return 'Just now';
  
  try {
    const date = new Date(incident.created_at);
    if (isNaN(date.getTime())) return 'Just now';
    
    // Convert to IST (UTC+5:30)
    const utcTime = date.getTime() + (date.getTimezoneOffset() * 60 * 1000);
    const istTime = new Date(utcTime + (5.5 * 60 * 60 * 1000));
    
    const day = String(istTime.getDate()).padStart(2, '0');
    const month = String(istTime.getMonth() + 1).padStart(2, '0');
    const year = istTime.getFullYear();
    const hours = String(istTime.getHours()).padStart(2, '0');
    const minutes = String(istTime.getMinutes()).padStart(2, '0');
    const seconds = String(istTime.getSeconds()).padStart(2, '0');
    
    return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
  } catch (e) {
    console.error('Error formatting time:', e);
    return 'Just now';
  }
}

// Get exact location address
function getExactLocation(incident) {
  // Prefer full_address, then place_name, then location, then coordinates
  if (incident.full_address) {
    return incident.full_address;
  }
  if (incident.place_name) {
    return incident.place_name;
  }
  if (incident.location && !incident.location.match(/^-?\d+\.?\d*,\s*-?\d+\.?\d*$/)) {
    // If location is not just coordinates, use it
    return incident.location;
  }
  // If only coordinates available, show them
  if (incident.latitude && incident.longitude) {
    return `${incident.latitude}, ${incident.longitude}`;
  }
  return incident.location || 'Location not available';
}

// Global functions for inline handlers
window.handleStatusChange = async function(id, status) {
  const deptSelect = document.querySelector(`.dept-select[data-id="${id}"]`);
  const department = deptSelect ? deptSelect.value : null;
  await updateStatus(id, status, department);
};

window.handleDeptChange = async function(id, department) {
  const statusSelect = document.querySelector(`.status-select[data-id="${id}"]`);
  const status = statusSelect ? statusSelect.value : 'Reported';
  await updateStatus(id, status, department);
};

function render(){
  adminApp.innerHTML = '';
  const s = sidebar();
  const c = content();
  adminApp.appendChild(s);
  adminApp.appendChild(c);
}

// Initialize
(async () => {
  const authenticated = await checkAdminAuth();
  if (authenticated) {
    fetchIncidents();
    fetchDepartments();
    fetchAnalytics();
    setInterval(() => {
      fetchIncidents();
      if (state.view === 'analytics') fetchAnalytics();
    }, 30000);
    
    // Update time display every second
    setInterval(() => {
      const timeElement = document.querySelector('.header-row .small');
      if (timeElement && state.view === 'dashboard') {
        timeElement.textContent = `Current Time: ${getCurrentISTDateTime()} IST`;
      }
    }, 1000);
  }
})();
