// script.js — Enhanced User SPA with all features

let INCIDENTS = [];
let currentUser = null;
let currentUserId = null;
let userLocation = null;

const app = document.getElementById('app');
const cameraInput = document.getElementById('cameraInput');
let state = { view: 'home', filter: 'All' };

// Check authentication
async function checkAuth() {
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');
  
  if (!token || !userStr) {
    window.location.href = 'login.html';
    return false;
  }

  try {
    // Try multiple token formats
    const response = await fetch('/api/auth/me', {
      headers: { 
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      console.warn('Auth check failed, redirecting to login');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = 'login.html';
      return false;
    }

    const data = await response.json();
    if (data.user) {
      currentUser = data.user;
      currentUserId = currentUser.id;
      return true;
    } else {
      // If user data exists in localStorage but not from server, use it temporarily
      const storedUser = JSON.parse(userStr);
      if (storedUser) {
        currentUser = storedUser;
        currentUserId = storedUser.id;
        return true;
      }
      window.location.href = 'login.html';
      return false;
    }
  } catch (err) {
    console.error('Auth check error:', err);
    // If network error, try to use stored user data
    const storedUser = JSON.parse(userStr);
    if (storedUser) {
      currentUser = storedUser;
      currentUserId = storedUser.id;
      return true;
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
    return false;
  }
}

// Helper functions
function el(tag, cls='', inner=''){ 
  const e = document.createElement(tag); 
  if(cls) e.className = cls; 
  if(inner!=='') e.innerHTML = inner; 
  return e; 
}

function statusClass(s){
  if(s==='Reported') return 's-reported';
  if(s==='Verified') return 's-verified';
  if(s==='In Progress') return 's-progress';
  if(s==='Resolved') return 's-resolved';
  return '';
}

function iconFor(c){ 
  const icons = { 'Fire': '🔥', 'Flood': '💧', 'Accident': '🚗', 'Electricity': '⚡' };
  return icons[c] || '⚠️';
}

// API calls
async function fetchIncidents() {
  try {
    const response = await fetch('/api/incidents');
    INCIDENTS = await response.json();
    renderMain();
  } catch (err) {
    console.error('Failed to fetch incidents:', err);
  }
}

async function fetchNearbyAlerts() {
  if (!userLocation) return [];
  try {
    const response = await fetch(`/api/incidents/nearby?latitude=${userLocation.lat}&longitude=${userLocation.lng}&radius=5000`);
    return await response.json();
  } catch (err) {
    console.error('Failed to fetch nearby alerts:', err);
    return [];
  }
}

// Get user location
function getLocation() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        userLocation = { lat: position.coords.latitude, lng: position.coords.longitude };
        localStorage.setItem('userLocation', JSON.stringify(userLocation));
        console.log('User location obtained:', userLocation);
        // Refresh map if it's already rendered
        if (state.view === 'home') {
          setTimeout(() => initHeatmap(), 500);
        }
      },
      (err) => {
        console.warn('Geolocation error:', err);
        const saved = localStorage.getItem('userLocation');
        if (saved) {
          try {
            userLocation = JSON.parse(saved);
            console.log('Using saved location:', userLocation);
          } catch (e) {
            console.warn('Could not parse saved location');
          }
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  } else {
    console.warn('Geolocation not supported');
  }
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

// Header
function renderHeader(title){
  const top = el('div','top');
  const left = el('div','brand');
  const brandContent = el('div');
  brandContent.innerHTML = '<span style="font-weight:600">'+ (title || 'DisasterAlert') +'</span><div style="font-size:11px;color:var(--muted);margin-top:2px">Current Time: ' + getCurrentISTDateTime() + ' IST</div>';
  left.appendChild(brandContent);
  const right = el('div','icons');
  const menu = el('div','icon-btn','☰'); 
  menu.onclick = ()=> alert('Menu — Demo only');
  
  // Only show settings icon if user is admin
  if (currentUser && currentUser.role === 'admin') {
    const gear = el('div','icon-btn','⚙'); 
    const token = localStorage.getItem('token');
    gear.onclick = ()=> window.location.href = `admin.html?token=${token}`;
    right.appendChild(gear);
  }
  
  // Logout button
  const logout = el('div','icon-btn','🚪');
  logout.onclick = async () => {
    const token = localStorage.getItem('token');
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } catch (e) {}
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
  };
  right.appendChild(logout);
  
  right.appendChild(menu);
  top.appendChild(left); 
  top.appendChild(right);
  return top;
}

// Bottom nav
function renderNav(active){
  const nav = el('div','nav');
  const names = ['home','history','alerts','profile'];
  const labels = ['Home','History','Alerts','Profile'];
  names.forEach((n,i)=>{
    const btn = el('button', (active===n? 'active':''), labels[i]);
    btn.onclick = ()=> {
      if(n==='profile') alert('Profile - demo');
      else { state.view = n; renderMain(); }
    };
    nav.appendChild(btn);
  });
  return nav;
}

// Screens
function renderHome(){
  const container = el('div','col');
  container.appendChild(renderHeader('DisasterAlert'));

  const hero = el('div','hero'); 
  hero.innerHTML = `<h2>Need Help?</h2><p>Report an emergency instantly to alert nearby responders.</p>`;
  const repBtn = el('button','btn-report','REPORT EMERGENCY'); 
  repBtn.onclick = ()=> { state.view='report'; renderMain(); };
  hero.appendChild(repBtn); 
  container.appendChild(hero);

  // Category filters
  const chips = el('div','chips');
  ['All','Flood','Fire','Accident','Electricity'].forEach(c=>{
    const chip = el('div','chip ' + (state.filter===c ? 'active' : ''), c);
    chip.onclick = ()=> { 
      state.filter = c;
      renderMain(); 
    };
    chips.appendChild(chip);
  });
  container.appendChild(chips);

  // Incident list
  const list = el('div','inc-list');
  const filtered = INCIDENTS.filter(i => state.filter==='All' ? true : i.category===state.filter);
  if (filtered.length === 0) {
    list.innerHTML = '<div style="text-align:center;padding:20px;color:var(--muted)">No incidents found</div>';
  } else {
    filtered.forEach(item=>{
      const card = el('div','inc-card');
      const icon = el('div','inc-icon', iconFor(item.category));
      const body = el('div','inc-body');
      body.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
                          <div class="inc-title">${item.title}</div>
                          <div class="status ${statusClass(item.status)}">${item.status}</div>
                        </div>
                        <div class="inc-meta">📍 ${getExactLocation(item)}</div>
                        <div class="inc-meta" style="margin-top:4px;color:var(--accent)">🕐 ${formatTime(item)}</div>
                        ${item.image_url ? `<img src="${item.image_url}" style="width:100%;margin-top:8px;border-radius:8px" alt="incident">` : ''}`;
      card.appendChild(icon); 
      card.appendChild(body); 
      list.appendChild(card);
    });
  }
  container.appendChild(list);

  // Heatmap preview
  const mini = el('div','admin-mini'); 
  mini.innerHTML = `<div style="font-weight:700;margin-bottom:6px">Incident Heatmap</div>
                    <div id="heatmap-container" style="width:100%;height:200px;border-radius:8px;background:#f0f0f0"></div>`;
  container.appendChild(mini);
  
  // Initialize map after DOM is ready
  setTimeout(() => initHeatmap(), 100);

  container.appendChild(renderNav('home'));
  return container;
}

// Initialize heatmap
function initHeatmap() {
  const container = document.getElementById('heatmap-container');
  if (!container || !window.L) return;

  const incidentsWithCoords = INCIDENTS.filter(i => i.latitude && i.longitude);
  
  // Use user's current location as default, or fallback to a default location
  let defaultLat = 20.5937; // Default to India center
  let defaultLng = 78.9629;
  let defaultZoom = 5;

  // Try to get user's current location
  if (userLocation && userLocation.lat && userLocation.lng) {
    defaultLat = userLocation.lat;
    defaultLng = userLocation.lng;
    defaultZoom = 13; // Closer zoom for user location
  } else {
    // Try to get from localStorage
    const savedLocation = localStorage.getItem('userLocation');
    if (savedLocation) {
      try {
        const loc = JSON.parse(savedLocation);
        if (loc.lat && loc.lng) {
          defaultLat = loc.lat;
          defaultLng = loc.lng;
          defaultZoom = 13;
        }
      } catch (e) {
        console.warn('Could not parse saved location');
      }
    }
  }

  // Initialize map with user's location or default
  const map = L.map(container).setView([defaultLat, defaultLng], defaultZoom);
  
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
  }).addTo(map);

  // Add user location marker if available
  if (userLocation && userLocation.lat && userLocation.lng) {
    const userMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: L.divIcon({
        className: 'user-location-marker',
        html: '<div style="background: #22c55e; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 8px rgba(0,0,0,0.3);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      })
    }).addTo(map);
    userMarker.bindPopup('<b>Your Location</b>');
  }

  // Add markers for incidents with coordinates
  incidentsWithCoords.forEach(incident => {
    const marker = L.marker([incident.latitude, incident.longitude]).addTo(map);
    marker.bindPopup(`<b>${incident.title}</b><br>${incident.category}<br>${incident.status}`);
  });

  // Fit bounds to show both user location and incidents
  if (incidentsWithCoords.length > 0) {
    const bounds = [];
    
    // Add user location to bounds if available
    if (userLocation && userLocation.lat && userLocation.lng) {
      bounds.push([userLocation.lat, userLocation.lng]);
    }
    
    // Add incident locations
    incidentsWithCoords.forEach(i => {
      bounds.push([i.latitude, i.longitude]);
    });
    
    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [20, 20] });
    }
  } else if (userLocation && userLocation.lat && userLocation.lng) {
    // If no incidents, center on user location
    map.setView([userLocation.lat, userLocation.lng], 13);
  }
}

function renderReport(){
  const container = el('div','col'); 
  container.appendChild(renderHeader('New Report'));
  const form = el('div','form');
  form.innerHTML = `
    <div class="field"><label>Emergency Category</label>
      <select id="cat">
        <option value="">Select Category</option>
        <option>Fire</option>
        <option>Flood</option>
        <option>Accident</option>
        <option>Electricity</option>
      </select>
    </div>
    <div class="field"><label>Incident Title</label>
      <input id="title" type="text" placeholder="e.g. Fire at Downtown Mall">
    </div>
    <div class="field"><label>Description</label>
      <textarea id="desc" placeholder="Describe the situation..."></textarea>
    </div>
    <div class="field"><label>Location</label>
      <input id="loc" type="text" placeholder="123 Pine Street, NY">
      <button type="button" id="get-loc" style="margin-top:6px;padding:6px 12px;background:var(--accent);color:white;border:0;border-radius:6px;cursor:pointer">📍 Use Current Location</button>
    </div>
    <div class="field upload" id="u">📷 Tap to open camera (REQUIRED)</div>
    <img id="preview" class="preview-img" style="display:none" alt="preview">
    <div id="imageError" style="color:#ef4444;font-size:12px;margin-top:4px;display:none">⚠️ Camera image is required</div>
    <button class="btn-submit" id="submit">SUBMIT REPORT</button>
  `;
  container.appendChild(form);

  // Get current location
  const getLocBtn = form.querySelector('#get-loc');
  getLocBtn.onclick = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          form.querySelector('#loc').value = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
          getLocBtn.textContent = '✓ Location Captured';
        },
        () => alert('Could not get location')
      );
    }
  };

  const uploadArea = form.querySelector('#u');
  uploadArea.onclick = () => cameraInput.click();

  let lastFile = null;
  cameraInput.onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    lastFile = file;
    const preview = form.querySelector('#preview');
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
  };

  form.querySelector('#submit').onclick = async () => {
    const title = form.querySelector('#title').value.trim();
    const cat = form.querySelector('#cat').value;
    const desc = form.querySelector('#desc').value;
    const loc = form.querySelector('#loc').value;
    const imageError = form.querySelector('#imageError');
    
    // Hide previous errors
    imageError.style.display = 'none';
    
    if (!title || !cat) {
      return alert('Please enter title and choose category');
    }

    // Check if camera image is provided (REQUIRED)
    if (!lastFile) {
      imageError.style.display = 'block';
      return alert('Camera image is required. Please take a photo using the camera.');
    }

    const formData = new FormData();
    formData.append('image', lastFile); // Image is required
    formData.append('title', title);
    formData.append('category', cat);
    formData.append('description', desc);
    formData.append('location', loc);
    if (userLocation) {
      formData.append('latitude', userLocation.lat);
      formData.append('longitude', userLocation.lng);
    }
    formData.append('user_id', currentUserId || currentUser?.id || 'anonymous');

    try {
      const response = await fetch('/api/incidents', {
        method: 'POST',
        body: formData
      });
      
      const data = await response.json();
      
      if (response.ok && data.status === 'success') {
        // Show success message with location details
        let message = '✅ Report submitted successfully!\n\n';
        message += `📍 Location: ${data.full_address || data.place_name || loc}\n`;
        if (data.city) message += `🏙️ City: ${data.city}\n`;
        if (data.state) message += `🗺️ State: ${data.state}\n`;
        if (data.google_maps_link) {
          message += `\n🔗 View on map: ${data.google_maps_link}`;
        }
        
        alert(message);
        await fetchIncidents();
        state.view = 'home';
        renderMain();
      } else {
        // Show error message from server
        const errorMsg = data.message || data.error || 'Failed to submit report';
        alert(`❌ ${errorMsg}`);
        if (data.status === 'error' && data.message.includes('Camera image')) {
          imageError.style.display = 'block';
        }
      }
    } catch (err) {
      console.error('Submit error:', err);
      alert('❌ Error submitting report. Please check your connection and try again.');
    }
  };

  container.appendChild(renderNav(''));
  return container;
}

function renderHistory(){
  const container = el('div','col'); 
  container.appendChild(renderHeader('Your Reports'));
  const wrapper = el('div'); 
  wrapper.innerHTML = `<h3 class="small">This Month</h3>`;
  const timeline = el('div','timeline');
  
  const userIncidents = INCIDENTS.filter(i => i.user_id === currentUserId);
  if (userIncidents.length === 0) {
    timeline.innerHTML = '<div style="text-align:center;padding:20px;color:var(--muted)">No reports yet</div>';
  } else {
    userIncidents.forEach(it=>{
      const t = el('div','timeline-item');
      t.innerHTML = `<div class="timeline-title">${it.title} 
                       <span style="margin-left:8px" class="status ${statusClass(it.status)}">${it.status}</span>
                     </div>
                     <div class="small">📍 ${getExactLocation(it)}</div>
                     <div class="small" style="margin-top:4px;color:var(--accent)">🕐 ${formatTime(it)}</div>`;
      timeline.appendChild(t);
    });
  }
  wrapper.appendChild(timeline);
  container.appendChild(wrapper);
  container.appendChild(renderNav('history'));
  return container;
}

async function renderAlerts(){
  const container = el('div','col'); 
  container.appendChild(renderHeader('Alerts'));
  const list = el('div'); 
  list.innerHTML = '<h4 class="small">Nearby Emergencies</h4><div class="space"></div>';
  
  const alerts = await fetchNearbyAlerts();
  if (alerts.length === 0) {
    list.innerHTML += '<div style="text-align:center;padding:20px;color:var(--muted)">No nearby emergencies</div>';
  } else {
    alerts.forEach(a=>{
      const card = el('div','alert-card'); 
      const stripe = el('div','alert-type'); 
      stripe.style.background = '#ffebe9'; 
      stripe.style.width='6px'; 
      stripe.style.borderRadius='6px';
      const body = el('div','inc-body'); 
      const distance = a.distance ? `${Math.round(a.distance)}m away` : '';
      body.innerHTML = `<div style="display:flex;justify-content:space-between">
                          <div style="font-weight:600">${iconFor(a.category)} ${a.title}</div>
                          <div class="small">${distance}</div>
                        </div>
                        <div class="small">📍 ${getExactLocation(a)}</div>
                        <div class="small" style="margin-top:4px;color:var(--accent)">🕐 ${formatTime(a)}</div>`;
      card.appendChild(stripe); 
      card.appendChild(body); 
      list.appendChild(card);
    });
  }
  container.appendChild(list); 
  container.appendChild(renderNav('alerts')); 
  return container;
}

// Format time - use reported_datetime if available, otherwise calculate IST from created_at
function formatTime(incidentOrDateString) {
  let incident = null;
  let dateString = null;
  
  // Check if it's an incident object
  if (typeof incidentOrDateString === 'object' && incidentOrDateString !== null) {
    incident = incidentOrDateString;
    // If reported_datetime is available, use it directly
    if (incident.reported_datetime) {
      return incident.reported_datetime;
    }
    // Otherwise use created_at
    dateString = incident.created_at;
  } else {
    dateString = incidentOrDateString;
  }
  
  // Calculate IST time from date string
  if (!dateString) return 'Just now';
  
  try {
    const date = new Date(dateString);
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

// Router
function renderMain(){
  app.innerHTML = '';
  let node;
  switch(state.view){
    case 'home': node = renderHome(); break;
    case 'report': node = renderReport(); break;
    case 'history': node = renderHistory(); break;
    case 'alerts': node = renderAlerts(); break;
    default: node = renderHome();
  }
  app.appendChild(node);
}

// Initialize
(async () => {
  const authenticated = await checkAuth();
  if (authenticated) {
    getLocation();
    fetchIncidents();
    setInterval(fetchIncidents, 30000); // Refresh every 30 seconds
    
    // Update time display every second
    setInterval(() => {
      const timeElement = document.querySelector('.brand .small');
      if (timeElement) {
        timeElement.textContent = 'Current Time: ' + getCurrentISTDateTime() + ' IST';
      }
    }, 1000);
  }
})();
