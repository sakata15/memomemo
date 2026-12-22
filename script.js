// 状態管理
let memos = [];
let folders = []; // { id: string, name: string }
let passcodeHash = ''; // 共通パスコード（SHA-256ハッシュ）
let activeMemoId = null;
let selectedFolderId = 'all'; // 'all' | 'uncategorized' | フォルダID
const unlockedSessionIds = new Set();

// メモ内検索用
let searchMatches = [];
let currentMatchIndex = -1;

// DOM要素の取得
const appContainer = document.getElementById('app-container');
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');

const memoListEl = document.getElementById('memo-list');
const folderListEl = document.getElementById('folder-list');
const addBtn = document.getElementById('add-btn');
const passcodeSettingBtn = document.getElementById('passcode-setting-btn');
const addFolderBtn = document.getElementById('add-folder-btn');
const deleteBtn = document.getElementById('delete-btn');
const exportTxtBtn = document.getElementById('export-txt-btn');
const lockToggleBtn = document.getElementById('lock-toggle-btn');
const relockBtn = document.getElementById('relock-btn');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file');
const searchInput = document.getElementById('search-input');

// メモ内検索用DOM要素
const inMemoSearchWrap = document.getElementById('in-memo-search-wrap');
const inMemoSearchInput = document.getElementById('in-memo-search-input');
const inMemoSearchCount = document.getElementById('in-memo-search-count');
const searchPrevBtn = document.getElementById('search-prev-btn');
const searchNextBtn = document.getElementById('search-next-btn');
const searchClearBtn = document.getElementById('search-clear-btn');

const editorContainer = document.getElementById('editor-container');
const lockedScreen = document.getElementById('locked-screen');
const lockedMemoTitleEl = document.getElementById('locked-memo-title');
const unlockForm = document.getElementById('unlock-form');
const unlockInput = document.getElementById('unlock-input');
const unlockError = document.getElementById('unlock-error');
const emptyState = document.getElementById('empty-state');

const titleInput = document.getElementById('memo-title');
const contentInput = document.getElementById('memo-content');
const updatedAtEl = document.getElementById('updated-at');
const memoFolderSelect = document.getElementById('memo-folder-select');
const paperBtns = document.querySelectorAll('.paper-btn');

// 文字装飾・蛍光ペン用DOM要素
const boldBtn = document.getElementById('bold-btn');
const textColorBtns = document.querySelectorAll('.text-dot');
const markerBtns = document.querySelectorAll('.marker-dot');

// チェックリスト用DOM要素
const newCheckInput = document.getElementById('new-check-input');
const addCheckBtn = document.getElementById('add-check-btn');
const checklistItemsEl = document.getElementById('checklist-items');
const checklistProgressEl = document.getElementById('checklist-progress');

// --- HTMLから改行を保ってプレーンテキストに変換するヘルパー ---
function htmlToPlainText(html) {
  if (!html) return '';
  let text = html;

  // 検索ハイライト用の<mark>タグがあれば中身だけ残す
  text = text.replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, '$1');

  // 段落の区切り（div / p / li / br）を改行に変換
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/(div|p|li|h[1-6])>/gi, '\n');
  text = text.replace(/<(div|p|h[1-6])[^>]*>/gi, '');
  text = text.replace(/<li[^>]*>/gi, '・');

  // 残りのHTMLタグを除去
  text = text.replace(/<[^>]+>/g, '');

  // HTMLエンティティ（&nbsp; &lt; など）をデコード
  const temp = document.createElement('textarea');
  temp.innerHTML = text;
  text = temp.value;

  // ノーブレークスペースを通常スペースに
  text = text.replace(/\u00A0/g, ' ');

  // 末尾の余分な改行だけ軽く整える（空行・段落はそのまま保持）
  return text.replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '');
}

// --- サイドバー開閉 ---
toggleSidebarBtn.addEventListener('click', () => {
  appContainer.classList.toggle('sidebar-hidden');
  const isHidden = appContainer.classList.contains('sidebar-hidden');
  localStorage.setItem('memomo_sidebar_hidden', isHidden ? '1' : '0');
});

