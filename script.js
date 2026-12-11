// 状態管理
let memos = [];
let folders = []; // { id: string, name: string }
let activeMemoId = null;
let selectedFolderId = 'all'; // 'all' | 'uncategorized' | フォルダID

// DOM要素の取得
const memoListEl = document.getElementById('memo-list');
const folderListEl = document.getElementById('folder-list');
const addBtn = document.getElementById('add-btn');
const addFolderBtn = document.getElementById('add-folder-btn');
const deleteBtn = document.getElementById('delete-btn');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file');
const searchInput = document.getElementById('search-input');

const editorContainer = document.getElementById('editor-container');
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

// HTMLを安全なテキストに変換（旧データの初期表示用）
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/\n/g, '<br>');
}

// 初期化
function init() {
  const savedMemos = localStorage.getItem('pastel_memos');
  const savedFolders = localStorage.getItem('pastel_folders');

  if (savedMemos) {
    try {
      memos = JSON.parse(savedMemos);
      memos.forEach(m => {
        if (!Array.isArray(m.checklist)) m.checklist = [];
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

// LocalStorageへ保存
function saveToStorage() {
  localStorage.setItem('pastel_memos', JSON.stringify(memos));
  localStorage.setItem('pastel_folders', JSON.stringify(folders));
}

// フォルダ名を取得するヘルパー
function getFolderName(folderId) {
  if (!folderId) return '未分類';
  const found = folders.find(f => f.id === folderId);
  return found ? found.name : '未分類';
}

// フォルダ一覧の描画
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

// エディタ内のフォルダ選択肢を更新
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

// フォルダ新規作成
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

// フォルダ削除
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

// 用紙スタイル（無地・罫線・方眼）を適用
function applyPaperStyle(style) {
  const validStyle = ['plain', 'lined', 'grid'].includes(style) ? style : 'plain';
  contentInput.classList.remove('paper-plain', 'paper-lined', 'paper-grid');
  contentInput.classList.add(`paper-${validStyle}`);

  paperBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.style === validStyle);
  });
}

// --- 文字装飾・蛍光ペン処理 ---
function applyFormat(command, value = null) {
  if (!activeMemoId) return;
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

// チェックリストの描画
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

// メモ一覧の描画
function renderList(filterText = '') {
  memoListEl.innerHTML = '';

  const filteredMemos = memos.filter(memo => {
    if (selectedFolderId === 'uncategorized') {
      if (memo.folderId) return false;
    } else if (selectedFolderId !== 'all') {
      if (memo.folderId !== selectedFolderId) return false;
    }

    const keyword = filterText.toLowerCase();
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
    title.textContent = memo.title || '無題のメモ';

    const badge = document.createElement('span');
    badge.className = 'memo-item-badge';
    badge.textContent = getFolderName(memo.folderId);

    topRow.appendChild(title);
    topRow.appendChild(badge);

    const preview = document.createElement('div');
    preview.className = 'memo-item-preview';
    const checkCount = Array.isArray(memo.checklist) ? memo.checklist.length : 0;
    const plainText = (memo.content || '').trim();
    if (plainText) {
      preview.textContent = plainText;
    } else if (checkCount > 0) {
      const done = memo.checklist.filter(i => i.done).length;
      preview.textContent = `☑️ リスト (${done}/${checkCount})`;
    } else {
      preview.textContent = '内容なし';
    }

    li.appendChild(topRow);
    li.appendChild(preview);
    memoListEl.appendChild(li);
  });
}

// メモの選択
function selectMemo(id) {
  activeMemoId = id;
  const memo = memos.find(m => m.id === id);

  if (memo) {
    editorContainer.classList.remove('hidden');
    emptyState.classList.add('hidden');
    titleInput.value = memo.title || '';

    if (typeof memo.contentHtml === 'string') {
      contentInput.innerHTML = memo.contentHtml;
    } else {
      contentInput.innerHTML = memo.content ? escapeHtml(memo.content) : '';
    }

    updatedAtEl.textContent = `最終更新: ${memo.updatedAt || '-'}`;
    memoFolderSelect.value = memo.folderId || '';
    applyPaperStyle(memo.paperStyle || 'plain');
    renderChecklist(memo);
  } else {
    editorContainer.classList.add('hidden');
    emptyState.classList.remove('hidden');
  }
  renderList(searchInput.value);
}

// 新規メモ作成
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
    updatedAt: now
  };
  memos.unshift(newMemo);
  saveToStorage();
  selectMemo(newMemo.id);
  titleInput.focus();
});

