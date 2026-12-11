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

// 初期化
function init() {
  const savedMemos = localStorage.getItem('pastel_memos');
  const savedFolders = localStorage.getItem('pastel_folders');

  if (savedMemos) {
    memos = JSON.parse(savedMemos);
  }
  if (savedFolders) {
    folders = JSON.parse(savedFolders);
  } else {
    // 初期サンプルフォルダ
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

  // メモ編集中ならプルダウンの選択状態を維持
  if (activeMemoId) {
    const memo = memos.find(m => m.id === activeMemoId);
    if (memo) memoFolderSelect.value = memo.folderId || '';
  }
});

// フォルダ削除（中のメモは「未分類」に移動）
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

// メモ一覧の描画
function renderList(filterText = '') {
  memoListEl.innerHTML = '';

  const filteredMemos = memos.filter(memo => {
    // フォルダ絞り込み
    if (selectedFolderId === 'uncategorized') {
      if (memo.folderId) return false;
    } else if (selectedFolderId !== 'all') {
      if (memo.folderId !== selectedFolderId) return false;
    }

    // キーワード検索
    const keyword = filterText.toLowerCase();
    return (
      memo.title.toLowerCase().includes(keyword) ||
      memo.content.toLowerCase().includes(keyword)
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
    preview.textContent = memo.content || '内容なし';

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
    titleInput.value = memo.title;
    contentInput.value = memo.content;
    updatedAtEl.textContent = `最終更新: ${memo.updatedAt}`;
    memoFolderSelect.value = memo.folderId || '';
    applyPaperStyle(memo.paperStyle || 'plain');
  } else {
    editorContainer.classList.add('hidden');
    emptyState.classList.remove('hidden');
  }
  renderList(searchInput.value);
}

// 新規メモ作成（選択中のフォルダに自動分類）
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
    folderId: initialFolderId,
    paperStyle: 'plain',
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
    memo.content = contentInput.value;
    memo.updatedAt = new Date().toLocaleString('ja-JP');
    updatedAtEl.textContent = `最終更新: ${memo.updatedAt}`;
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

// --- JSON書き出し機能（メモ＋フォルダ両方保存） ---
exportBtn.addEventListener('click', () => {
  if (memos.length === 0 && folders.length === 0) {
    alert('書き出すデータがありません。');
    return;
  }
  const exportPayload = {
    version: 2,
    folders: folders,
    memos: memos
  };
  const dataStr = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `pastel_memo_${dateStr}.json`;
  a.click();

  URL.revokeObjectURL(url);
});

// --- JSON読み込み機能（旧形式の配列JSONにも対応） ---
importBtn.addEventListener('click', () => {
  importFileInput.click();
});

importFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const parsed = JSON.parse(event.target.result);
      let importedMemos = [];
      let importedFolders = [];

      if (Array.isArray(parsed)) {
        // 旧バージョン形式のJSON
        importedMemos = parsed;
      } else if (parsed && Array.isArray(parsed.memos)) {
        // フォルダ対応版JSON
        importedMemos = parsed.memos;
        importedFolders = Array.isArray(parsed.folders) ? parsed.folders : [];
      } else {
        alert('無効なJSONフォーマットです。');
        return;
      }

      if (confirm('現在のデータに読み込んだデータを追加しますか？\n（「キャンセル」を押すと現在のデータは上書きされます）')) {
        // フォルダをマージ
        const existingFolderIds = new Set(folders.map(f => f.id));
        importedFolders.forEach(f => {
          if (!existingFolderIds.has(f.id)) folders.push(f);
        });
        // メモをマージ
        const existingMemoIds = new Set(memos.map(m => m.id));
        const newMemos = importedMemos.filter(m => !existingMemoIds.has(m.id));
        memos = [...newMemos, ...memos];
      } else {
        folders = importedFolders;
        memos = importedMemos;
      }

      saveToStorage();
      selectedFolderId = 'all';
      activeMemoId = null;
      renderFolders();
      updateFolderSelectOptions();
      selectMemo(null);
      alert('JSONファイルを読み込みました！');
    } catch (err) {
      alert('ファイルの読み込みに失敗しました。正しいJSONファイルか確認してください。');
    }
    importFileInput.value = '';
  };
  reader.readAsText(file);
});

// アプリ起動
init();

// Service Workerの登録（自動更新対応）
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        // 起動時に更新がないかチェック
        registration.update();
      })
      .catch((err) => console.error('Service Worker 登録失敗:', err));
  });

  // 新しいService Workerに切り替わったら自動リロードして最新画面を反映
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
}