// --- メモ内検索ハイライト処理 ---
function clearHighlights() {
  const marks = contentInput.querySelectorAll('mark.search-hit');
  marks.forEach(mark => {
    const parent = mark.parentNode;
    if (parent) {
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    }
  });
  searchMatches = [];
  currentMatchIndex = -1;
  inMemoSearchCount.textContent = '';
}

function runInMemoSearch() {
  clearHighlights();
  const query = inMemoSearchInput.value.trim();
  if (!query) return;

  const queryLower = query.toLowerCase();
  const walker = document.createTreeWalker(contentInput, NodeFilter.SHOW_TEXT, null);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.toLowerCase().includes(queryLower)) {
      textNodes.push(node);
    }
  }

  textNodes.forEach(textNode => {
    const text = textNode.nodeValue;
    const lowerText = text.toLowerCase();
    const frag = document.createDocumentFragment();
    let lastIndex = 0;
    let idx = lowerText.indexOf(queryLower, lastIndex);

    while (idx !== -1) {
      if (idx > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, idx)));
      }
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      mark.textContent = text.slice(idx, idx + query.length);
      frag.appendChild(mark);
      searchMatches.push(mark);

      lastIndex = idx + query.length;
      idx = lowerText.indexOf(queryLower, lastIndex);
    }

    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
    textNode.parentNode.replaceChild(frag, textNode);
  });

  if (searchMatches.length > 0) {
    currentMatchIndex = 0;
    focusSearchMatch(0);
  } else {
    inMemoSearchCount.textContent = '0件';
  }
}

function focusSearchMatch(index) {
  if (searchMatches.length === 0) return;
  searchMatches.forEach(m => m.classList.remove('current'));
  currentMatchIndex = (index + searchMatches.length) % searchMatches.length;
  const target = searchMatches[currentMatchIndex];
  target.classList.add('current');
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  inMemoSearchCount.textContent = `${currentMatchIndex + 1}/${searchMatches.length}`;
}

inMemoSearchInput.addEventListener('input', runInMemoSearch);
inMemoSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    if (e.shiftKey) {
      focusSearchMatch(currentMatchIndex - 1);
    } else {
      focusSearchMatch(currentMatchIndex + 1);
    }
  }
});
searchNextBtn.addEventListener('click', () => focusSearchMatch(currentMatchIndex + 1));
searchPrevBtn.addEventListener('click', () => focusSearchMatch(currentMatchIndex - 1));
searchClearBtn.addEventListener('click', () => {
  inMemoSearchInput.value = '';
  clearHighlights();
});

// パスコードをSHA-256ハッシュに変換
async function hashPasscode(code) {
  const normalized = String(code).trim();
  if (window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode('memomo-salt-' + normalized);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return btoa(encodeURIComponent('memomo-salt-' + normalized));
}

// 共通パスコードの新規設定ダイアログ
async function setupNewPasscode() {
  const first = prompt('ロック用の共通パスコード（4桁以上の数字や合言葉）を設定してください:');
  if (!first || !first.trim()) return false;
  if (first.trim().length < 4) {
    alert('4文字以上で設定してください。');
    return false;
  }
  const second = prompt('確認のため、もう一度同じパスコードを入力してください:');
  if (first.trim() !== (second || '').trim()) {
    alert('パスコードが一致しませんでした。もう一度お試しください。');
    return false;
  }
  passcodeHash = await hashPasscode(first.trim());
  saveToStorage();
  alert('パスコードを設定しました！');
  return true;
}

passcodeSettingBtn.addEventListener('click', async () => {
  if (!passcodeHash) {
    await setupNewPasscode();
    return;
  }
  const current = prompt('現在のパスコードを入力してください（変更する場合）:');
  if (!current) return;
  const currentHash = await hashPasscode(current);
  if (currentHash !== passcodeHash) {
    alert('現在のパスコードが違います。');
    return;
  }
  await setupNewPasscode();
});

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/\n/g, '<br>');
}