// メモの編集（自動保存）
function updateActiveMemo() {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (memo) {
    memo.title = titleInput.value;
    if (contentInput.innerHTML === '<br>') {
      contentInput.innerHTML = '';
    }
    memo.contentHtml = contentInput.innerHTML;
    memo.content = contentInput.innerText || '';
    touchUpdatedAt(memo);
    saveToStorage();
    renderList(searchInput.value);
  }
}

titleInput.addEventListener('input', updateActiveMemo);
contentInput.addEventListener('input', updateActiveMemo);

// フォルダ変更イベント
memoFolderSelect.addEventListener('change', (e) => {
  if (!activeMemoId) return;
  const memo = memos.find(m => m.id === activeMemoId);
  if (memo) {
    memo.folderId = e.target.value;
    saveToStorage();
    renderList(searchInput.value);
  }
});

// 背景スタイル（無地・罫線・方眼）変更イベント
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

// メモの削除
deleteBtn.addEventListener('click', () => {
  if (!activeMemoId) return;
  if (confirm('このメモを削除しますか？')) {
    memos = memos.filter(m => m.id !== activeMemoId);
    activeMemoId = null;
    saveToStorage();
    selectMemo(null);
  }
});

// 検索機能
searchInput.addEventListener('input', (e) => {
  renderList(e.target.value);
});

// --- JSON書き出し機能 ---
exportBtn.addEventListener('click', () => {
  if (memos.length === 0 && folders.length === 0) {
    alert('書き出すデータがありません。');
    return;
  }
  const exportPayload = {
    version: 3,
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

// --- JSON読み込み機能（スマホ・iOS対応強化版） ---
importBtn.addEventListener('click', () => {
  importFileInput.value = ''; // 同じファイルを再選択できるように先にリセット
  importFileInput.click();
});

importFileInput.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      // スマホ経由で付きやすいBOM（目に見えない先頭文字）を除去
      const rawText = (event.target.result || '').replace(/^\uFEFF/, '').trim();
      if (!rawText) {
        alert('ファイルの中身が空です。iCloud Driveなどにダウンロードが完了しているか確認してください。');
        return;
      }

      const parsed = JSON.parse(rawText);
      let importedMemos = [];
      let importedFolders = [];

      if (Array.isArray(parsed)) {
        importedMemos = parsed;
      } else if (parsed && Array.isArray(parsed.memos)) {
        importedMemos = parsed.memos;
        importedFolders = Array.isArray(parsed.folders) ? parsed.folders : [];
      } else {
        alert('無効なJSONフォーマットです。');
        return;
      }

      // 各メモのデータを安全な形に整える
      importedMemos = importedMemos.map((m, idx) => ({
        id: String(m.id || `${Date.now()}-${idx}`),
        title: m.title || '',
        content: m.content || '',
        contentHtml: typeof m.contentHtml === 'string' ? m.contentHtml : (m.content ? escapeHtml(m.content) : ''),
        folderId: m.folderId || '',
        paperStyle: m.paperStyle || 'plain',
        checklist: Array.isArray(m.checklist) ? m.checklist : [],
        updatedAt: m.updatedAt || new Date().toLocaleString('ja-JP')
      }));

      if (confirm(`JSONから ${importedMemos.length} 件のメモが見つかりました。\n現在のデータに「追加」しますか？\n（「キャンセル」を押すと現在のデータは上書きされます）`)) {
        const existingFolderIds = new Set(folders.map(f => String(f.id)));
        importedFolders.forEach(f => {
          if (f && f.id && !existingFolderIds.has(String(f.id))) {
            folders.push({ id: String(f.id), name: f.name || '無題フォルダ' });
          }
        });

        const existingMemoIds = new Set(memos.map(m => String(m.id)));
        const newMemos = importedMemos.filter(m => !existingMemoIds.has(m.id));
        memos = [...newMemos, ...memos];
      } else {
        folders = importedFolders.map(f => ({ id: String(f.id), name: f.name || '無題フォルダ' }));
        memos = importedMemos;
      }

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