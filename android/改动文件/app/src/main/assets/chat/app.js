(function () {
  'use strict';

  var state = {
    devices: [],       // {id, name, connected, folderId, folderPath}
    current: null,     // 当前选中的设备 id
    files: {},         // deviceId -> [{name, size, mtime}]
    ready: false
  };

  var bridge = window.SynChat;

  function $(id) { return document.getElementById(id); }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function copyText(text) {
    if (bridge && bridge.copyToClipboard) {
      bridge.copyToClipboard(text);
      toast('已复制');
    }
  }

  // ---------- 设备与状态 ----------
  function refresh() {
    if (!bridge) return;
    var eng = bridge.engineStatus();
    state.ready = eng.ready;
    $('engineDot').className = 'dot ' + (eng.ready ? 'on' : 'err');
    $('engineText').textContent = eng.ready ? '引擎就绪' : '引擎未启动';

    var devices = bridge.getDevices();
    state.devices = devices || [];
    renderTabs();
    if (!state.current && state.devices.length) {
      state.current = state.devices[0].id;
    }
    // 校验当前设备还在
    if (state.current && !state.devices.some(function (d) { return d.id === state.current; })) {
      state.current = state.devices.length ? state.devices[0].id : null;
    }
    renderChat();
  }

  function renderTabs() {
    var box = $('tabs');
    box.innerHTML = '';
    if (!state.devices.length) return;
    state.devices.forEach(function (d) {
      var el = document.createElement('div');
      el.className = 'tab' + (d.id === state.current ? ' active' : '');
      el.innerHTML = '<span class="dot ' + (d.connected ? 'on' : '') + '"></span>' + escapeHtml(d.name);
      el.onclick = function () { state.current = d.id; renderTabs(); renderChat(); };
      box.appendChild(el);
    });
  }

  function currentDevice() {
    return state.devices.find(function (d) { return d.id === state.current; }) || null;
  }

  function fmtSize(n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fileIcon(name) {
    var ext = (name.split('.').pop() || '').toLowerCase();
    if (['apk','exe','msi','zip','rar','7z','tar','gz'].indexOf(ext) >= 0) return '📦';
    if (['jpg','jpeg','png','gif','bmp','webp'].indexOf(ext) >= 0) return '🖼️';
    if (['mp4','mkv','avi','mov','webm'].indexOf(ext) >= 0) return '🎬';
    if (['mp3','wav','flac','aac','m4a'].indexOf(ext) >= 0) return '🎵';
    if (['pdf','doc','docx','txt','xls','xlsx','ppt','pptx'].indexOf(ext) >= 0) return '📄';
    return '📎';
  }

  function renderChat() {
    var box = $('chat');
    var d = currentDevice();
    if (!d) {
      box.innerHTML = '<div class="empty"><div class="big">💬</div><div>还没有设备</div>' +
        '<div style="font-size:12px">点下方"添加设备"互加设备ID后开始传文件</div></div>';
      $('sendBtn').disabled = true;
      $('hint').textContent = '文件会同步到对方的共享文件夹';
      return;
    }
    $('sendBtn').disabled = !state.ready;
    $('hint').textContent = '共享文件夹：' + (d.folderPath || d.folderId);

    var files = bridge.listFiles(d.folderId) || [];
    state.files[d.id] = files;
    if (!files.length) {
      box.innerHTML = '<div class="empty"><div class="big">📂</div><div>与 ' + escapeHtml(d.name) +
        ' 的对话</div><div style="font-size:12px">点"发送文件"传文件给对方<br>对方发来的文件会出现在这里</div></div>';
      return;
    }
    var html = '';
    files.forEach(function (f) {
      var incoming = !f.outgoing; // 默认视为收到的
      html += '<div class="bubble ' + (incoming ? '' : 'me') + '">' +
        '<div class="file"><span class="icon">' + fileIcon(f.name) + '</span>' +
        '<div class="info"><div class="name">' + escapeHtml(f.name) + '</div>' +
        '<div class="meta">' + fmtSize(f.size) + ' · ' + fmtTime(f.mtime) + '</div>' +
        '<div class="status ' + (f.status === 'ok' ? 'ok' : (f.status === 'error' ? 'err' : 'wait')) + '">' +
        statusText(f.status) + '</div></div></div></div>';
    });
    box.innerHTML = html;
    box.scrollTop = box.scrollHeight;
  }

  function statusText(s) {
    if (s === 'ok') return '✓ 已同步';
    if (s === 'error') return '✗ 同步失败';
    if (s === 'sending') return '↗ 发送中…';
    return '⏳ 等待同步';
  }

  function fmtTime(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // ---------- 操作 ----------
  function showMyId() {
    var id = bridge ? bridge.getMyId() : '';
    $('myIdText').value = id;
    $('myIdModal').classList.add('show');
  }

  function showAddDevice() {
    $('devIdInput').value = '';
    $('devNameInput').value = '';
    $('addModal').classList.add('show');
  }

  function closeModal(id) { $(id).classList.remove('show'); }

  function addDevice() {
    var id = $('devIdInput').value.trim();
    var name = $('devNameInput').value.trim();
    if (!id) { toast('请输入设备 ID'); return; }
    try {
      var result = bridge.addDevice(id, name);
      closeModal('addModal');
      toast(result && result.ok ? '已添加，等待对方确认' : ('添加失败：' + (result && result.error || '未知错误')));
      refresh();
    } catch (e) {
      toast('添加失败：' + e.message);
    }
  }

  function pickFile() {
    var d = currentDevice();
    if (!d) { toast('请先选择设备'); return; }
    if (bridge) bridge.pickFile(d.folderId);
  }

  // 由原生在文件选中并复制后回调
  window.onFilesSent = function (result) {
    if (result && result.ok) {
      toast('已发送 ' + result.count + ' 个文件');
      refresh();
    } else {
      toast('发送失败：' + (result && result.error || '未知错误'));
    }
  };

  // 由原生在引擎状态变化时回调
  window.onEngineChanged = function () { refresh(); };

  // ---------- 启动 ----------
  var timer = setInterval(function () {
    if (bridge) { clearInterval(timer); refresh(); setInterval(refresh, 2500); }
  }, 200);

  window.copyText = copyText;
  window.showMyId = showMyId;
  window.showAddDevice = showAddDevice;
  window.closeModal = closeModal;
  window.addDevice = addDevice;
  window.pickFile = pickFile;
})();