// 初期化
function init() {
  const savedMemos = localStorage.getItem('pastel_memos');
  const savedFolders = localStorage.getItem('pastel_folders');
  passcodeHash = localStorage.getItem('memomo_passcode_hash') || '';

  if (localStorage.getItem('memomo_sidebar_hidden') === '1') {
    appContainer.classList.add('sidebar-hidden');
  }

  if (savedMemos) {
    try {
      memos = JSON.parse(savedMemos);
      memos.forEach(m => {
        if (!Array.isArray(m.checklist)) m.checklist = [];
        m.isLocked = Boolean(m.isLocked);
      });
    } catch (e) {
      memos = [];
    }
  }
  if (savedFolders) {
    try {
      folders = JSON.parse(savedFolders);
    } catch (e) {
      folders = [];
    }
  } else {
    folders = [
      { id: 'folder-work', name: '仕事・勉強' },
      { id: 'folder-private', name: 'プライベート' }
    ];
    saveToStorage();
  }

  renderFolders();
  updateFolderSelectOptions();
  renderList();
}

function saveToStorage() {
  localStorage.setItem('pastel_memos', JSON.stringify(memos));
  localStorage.setItem('pastel_folders', JSON.stringify(folders));
  localStorage.setItem('memomo_passcode_hash', passcodeHash);
}

function getFolderName(folderId) {
  if (!folderId) return '未分類';
  const found = folders.find(f => f.id === folderId);
  return found ? found.name : '未分類';
}

function renderFolders() {
  folderListEl.innerHTML = '';

  const fixedItems = [
    { id: 'all', name: 'すべて' },
    { id: 'uncategorized', name: '未分類' }
  ];

  fixedItems.forEach(item => {
    const li = document.createElement('li');
    li.className = `folder-chip ${selectedFolderId === item.id ? 'active' : ''}`;
    li.textContent = item.name;
    li.onclick = () => {
      selectedFolderId = item.id;
      renderFolders();
      renderList(searchInput.value);
    };
    folderListEl.appendChild(li);
  });

  folders.forEach(folder => {
    const li = document.createElement('li');
    li.className = `folder-chip ${selectedFolderId === folder.id ? 'active' : ''}`;

    const nameSpan = document.createElement('span');
    nameSpan.textContent = folder.name;
    li.appendChild(nameSpan);

    const delSpan = document.createElement('span');
    delSpan.className = 'folder-delete';
    delSpan.textContent = '×';
    delSpan.title = 'フォルダを削除';
    delSpan.onclick = (e) => {
      e.stopPropagation();
      deleteFolder(folder.id, folder.name);
    };
    li.appendChild(delSpan);

    li.onclick = () => {
      selectedFolderId = folder.id;
      renderFolders();
      renderList(searchInput.value);
    };

    folderListEl.appendChild(li);
  });
}

function updateFolderSelectOptions() {
  memoFolderSelect.innerHTML = '';

  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = '未分類';
  memoFolderSelect.appendChild(defaultOpt);

  folders.forEach(folder => {
    const opt = document.createElement('option');
    opt.value = folder.id;
    opt.textContent = folder.name;
    memoFolderSelect.appendChild(opt);
  });
}

addFolderBtn.addEventListener('click', () => {
  const name = prompt('新しいフォルダ名を入力してください:');
  if (!name || !name.trim()) return;

  const newFolder = {
    id: 'folder-' + Date.now(),
    name: name.trim()
  };
  folders.push(newFolder);
  saveToStorage();
  renderFolders();
  updateFolderSelectOptions();

  if (activeMemoId) {
    const memo = memos.find(m => m.id === activeMemoId);
    if (memo) memoFolderSelect.value = memo.folderId || '';
  }
});

function deleteFolder(folderId, folderName) {
  if (!confirm(`フォルダ「${folderName}」を削除しますか？\n（中のメモは消えず「未分類」になります）`)) return;

  folders = folders.filter(f => f.id !== folderId);
  memos.forEach(m => {
    if (m.folderId === folderId) {
      m.folderId = '';
    }
  });

  if (selectedFolderId === folderId) {
    selectedFolderId = 'all';
  }

  saveToStorage();
  renderFolders();
  updateFolderSelectOptions();
  renderList(searchInput.value);
}

function applyPaperStyle(style) {
  const validStyle = ['plain', 'lined', 'grid'].includes(style) ? style : 'plain';
  contentInput.classList.remove('paper-plain', 'paper-lined', 'paper-grid');
  contentInput.classList.add(`paper-${validStyle}`);

  paperBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.style === validStyle);
  });
}

