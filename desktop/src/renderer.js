const $ = (id) => document.getElementById(id);

let devices = [];
let currentDevice = null;
let connections = {};
let myId = '';

function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

function fileExt(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toUpperCase().slice(0, 4) : 'FILE';
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function renderDevices() {
  const list = $('deviceList');
  if (!devices.length) {
    list.innerHTML = '<div style="padding:20px 12px;text-align:center;color:var(--muted);font-size:11px;line-height:1.6">还没有设备<br>点击右上角 + 添加</div>';
    return;
  }
  list.innerHTML = devices
    .map((d) => {
      const on = connections[d.id] && connections[d.id].connected;
      return `<div class="device-item ${currentDevice && currentDevice.id === d.id ? 'active' : ''}" data-id="${esc(d.id)}">
        <div class="device-avatar">${esc(d.name.charAt(0).toUpperCase())}</div>
        <div class="device-info">
          <div class="device-name">${esc(d.name)}</div>
          <div class="device-sub"><span class="conn-dot ${on ? 'on' : ''}"></span>${on ? '在线 · ' + esc(d.type || '直连') : '离线'}</div>
        </div>
      </div>`;
    })
    .join('');
  list.querySelectorAll('.device-item').forEach((el) => {
    el.addEventListener('click', () => selectDevice(el.dataset.id));
  });
}

async function refreshConnections() {
  try {
    connections = await window.synchat.getConnections();
    renderDevices();
    if (currentDevice) {
      const on = connections[currentDevice.id] && connections[currentDevice.id].connected;
      $('chatConn').textContent = on ? '● 在线' : '○ 离线';
      $('chatConn').className = 'chat-conn ' + (on ? 'on' : '');
    }
  } catch (e) {}
}

async function loadDevices() {
  devices = await window.synchat.getDevices();
  renderDevices();
  await refreshConnections();
}

function selectDevice(id) {
  currentDevice = devices.find((d) => d.id === id) || null;
  if (!currentDevice) return;
  $('emptyState').classList.add('hidden');
  $('chatInner').classList.remove('hidden');
  $('chatName').textContent = currentDevice.name;
  renderDevices();
  loadMessages();
}

function addMessage(msg) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (msg.out ? 'out' : 'in');
  const statusHtml = msg.out
    ? `<div class="msg-status ${msg.status === 'done' ? 'done' : 'pending'}">${msg.status === 'done' ? '✓ 已同步' : '⟳ 同步中'}</div>`
    : '';
  wrap.innerHTML = `<div class="msg-inner">
    <div class="file-card" data-name="${esc(msg.name)}">
      <div class="file-icon">${esc(fileExt(msg.name))}</div>
      <div class="file-info">
        <div class="file-name">${esc(msg.name)}</div>
        <div class="file-size">${fmtSize(msg.size)}</div>
      </div>
    </div>
    ${statusHtml}
    <div class="msg-meta">${fmtTime(msg.time)}</div>
  </div>`;
  wrap.querySelector('.file-card').addEventListener('click', () => {
    window.synchat.openFolder(currentDevice.id);
  });
  $('messages').appendChild(wrap);
  $('messages').scrollTop = $('messages').scrollHeight;
}

async function loadMessages() {
  if (!currentDevice) return;
  $('messages').innerHTML = '';
  const files = await window.synchat.listChatFiles(currentDevice.id);
  files.forEach((f) => addMessage({ name: f.name, size: f.size, time: f.mtime, out: true, status: 'done' }));
}

async function sendFiles(files) {
  if (!currentDevice || !files.length) return;
  const results = await window.synchat.sendFiles(currentDevice.id, files);
  const now = Date.now();
  results.forEach((r, i) => {
    if (r.ok) {
      addMessage({ name: r.name, size: 0, time: now + i, out: true, status: 'pending' });
    }
  });
  // 短暂延迟后刷新真实大小并标记
  setTimeout(() => {
    if (currentDevice) loadMessages();
  }, 2500);
}

$('addDeviceBtn').addEventListener('click', () => {
  $('addModal').classList.remove('hidden');
  $('inputDeviceId').focus();
});
$('modalMask').addEventListener('click', () => $('addModal').classList.add('hidden'));
$('cancelAdd').addEventListener('click', () => $('addModal').classList.add('hidden'));
$('confirmAdd').addEventListener('click', async () => {
  const deviceId = $('inputDeviceId').value.trim();
  const name = $('inputName').value.trim();
  $('modalError').textContent = '';
  if (!deviceId) {
    $('modalError').textContent = '请输入设备 ID';
    return;
  }
  try {
    await window.synchat.addDevice(deviceId, name);
    $('addModal').classList.add('hidden');
    $('inputDeviceId').value = '';
    $('inputName').value = '';
    await loadDevices();
  } catch (e) {
    $('modalError').textContent = '添加失败：' + e.message;
  }
});

$('myIdBox').addEventListener('click', () => {
  if (myId && navigator.clipboard) {
    navigator.clipboard.writeText(myId);
    const v = $('myIdValue');
    const old = v.textContent;
    v.textContent = '已复制 ✓';
    setTimeout(() => (v.textContent = old), 1200);
  }
});

$('pickBtn').addEventListener('click', async () => {
  const files = await window.synchat.pickFiles();
  sendFiles(files);
});

$('openFolderBtn').addEventListener('click', () => {
  if (currentDevice) window.synchat.openFolder(currentDevice.id);
});

const dropZone = $('dropZone');
['dragenter', 'dragover', 'dragleave', 'drop'].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
});
dropZone.addEventListener('dragenter', () => dropZone.classList.add('dragover'));
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  dropZone.classList.remove('dragover');
  const files = Array.from(e.dataTransfer.files).map((f) => f.path).filter(Boolean);
  sendFiles(files);
});

async function refreshMyId() {
  try {
    const id = await window.synchat.getMyId();
    if (id) {
      myId = id;
      $('myIdValue').textContent = id;
      return true;
    }
  } catch (e) {}
  $('myIdValue').textContent = '读取中…';
  return false;
}

window.synchat.onEngineStatus((s) => {
  $('engineDot').className = 'status-dot ' + (s.ready ? 'on' : 'err');
  $('engineText').textContent = s.ready
    ? '传输引擎已就绪'
    : '引擎启动失败' + (s.error ? '：' + s.error : '');
  if (s.ready) {
    refreshMyId().then((ok) => {
      if (ok) loadDevices().catch(() => {});
    });
  }
});
window.synchat.onSyncthingDown(() => {
  $('engineDot').className = 'status-dot err';
  $('engineText').textContent = '引擎已停止';
});
window.synchat.onItemFinished((d) => {
  if (currentDevice && currentDevice.id === d.deviceId && !d.error) {
    loadMessages();
  }
});

(async function init() {
  await refreshMyId();
  await loadDevices().catch(() => {});
  setInterval(async () => {
    await refreshConnections();
    if (!myId) await refreshMyId();
  }, 3000);
})();