function updateLockButtons(memo) {
  if (!memo) return;
  if (memo.isLocked) {
    lockToggleBtn.textContent = '🔓 ロック設定を解除';
    lockToggleBtn.classList.add('is-locked');
    relockBtn.classList.remove('hidden');
  } else {
    lockToggleBtn.textContent = '🔒 ロックする';
    lockToggleBtn.classList.remove('is-locked');
    relockBtn.classList.add('hidden');
  }
}

lockToggleBtn.addEventListener('click', async () => {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (!memo) return;

  if (!memo.isLocked) {
    if (!passcodeHash) {
      const ok = await setupNewPasscode();
      if (!ok) return;
    }
    memo.isLocked = true;
    unlockedSessionIds.delete(memo.id);
    saveToStorage();
    selectMemo(memo.id);
  } else {
    if (confirm('このメモのロック設定を完全に解除しますか？')) {
      memo.isLocked = false;
      unlockedSessionIds.delete(memo.id);
      saveToStorage();
      updateLockButtons(memo);
      renderList(searchInput.value);
    }
  }
});

relockBtn.addEventListener('click', () => {
  if (!activeMemoId) return;
  unlockedSessionIds.delete(activeMemoId);
  selectMemo(activeMemoId);
});

unlockForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeMemoId) return;
  const entered = unlockInput.value;
  if (!entered) return;

  const enteredHash = await hashPasscode(entered);
  if (enteredHash === passcodeHash) {
    unlockError.classList.add('hidden');
    unlockInput.value = '';
    unlockedSessionIds.add(activeMemoId);
    selectMemo(activeMemoId);
  } else {
    unlockError.classList.remove('hidden');
    unlockInput.value = '';
    unlockInput.focus();
  }
});

// --- 文字装飾・蛍光ペン処理 ---
function applyFormat(command, value = null) {
  if (!activeMemoId) return;
  if (searchMatches.length > 0) clearHighlights();
  contentInput.focus();
  document.execCommand('styleWithCSS', false, true);
  document.execCommand(command, false, value);
  updateActiveMemo();
}

boldBtn.addEventListener('mousedown', (e) => {
  e.preventDefault();
  applyFormat('bold');
});

textColorBtns.forEach(btn => {
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    applyFormat('foreColor', btn.dataset.color);
  });
});

markerBtns.forEach(btn => {
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    applyFormat('hiliteColor', btn.dataset.bg);
  });
});

contentInput.addEventListener('paste', (e) => {
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text/plain');
  document.execCommand('insertText', false, text);
});

function renderChecklist(memo) {
  checklistItemsEl.innerHTML = '';
  if (!memo) return;

  const list = memo.checklist || [];
  const doneCount = list.filter(item => item.done).length;
  checklistProgressEl.textContent = list.length > 0 ? `${doneCount} / ${list.length} 完了` : '';

  list.forEach(item => {
    const li = document.createElement('li');
    li.className = `check-item ${item.done ? 'done' : ''}`;

    const circleBtn = document.createElement('button');
    circleBtn.type = 'button';
    circleBtn.className = 'check-circle';
    circleBtn.setAttribute('aria-label', item.done ? '未完了に戻す' : '完了にする');
    circleBtn.onclick = () => toggleCheckItem(item.id);

    const textInput = document.createElement('input');
    textInput.type = 'text';
    textInput.className = 'check-text';
    textInput.value = item.text;
    textInput.oninput = (e) => {
      item.text = e.target.value;
      touchUpdatedAt(memo);
      saveToStorage();
      renderList(searchInput.value);
    };

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'check-del-btn';
    delBtn.textContent = '×';
    delBtn.title = '項目を削除';
    delBtn.onclick = () => deleteCheckItem(item.id);

    li.appendChild(circleBtn);
    li.appendChild(textInput);
    li.appendChild(delBtn);
    checklistItemsEl.appendChild(li);
  });
}

function touchUpdatedAt(memo) {
  memo.updatedAt = new Date().toLocaleString('ja-JP');
  updatedAtEl.textContent = `最終更新: ${memo.updatedAt}`;
}

function addCheckItem() {
  if (!activeMemoId) return;
  const text = newCheckInput.value.trim();
  if (!text) return;

  const memo = memos.find(m => m.id === activeMemoId);
  if (!memo) return;

  if (!Array.isArray(memo.checklist)) memo.checklist = [];
  memo.checklist.push({
    id: 'chk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    text: text,
    done: false
  });

  newCheckInput.value = '';
  touchUpdatedAt(memo);
  saveToStorage();
  renderChecklist(memo);
  renderList(searchInput.value);
}

function toggleCheckItem(itemId) {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (!memo || !memo.checklist) return;

  const target = memo.checklist.find(i => i.id === itemId);
  if (target) {
    target.done = !target.done;
    touchUpdatedAt(memo);
    saveToStorage();
    renderChecklist(memo);
    renderList(searchInput.value);
  }
}

function deleteCheckItem(itemId) {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (!memo || !memo.checklist) return;

  memo.checklist = memo.checklist.filter(i => i.id !== itemId);
  touchUpdatedAt(memo);
  saveToStorage();
  renderChecklist(memo);
  renderList(searchInput.value);
}

addCheckBtn.addEventListener('click', addCheckItem);
newCheckInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    addCheckItem();
  }
});

function renderList(filterText = '') {
  memoListEl.innerHTML = '';

  const filteredMemos = memos.filter(memo => {
    if (selectedFolderId === 'uncategorized') {
      if (memo.folderId) return false;
    } else if (selectedFolderId !== 'all') {
      if (memo.folderId !== selectedFolderId) return false;
    }

    const keyword = filterText.toLowerCase();
    if (!keyword) return true;

    if (memo.isLocked && !unlockedSessionIds.has(memo.id)) {
      return (memo.title || '').toLowerCase().includes(keyword);
    }

    const inChecklist = Array.isArray(memo.checklist) &&
      memo.checklist.some(item => (item.text || '').toLowerCase().includes(keyword));

    return (
      (memo.title || '').toLowerCase().includes(keyword) ||
      (memo.content || '').toLowerCase().includes(keyword) ||
      inChecklist
    );
  });

  filteredMemos.forEach(memo => {
    const li = document.createElement('li');
    li.className = `memo-item ${memo.id === activeMemoId ? 'active' : ''}`;
    li.onclick = () => selectMemo(memo.id);

    const topRow = document.createElement('div');
    topRow.className = 'memo-item-top';

    const title = document.createElement('div');
    title.className = 'memo-item-title';
    const lockPrefix = memo.isLocked ? '🔒 ' : '';
    title.textContent = lockPrefix + (memo.title || '無題のメモ');

    const badge = document.createElement('span');
    badge.className = 'memo-item-badge';
    badge.textContent = getFolderName(memo.folderId);

    topRow.appendChild(title);
    topRow.appendChild(badge);

    const preview = document.createElement('div');
    preview.className = 'memo-item-preview';

    if (memo.isLocked && !unlockedSessionIds.has(memo.id)) {
      preview.textContent = '🔒 ロックされたメモ';
    } else {
      const checkCount = Array.isArray(memo.checklist) ? memo.checklist.length : 0;
      const plainText = (memo.content || '').replace(/\n+/g, ' ').trim();
      if (plainText) {
        preview.textContent = plainText;
      } else if (checkCount > 0) {
        const done = memo.checklist.filter(i => i.done).length;
        preview.textContent = `☑️ リスト (${done}/${checkCount})`;
      } else {
        preview.textContent = '内容なし';
      }
    }

    li.appendChild(topRow);
    li.appendChild(preview);
    memoListEl.appendChild(li);
  });
}

function selectMemo(id) {
  if (activeMemoId && activeMemoId !== id) {
    unlockedSessionIds.delete(activeMemoId);
  }
  inMemoSearchInput.value = '';
  clearHighlights();

  activeMemoId = id;
  const memo = memos.find(m => m.id === id);

  if (!memo) {
    editorContainer.classList.add('hidden');
    lockedScreen.classList.add('hidden');
    inMemoSearchWrap.classList.add('hidden');
    emptyState.classList.remove('hidden');
    renderList(searchInput.value);
    return;
  }

  emptyState.classList.add('hidden');

  if (memo.isLocked && !unlockedSessionIds.has(memo.id)) {
    editorContainer.classList.add('hidden');
    inMemoSearchWrap.classList.add('hidden');
    lockedScreen.classList.remove('hidden');
    lockedMemoTitleEl.textContent = memo.title || '無題のメモ';
    unlockError.classList.add('hidden');
    unlockInput.value = '';
    renderList(searchInput.value);
    setTimeout(() => unlockInput.focus(), 50);
    return;
  }

  lockedScreen.classList.add('hidden');
  editorContainer.classList.remove('hidden');
  inMemoSearchWrap.classList.remove('hidden');
  titleInput.value = memo.title || '';

  if (typeof memo.contentHtml === 'string') {
    contentInput.innerHTML = memo.contentHtml;
  } else {
    contentInput.innerHTML = memo.content ? escapeHtml(memo.content) : '';
  }

  updatedAtEl.textContent = `最終更新: ${memo.updatedAt || '-'}`;
  memoFolderSelect.value = memo.folderId || '';
  applyPaperStyle(memo.paperStyle || 'plain');
  updateLockButtons(memo);
  renderChecklist(memo);
  renderList(searchInput.value);
}

addBtn.addEventListener('click', () => {
  const now = new Date().toLocaleString('ja-JP');
  const initialFolderId =
    selectedFolderId !== 'all' && selectedFolderId !== 'uncategorized'
      ? selectedFolderId
      : '';

  const newMemo = {
    id: Date.now().toString(),
    title: '',
    content: '',
    contentHtml: '',
    folderId: initialFolderId,
    paperStyle: 'plain',
    checklist: [],
    isLocked: false,
    updatedAt: now
  };
  memos.unshift(newMemo);
  saveToStorage();
  selectMemo(newMemo.id);
  titleInput.focus();
});

function updateActiveMemo() {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (memo) {
    memo.title = titleInput.value;
    if (contentInput.innerHTML === '<br>') {
      contentInput.innerHTML = '';
    }
    const clone = contentInput.cloneNode(true);
    clone.querySelectorAll('mark.search-hit').forEach(mark => {
      mark.replaceWith(document.createTextNode(mark.textContent));
    });
    clone.normalize();
    memo.contentHtml = clone.innerHTML;
    // 改行・段落を保ったままプレーンテキストを保存
    memo.content = htmlToPlainText(clone.innerHTML);

    touchUpdatedAt(memo);
    saveToStorage();
    renderList(searchInput.value);
  }
}

titleInput.addEventListener('input', updateActiveMemo);
contentInput.addEventListener('input', updateActiveMemo);

memoFolderSelect.addEventListener('change', (e) => {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (memo) {
    memo.folderId = e.target.value;
    saveToStorage();
    renderList(searchInput.value);
  }
});

paperBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    if (!activeMemoId) return;
    const memo = memos.find(m => m.id === activeMemoId);
    if (memo) {
      memo.paperStyle = btn.dataset.style;
      applyPaperStyle(memo.paperStyle);
      saveToStorage();
    }
  });
});

deleteBtn.addEventListener('click', () => {
  if (!activeMemoId) return;
  if (confirm('このメモを削除しますか？')) {
    unlockedSessionIds.delete(activeMemoId);
    memos = memos.filter(m => m.id !== activeMemoId);
    activeMemoId = null;
    saveToStorage();
    selectMemo(null);
  }
});

searchInput.addEventListener('input', (e) => {
  renderList(e.target.value);
});

// --- テキストファイル(.txt)出力機能（改行・段落を保持） ---
exportTxtBtn.addEventListener('click', () => {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (!memo) return;

  const title = memo.title || '無題のメモ';
  const lines = [];

  lines.push(title);
  lines.push(`最終更新: ${memo.updatedAt || '-'}`);
  lines.push(`フォルダ: ${getFolderName(memo.folderId)}`);
  lines.push('----------------------------------------');
  lines.push('');

  // 保存済みHTMLから改行・段落を確実に復元（過去のメモにも対応）
  const bodyText = typeof memo.contentHtml === 'string'
    ? htmlToPlainText(memo.contentHtml)
    : (memo.content || '');

  if (bodyText.trim()) {
    lines.push(...bodyText.split(/\r?\n/));
    lines.push('');
  }

  if (Array.isArray(memo.checklist) && memo.checklist.length > 0) {
    lines.push('【チェックリスト】');
    memo.checklist.forEach(item => {
      const mark = item.done ? '[x]' : '[ ]';
      lines.push(`${mark} ${item.text}`);
    });
    lines.push('');
  }

  // CRLF(\r\n)＋BOM付きUTF-8で出力し、メモ帳などでも改行・文字化けなく表示
  const textData = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([textData], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const safeTitle = title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle}.txt`;
  a.click();

  URL.revokeObjectURL(url);
});

// --- JSON書き出し機能 ---
exportBtn.addEventListener('click', () => {
  if (memos.length === 0 && folders.length === 0) {
    alert('書き出すデータがありません。');
    return;
  }
  const exportPayload = {
    version: 4,
    passcodeHash: passcodeHash,
    folders: folders,
    memos: memos
  };
  const dataStr = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `memomo_${dateStr}.json`;
  a.click();

  URL.revokeObjectURL(url);
});

// --- JSON読み込み機能 ---
importBtn.addEventListener('click', () => {
  importFileInput.value = '';
  importFileInput.click();
});

importFileInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const rawText = (event.target.result || '').replace(/^\uFEFF/, '').trim();
      if (!rawText) {
        alert('ファイルの中身が空です。ダウンロードが完了しているか確認してください。');
        return;
      }

      const parsed = JSON.parse(rawText);
      let importedMemos = [];
      let importedFolders = [];
      let importedPasscodeHash = '';

      if (Array.isArray(parsed)) {
        importedMemos = parsed;
      } else if (parsed && Array.isArray(parsed.memos)) {
        importedMemos = parsed.memos;
        importedFolders = Array.isArray(parsed.folders) ? parsed.folders : [];
        importedPasscodeHash = parsed.passcodeHash || '';
      } else {
        alert('無効なJSONフォーマットです。');
        return;
      }

      importedMemos = importedMemos.map((m, idx) => ({
        id: String(m.id || `${Date.now()}-${idx}`),
        title: m.title || '',
        content: m.content || '',
        contentHtml: typeof m.contentHtml === 'string' ? m.contentHtml : (m.content ? escapeHtml(m.content) : ''),
        folderId: m.folderId || '',
        paperStyle: m.paperStyle || 'plain',
        checklist: Array.isArray(m.checklist) ? m.checklist : [],
        isLocked: Boolean(m.isLocked),
        updatedAt: m.updatedAt || new Date().toLocaleString('ja-JP')
      }));

      if (confirm(`JSONから ${importedMemos.length} 件のメモが見つかりました。\n現在のデータに「追加」しますか？\n（「キャンセル」を押すと現在のデータは上書きされます）`)) {
        const existingFolderIds = new Set(folders.map(f => String(f.id)));
        importedFolders.forEach(f => {
          if (f && f.id && !existingFolderIds.has(String(f.id))) {
            folders.push({ id: String(f.id), name: f.name || '無題フォルダ' });
          }
        });

        const existingSignatures = new Set(
          memos.map(m => `${m.title}|${m.content}|${m.updatedAt}`)
        );
        const newMemos = importedMemos
          .filter(m => !existingSignatures.has(`${m.title}|${m.content}|${m.updatedAt}`))
          .map((m, i) => ({
            ...m,
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`
          }));

        memos = [...newMemos, ...memos];
        if (!passcodeHash && importedPasscodeHash) {
          passcodeHash = importedPasscodeHash;
        }
      } else {
        folders = importedFolders.map(f => ({ id: String(f.id), name: f.name || '無題フォルダ' }));
        memos = importedMemos;
        if (importedPasscodeHash) {
          passcodeHash = importedPasscodeHash;
        }
      }

      unlockedSessionIds.clear();
      saveToStorage();
      selectedFolderId = 'all';
      activeMemoId = null;
      renderFolders();
      updateFolderSelectOptions();
      selectMemo(null);
      alert(`${importedMemos.length} 件のメモを読み込みました！`);
    } catch (err) {
      alert('ファイルの読み込みに失敗しました。\n詳細: ' + err.message);
    }
    importFileInput.value = '';
  };

  reader.onerror = () => {
    alert('ファイルの読み取り中にエラーが発生しました。');
  };

  reader.readAsText(file, 'UTF-8');
});

// アプリ起動
init();

// Service Workerの登録（自動更新対応）
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        registration.update();
      })
      .catch((err) => console.error('Service Worker 登録失敗:', err));
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
}