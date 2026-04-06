// WordMaster AI - Complete SPA Application
(function () {
  'use strict';

  // ============================================================
  // STORAGE MANAGER
  // ============================================================
  var Storage = {
    _prefix: 'wm_',
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(this._prefix + key);
        return raw !== null ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, val) {
      try { localStorage.setItem(this._prefix + key, JSON.stringify(val)); } catch (e) {}
    },
    remove: function (key) {
      try { localStorage.removeItem(this._prefix + key); } catch (e) {}
    }
  };

  // ============================================================
  // STATE
  // ============================================================
  var state = {
    favorites: Storage.get('favorites', []),
    // Each favorite: { id, english, turkish, type, examples: [{en, tr}], addedAt }
    settings: Storage.get('settings', { darkMode: false, apiKey: '', apiModel: 'grok-4-0709' }),
    wordProgress: Storage.get('wordProgress', {}),
    quizHistory: Storage.get('quizHistory', [])
  };

  function saveState() {
    Storage.set('favorites', state.favorites);
    Storage.set('settings', state.settings);
    Storage.set('wordProgress', state.wordProgress);
    Storage.set('quizHistory', state.quizHistory);
  }

  // ============================================================
  // AI PROMPT - EMBEDDED (HIDDEN FROM USER)
  // ============================================================
  var SYSTEM_PROMPT_WORDS = [
    'You are an elite-level English language professor and lexicographer with deep expertise in academic English, ',
    'collocations, phrasal verbs, and idiomatic expressions. You serve as a precise bilingual (English-Turkish) ',
    'dictionary and usage guide.\n\n',
    'CRITICAL RULES:\n',
    '1. ACCURACY IS PARAMOUNT: Every Turkish meaning must be contextually precise. Do NOT provide vague or overly ',
    'broad translations. If a word has multiple distinct meanings, provide the most common academic usage first.\n',
    '2. EXAMPLE SENTENCES: Each example must be:\n',
    '   - Written at an advanced academic/professional level (C1-C2 CEFR)\n',
    '   - Natural and authentic - the kind found in academic journals, quality newspapers, or professional discourse\n',
    '   - Demonstrate the word/phrase in a meaningful context that illuminates its usage\n',
    '   - The Turkish translation of each sentence must be equally natural and fluent\n',
    '3. For PHRASAL VERBS and MULTI-WORD EXPRESSIONS: Treat the entire phrase as a single unit. ',
    'Provide the meaning of the complete expression, not individual words.\n',
    '4. For COLLOCATIONS (e.g., "fiercely competitive", "readily available"): Explain the combined meaning ',
    'and why these words collocate together.\n',
    '5. WORD TYPE: Always identify if the entry is a verb, noun, adjective, adverb, phrasal verb, ',
    'collocation, idiom, conjunction, preposition, or transitional phrase.\n\n',
    'RESPONSE FORMAT (strict JSON):\n',
    '```json\n',
    '[\n',
    '  {\n',
    '    "english": "the word or phrase exactly as given",\n',
    '    "turkish": "precise Turkish meaning(s), separated by comma if multiple",\n',
    '    "type": "word type (verb/noun/adj/adv/phrasal verb/collocation/idiom/conjunction/preposition/transitional phrase)",\n',
    '    "examples": [\n',
    '      {"en": "Academic English example sentence using the word/phrase", "tr": "Turkce tercumesi"},\n',
    '      {"en": "Second example in different context", "tr": "Turkce tercumesi"},\n',
    '      {"en": "Third example showing nuanced usage", "tr": "Turkce tercumesi"}\n',
    '    ]\n',
    '  }\n',
    ']\n',
    '```\n\n',
    'IMPORTANT:\n',
    '- Return ONLY valid JSON array, no extra text before or after\n',
    '- Each word/phrase gets exactly 3 example sentences\n',
    '- If given multiple words/phrases, return an array with one object per word/phrase\n',
    '- Turkish characters must be correct: ç, ğ, ı, ö, ş, ü, İ\n',
    '- Never include words that are not English vocabulary items\n',
    '- If input contains Turkish meanings alongside English words, use the Turkish as helpful context ',
    'but still provide your own precise translation and examples'
  ].join('');

  var SYSTEM_PROMPT_IMAGE = [
    'You are an elite-level English language professor analyzing an image containing English vocabulary words ',
    'or phrases. Your task is to:\n\n',
    '1. EXTRACT all English words, phrases, phrasal verbs, collocations, idioms, or expressions from the image\n',
    '2. IGNORE any non-English text UNLESS it provides helpful context (e.g., Turkish translations next to English words)\n',
    '3. For each extracted English word/phrase, provide precise Turkish meanings and 3 academic-level example sentences\n\n',
    'CRITICAL RULES:\n',
    '- Focus ONLY on English vocabulary items in the image\n',
    '- If Turkish meanings are visible in the image, use them as reference but provide your own precise translation\n',
    '- Each example sentence must be C1-C2 level academic English\n',
    '- Turkish translations of sentences must be natural and fluent\n',
    '- Identify word types accurately (verb, noun, adj, phrasal verb, collocation, etc.)\n\n',
    'RESPONSE FORMAT (strict JSON):\n',
    '```json\n',
    '[\n',
    '  {\n',
    '    "english": "extracted word or phrase",\n',
    '    "turkish": "precise Turkish meaning(s)",\n',
    '    "type": "word type",\n',
    '    "examples": [\n',
    '      {"en": "Academic example sentence", "tr": "Turkce tercumesi"},\n',
    '      {"en": "Second example", "tr": "Turkce tercumesi"},\n',
    '      {"en": "Third example", "tr": "Turkce tercumesi"}\n',
    '    ]\n',
    '  }\n',
    ']\n',
    '```\n\n',
    'Return ONLY valid JSON array. No extra text.'
  ].join('');

  var SYSTEM_PROMPT_PARAGRAPH = [
    'You are an elite-level English language professor. The user will provide 1-5 English words or phrases. ',
    'Your task is to compose a SINGLE coherent, meaningful paragraph that naturally incorporates ALL of the given ',
    'words/phrases.\n\n',
    'RULES:\n',
    '1. The paragraph must be academically sophisticated (C1-C2 level)\n',
    '2. It should read naturally - not forced or contrived\n',
    '3. The topic should be intellectually engaging (science, philosophy, society, technology, etc.)\n',
    '4. Each target word/phrase must be used correctly and in proper context\n',
    '5. The paragraph should be 4-6 sentences long\n',
    '6. Provide a natural, fluent Turkish translation of the entire paragraph\n\n',
    'RESPONSE FORMAT (strict JSON):\n',
    '```json\n',
    '{\n',
    '  "paragraph_en": "The English paragraph with target words used naturally...",\n',
    '  "paragraph_tr": "Paragrafin Turkce tercumesi...",\n',
    '  "highlighted_words": ["word1", "word2"]\n',
    '}\n',
    '```\n\n',
    'Return ONLY valid JSON. No extra text.'
  ].join('');

  // ============================================================
  // API HELPER
  // ============================================================
  function callAPI(messages, callback, useVision) {
    var apiKey = state.settings.apiKey;
    if (!apiKey) {
      callback({ error: 'API anahtari ayarlanmamis. Ayarlar sayfasindan API anahtarinizi girin.' });
      return;
    }
    var model = state.settings.apiModel || 'grok-4-0709';
    // Vision requests use the same model - grok-4 supports vision natively

    var body = {
      model: model,
      messages: messages,
      temperature: 0.3,
      max_tokens: 4000
    };

    fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey
      },
      body: JSON.stringify(body)
    })
    .then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          throw new Error('API Hatasi (' + res.status + '): ' + t);
        });
      }
      return res.json();
    })
    .then(function (data) {
      var content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) {
        callback({ error: 'API bos yanit dondurdu.' });
        return;
      }
      // Parse JSON from response
      try {
        var cleaned = content.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();
        var parsed = JSON.parse(cleaned);
        callback({ data: parsed });
      } catch (e) {
        callback({ error: 'API yaniti islenemedi: ' + e.message, raw: content });
      }
    })
    .catch(function (err) {
      callback({ error: err.message || 'Baglanti hatasi' });
    });
  }

  function imageToBase64(file, callback) {
    var reader = new FileReader();
    reader.onload = function (e) {
      callback(e.target.result);
    };
    reader.readAsDataURL(file);
  }

  // ============================================================
  // FAVORITES HELPERS
  // ============================================================
  function findFavorite(english) {
    var lower = english.toLowerCase().trim();
    for (var i = 0; i < state.favorites.length; i++) {
      if (state.favorites[i].english.toLowerCase().trim() === lower) return i;
    }
    return -1;
  }

  function isFavorite(english) {
    return findFavorite(english) >= 0;
  }

  function toggleFavorite(wordObj) {
    var idx = findFavorite(wordObj.english);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
    } else {
      state.favorites.push({
        id: 'fav_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        english: wordObj.english,
        turkish: wordObj.turkish,
        type: wordObj.type || '',
        examples: wordObj.examples || [],
        addedAt: Date.now()
      });
    }
    saveState();
  }

  function getWordStatus(favId) {
    var p = state.wordProgress[favId];
    return p ? p.status : 'new';
  }

  function recordWordResult(favId, correct) {
    if (!state.wordProgress[favId]) {
      state.wordProgress[favId] = { correct: 0, wrong: 0, streak: 0, status: 'new', lastSeen: 0 };
    }
    var p = state.wordProgress[favId];
    p.lastSeen = Date.now();
    if (correct) { p.correct++; p.streak++; }
    else { p.wrong++; p.streak = 0; }
    if (p.streak >= 5) p.status = 'mastered';
    else if (p.streak >= 3) p.status = 'learned';
    else if (p.correct > 0) p.status = 'learning';
    else p.status = 'new';
    saveState();
  }

  // ============================================================
  // TOAST
  // ============================================================
  function showToast(msg, type) {
    var container = document.getElementById('toast-container');
    var toast = document.createElement('div');
    toast.className = 'toast' + (type ? ' ' + type : '');
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(function () { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 2500);
    setTimeout(function () { toast.remove(); }, 3000);
  }

  // ============================================================
  // ROUTING
  // ============================================================
  var currentPage = '';

  function navigate(hash) {
    window.location.hash = hash;
  }

  function getRoute() {
    var h = window.location.hash.replace('#', '') || 'home';
    return h.split('/');
  }

  function router() {
    var route = getRoute();
    var page = route[0];
    currentPage = page;
    var app = document.getElementById('app');

    // Apply dark mode
    if (state.settings.darkMode) document.body.classList.add('dark-mode');
    else document.body.classList.remove('dark-mode');

    var html = '';
    switch (page) {
      case 'home': html = renderHome(); break;
      case 'input': html = renderInput(); break;
      case 'upload': html = renderUpload(); break;
      case 'results': html = renderResults(); break;
      case 'favorites': html = renderFavorites(); break;
      case 'quiz': html = renderQuiz(route[1]); break;
      case 'flashcards': html = renderFlashcards(); break;
      case 'paragraph': html = renderParagraph(); break;
      case 'settings': html = renderSettings(); break;
      case 'fav-detail': html = renderFavDetail(route[1]); break;
      default: html = renderHome();
    }

    app.innerHTML = html + renderBottomNav();
    attachEvents();
  }

  window.addEventListener('hashchange', router);
  window.addEventListener('load', function () {
    setupDelegation();
    router();
  });

  // ============================================================
  // BOTTOM NAV
  // ============================================================
  function renderBottomNav() {
    var items = [
      { icon: '\uD83C\uDFE0', label: 'Ana Sayfa', hash: 'home' },
      { icon: '\uD83D\uDD0D', label: 'Kelime Gir', hash: 'input' },
      { icon: '\uD83D\uDCF7', label: 'Foto Yukle', hash: 'upload' },
      { icon: '\u2B50', label: 'Favoriler', hash: 'favorites' },
      { icon: '\u2699\uFE0F', label: 'Ayarlar', hash: 'settings' }
    ];
    var html = '<nav class="bottom-nav">';
    items.forEach(function (item) {
      var active = currentPage === item.hash ? ' active' : '';
      html += '<button class="nav-item' + active + '" data-nav="' + item.hash + '">';
      html += '<span class="nav-icon">' + item.icon + '</span>';
      html += '<span>' + item.label + '</span>';
      html += '</button>';
    });
    html += '</nav>';
    return html;
  }

  // ============================================================
  // HOME PAGE
  // ============================================================
  function renderHome() {
    var favCount = state.favorites.length;
    var learnedCount = 0;
    state.favorites.forEach(function (f) {
      var s = getWordStatus(f.id);
      if (s === 'learned' || s === 'mastered') learnedCount++;
    });

    var html = '<div class="page">';
    html += '<div class="home-hero">';
    html += '<h2>WordMaster AI</h2>';
    html += '<p>AI destekli Ingilizce kelime ogrenme</p>';
    html += '</div>';

    // Stats
    html += '<div class="stats-row">';
    html += '<div class="stat-card"><div class="stat-value">' + favCount + '</div><div class="stat-label">Kaydedilen</div></div>';
    html += '<div class="stat-card"><div class="stat-value">' + learnedCount + '</div><div class="stat-label">Ogrenilen</div></div>';
    html += '<div class="stat-card"><div class="stat-value">' + state.quizHistory.length + '</div><div class="stat-label">Quiz</div></div>';
    html += '</div>';

    // Quick Actions
    html += '<div class="home-actions">';
    html += '<div class="home-action-btn" data-action="input"><span class="home-action-icon">\u270D\uFE0F</span><span class="home-action-title">Kelime Gir</span><span class="home-action-desc">Ingilizce kelime/ifade</span></div>';
    html += '<div class="home-action-btn" data-action="upload"><span class="home-action-icon">\uD83D\uDCF7</span><span class="home-action-title">Foto Yukle</span><span class="home-action-desc">Resimden kelime tara</span></div>';
    html += '<div class="home-action-btn" data-action="favorites"><span class="home-action-icon">\u2B50</span><span class="home-action-title">Favoriler</span><span class="home-action-desc">' + favCount + ' kelime kayitli</span></div>';
    html += '<div class="home-action-btn" data-action="quiz"><span class="home-action-icon">\uD83D\uDCDD</span><span class="home-action-title">Quiz</span><span class="home-action-desc">Bilgini test et</span></div>';
    html += '<div class="home-action-btn" data-action="flashcards"><span class="home-action-icon">\uD83C\uDCCF</span><span class="home-action-title">Kartlar</span><span class="home-action-desc">Flashcard calis</span></div>';
    html += '<div class="home-action-btn" data-action="paragraph"><span class="home-action-icon">\uD83D\uDCC4</span><span class="home-action-title">Paragraf</span><span class="home-action-desc">AI ile paragraf olustur</span></div>';
    html += '</div>';

    // Online status
    var online = navigator.onLine;
    html += '<div class="card" style="margin-top:16px;text-align:center">';
    html += '<span style="font-size:20px">' + (online ? '\uD83D\uDFE2' : '\uD83D\uDD34') + '</span> ';
    html += '<span style="font-size:14px;color:var(--text-secondary)">' + (online ? 'Online - Tum ozellikler aktif' : 'Offline - Favoriler, Quiz ve Kartlar kullanilabilir') + '</span>';
    html += '</div>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // INPUT PAGE (Text Input for Words)
  // ============================================================
  var lastInputResults = [];

  function renderInput() {
    var html = '<div class="page">';
    html += '<div class="page-header"><h1>\u270D\uFE0F Kelime / Ifade Gir</h1></div>';

    html += '<div class="input-group">';
    html += '<label>Ingilizce kelime veya ifade yazin</label>';
    html += '<textarea class="text-input" id="word-input" placeholder="Ornek: insurmountable, carry out, take into account, nevertheless..."  rows="3"></textarea>';
    html += '</div>';

    html += '<button class="btn btn-primary btn-block" id="btn-analyze">\uD83D\uDD0D Analiz Et</button>';

    html += '<div id="input-results" style="margin-top:20px">';
    if (lastInputResults.length > 0) {
      html += renderWordResults(lastInputResults);
    }
    html += '</div>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // UPLOAD PAGE (Image Upload)
  // ============================================================
  var lastUploadResults = [];
  var lastUploadPreview = '';

  function renderUpload() {
    var html = '<div class="page">';
    html += '<div class="page-header"><h1>\uD83D\uDCF7 Foto Yukle</h1></div>';

    html += '<div class="upload-area" id="upload-area">';
    html += '<div class="upload-icon">\uD83D\uDDBC\uFE0F</div>';
    html += '<div class="upload-text">Dokunarak resim secin<br><small>Kelime listesi iceren bir foto yukleyin</small></div>';
    html += '<input type="file" id="file-input" accept="image/*" style="display:none">';
    if (lastUploadPreview) {
      html += '<img src="' + lastUploadPreview + '" class="upload-preview" alt="Yuklenen resim">';
    }
    html += '</div>';

    html += '<button class="btn btn-primary btn-block" id="btn-scan" style="margin-top:16px" ' + (lastUploadPreview ? '' : 'disabled') + '>\uD83D\uDD0D Kelimeleri Tara</button>';

    html += '<div id="upload-results" style="margin-top:20px">';
    if (lastUploadResults.length > 0) {
      html += renderWordResults(lastUploadResults);
    }
    html += '</div>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // RENDER WORD RESULTS (shared)
  // ============================================================
  function renderWordResults(words) {
    var html = '';
    words.forEach(function (w) {
      var fav = isFavorite(w.english);
      html += '<div class="word-result">';
      html += '<div class="word-header">';
      html += '<div><span class="word-english">' + escHtml(w.english) + '</span>';
      if (w.type) html += '<span class="word-type">(' + escHtml(w.type) + ')</span>';
      html += '</div>';
      html += '<button class="fav-btn' + (fav ? ' active' : '') + '" data-fav=\'' + escAttr(JSON.stringify(w)) + '\'>' + (fav ? '\u2605' : '\u2606') + '</button>';
      html += '</div>';
      html += '<div class="word-body">';
      html += '<div class="word-turkish">' + escHtml(w.turkish) + '</div>';
      if (w.examples && w.examples.length > 0) {
        w.examples.forEach(function (ex) {
          html += '<div class="example-item">';
          html += '<div class="example-en">' + escHtml(ex.en) + '</div>';
          html += '<div class="example-tr">' + escHtml(ex.tr) + '</div>';
          html += '</div>';
        });
      }
      html += '</div></div>';
    });
    return html;
  }

  // ============================================================
  // RESULTS PAGE (from input or upload - temporary)
  // ============================================================
  function renderResults() {
    navigate('home');
    return '<div class="page"></div>';
  }

  // ============================================================
  // FAVORITES PAGE
  // ============================================================
  var selectedFavs = [];
  var favViewMode = 'list'; // list or select

  function renderFavorites() {
    var html = '<div class="page">';
    html += '<div class="page-header"><h1>\u2B50 Favoriler</h1></div>';

    if (state.favorites.length === 0) {
      html += '<div class="empty-state">';
      html += '<div class="empty-icon">\u2B50</div>';
      html += '<div class="empty-title">Henuz favori yok</div>';
      html += '<div class="empty-desc">Kelime analiz ettikten sonra yildiz isaretine basarak favorilere ekleyin</div>';
      html += '<button class="btn btn-primary" onclick="location.hash=\'input\'">Kelime Gir</button>';
      html += '</div></div>';
      return html;
    }

    // Mode tabs
    html += '<div class="tabs">';
    html += '<button class="tab' + (favViewMode === 'list' ? ' active' : '') + '" data-favmode="list">Liste</button>';
    html += '<button class="tab' + (favViewMode === 'select' ? ' active' : '') + '" data-favmode="select">Paragraf Sec</button>';
    html += '</div>';

    if (favViewMode === 'select') {
      html += '<p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">Paragraf olusturmak icin en fazla 5 kelime secin</p>';
      if (selectedFavs.length > 0) {
        html += '<div class="selected-words-chips">';
        selectedFavs.forEach(function (eng) {
          html += '<span class="word-chip">' + escHtml(eng) + ' <button class="remove-chip" data-removechip="' + escAttr(eng) + '">\u00D7</button></span>';
        });
        html += '</div>';
        html += '<button class="btn btn-accent btn-block btn-sm" id="btn-gen-paragraph" style="margin-bottom:16px">\uD83D\uDCC4 Paragraf Olustur (' + selectedFavs.length + '/5)</button>';
      }
    }

    state.favorites.forEach(function (fav) {
      var status = getWordStatus(fav.id);
      html += '<div class="fav-list-item' + (selectedFavs.indexOf(fav.english) >= 0 ? ' selected-word' : '') + '" data-favid="' + fav.id + '" data-faveng="' + escAttr(fav.english) + '">';

      if (favViewMode === 'select') {
        var checked = selectedFavs.indexOf(fav.english) >= 0;
        html += '<div class="fav-checkbox' + (checked ? ' checked' : '') + '">' + (checked ? '\u2713' : '') + '</div>';
      } else {
        html += '<span class="fav-star">\u2605</span>';
      }

      html += '<span class="fav-word">' + escHtml(fav.english) + '</span>';
      html += '<span class="fav-meaning">' + escHtml(fav.turkish) + '</span>';

      if (favViewMode === 'list') {
        html += '<span class="badge badge-' + status + '">' + statusLabel(status) + '</span>';
      }
      html += '</div>';
    });

    // Bottom actions for list mode
    if (favViewMode === 'list') {
      html += '<div style="margin-top:20px;display:flex;gap:10px">';
      html += '<button class="btn btn-primary btn-sm" style="flex:1" onclick="location.hash=\'quiz/fav\'">Quiz</button>';
      html += '<button class="btn btn-secondary btn-sm" style="flex:1" onclick="location.hash=\'flashcards\'">Kartlar</button>';
      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  function statusLabel(s) {
    switch (s) {
      case 'mastered': return 'Uzman';
      case 'learned': return 'Ogrenildi';
      case 'learning': return 'Ogreniyor';
      default: return 'Yeni';
    }
  }

  // ============================================================
  // FAV DETAIL
  // ============================================================
  function renderFavDetail(favId) {
    var fav = null;
    for (var i = 0; i < state.favorites.length; i++) {
      if (state.favorites[i].id === favId) { fav = state.favorites[i]; break; }
    }
    if (!fav) { navigate('favorites'); return '<div class="page"></div>'; }

    var html = '<div class="page">';
    html += '<div class="page-header"><button class="back-btn" onclick="location.hash=\'favorites\'">\u2190</button><h1>' + escHtml(fav.english) + '</h1></div>';
    html += renderWordResults([fav]);

    // Remove from favorites
    html += '<button class="btn btn-danger btn-block btn-sm" id="btn-remove-fav" data-faveng="' + escAttr(fav.english) + '" style="margin-top:12px">\u2716 Favorilerden Kaldir</button>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // QUIZ
  // ============================================================
  var quizState = {
    questions: [],
    current: 0,
    score: 0,
    answers: [],
    timer: null,
    timeLeft: 15,
    finished: false
  };

  function renderQuiz(mode) {
    var html = '<div class="page">';
    html += '<div class="page-header"><button class="back-btn" onclick="location.hash=\'home\'">\u2190</button><h1>\uD83D\uDCDD Quiz</h1></div>';

    if (state.favorites.length < 4) {
      html += '<div class="empty-state">';
      html += '<div class="empty-icon">\uD83D\uDCDD</div>';
      html += '<div class="empty-title">Yeterli kelime yok</div>';
      html += '<div class="empty-desc">Quiz icin en az 4 favori kelime gerekli. Simdi ' + state.favorites.length + ' kelime var.</div>';
      html += '<button class="btn btn-primary" onclick="location.hash=\'input\'">Kelime Ekle</button>';
      html += '</div></div>';
      return html;
    }

    // If not started, show start screen
    if (quizState.questions.length === 0 || quizState.finished) {
      quizState = { questions: [], current: 0, score: 0, answers: [], timer: null, timeLeft: 15, finished: false };
      var qCount = Math.min(10, state.favorites.length);
      html += '<div class="card" style="text-align:center;padding:32px">';
      html += '<div style="font-size:48px;margin-bottom:16px">\uD83C\uDFC6</div>';
      html += '<h2 style="margin-bottom:8px">' + qCount + ' Soruluk Quiz</h2>';
      html += '<p style="color:var(--text-secondary);margin-bottom:24px">' + state.favorites.length + ' favori kelimeden</p>';
      html += '<button class="btn btn-primary btn-block" id="btn-start-quiz">Basla</button>';
      html += '</div>';
      html += '</div>';
      return html;
    }

    // Show current question
    if (quizState.current < quizState.questions.length) {
      var q = quizState.questions[quizState.current];
      html += '<div class="quiz-container">';

      // Progress dots
      html += '<div class="quiz-progress">';
      for (var i = 0; i < quizState.questions.length; i++) {
        var dotClass = 'quiz-dot';
        if (i < quizState.current) dotClass += quizState.answers[i] ? ' correct' : ' wrong';
        else if (i === quizState.current) dotClass += ' current';
        html += '<div class="' + dotClass + '"></div>';
      }
      html += '</div>';

      // Timer
      html += '<div class="quiz-timer"><div class="quiz-timer-bar" id="quiz-timer-bar" style="width:' + (quizState.timeLeft / 15 * 100) + '%"></div></div>';

      // Question
      html += '<div class="quiz-question">';
      html += '<div class="quiz-word">' + escHtml(q.word.english) + '</div>';
      if (q.word.type) html += '<div class="quiz-hint">(' + escHtml(q.word.type) + ')</div>';
      html += '</div>';

      // Options
      html += '<div class="quiz-options">';
      q.options.forEach(function (opt, idx) {
        html += '<button class="quiz-option" data-qopt="' + idx + '">' + escHtml(opt) + '</button>';
      });
      html += '</div>';

      html += '</div>';
    } else {
      // Show results
      html += renderQuizResults();
    }

    html += '</div>';
    return html;
  }

  function generateQuiz() {
    var favs = state.favorites.slice();
    shuffle(favs);
    var qCount = Math.min(10, favs.length);
    var questions = [];

    for (var i = 0; i < qCount; i++) {
      var word = favs[i];
      var options = [word.turkish];
      var pool = state.favorites.filter(function (f) { return f.id !== word.id; });
      shuffle(pool);
      for (var j = 0; j < Math.min(3, pool.length); j++) {
        options.push(pool[j].turkish);
      }
      shuffle(options);
      questions.push({
        word: word,
        options: options,
        correctIdx: options.indexOf(word.turkish)
      });
    }

    quizState.questions = questions;
    quizState.current = 0;
    quizState.score = 0;
    quizState.answers = [];
    quizState.finished = false;
    quizState.timeLeft = 15;
  }

  function startQuizTimer() {
    clearInterval(quizState.timer);
    quizState.timeLeft = 15;
    quizState.timer = setInterval(function () {
      quizState.timeLeft--;
      var bar = document.getElementById('quiz-timer-bar');
      if (bar) bar.style.width = (quizState.timeLeft / 15 * 100) + '%';
      if (quizState.timeLeft <= 0) {
        clearInterval(quizState.timer);
        answerQuiz(-1); // timeout
      }
    }, 1000);
  }

  function answerQuiz(optIdx) {
    clearInterval(quizState.timer);
    var q = quizState.questions[quizState.current];
    var correct = optIdx === q.correctIdx;
    quizState.answers.push(correct);
    if (correct) quizState.score++;
    recordWordResult(q.word.id, correct);

    // Highlight answers
    var options = document.querySelectorAll('.quiz-option');
    options.forEach(function (opt, idx) {
      opt.classList.add('disabled');
      if (idx === q.correctIdx) opt.classList.add('correct');
      if (idx === optIdx && !correct) opt.classList.add('wrong');
    });

    setTimeout(function () {
      quizState.current++;
      if (quizState.current >= quizState.questions.length) {
        quizState.finished = true;
        state.quizHistory.push({
          date: Date.now(),
          score: quizState.score,
          total: quizState.questions.length
        });
        saveState();
      }
      router();
      if (!quizState.finished) startQuizTimer();
    }, 1200);
  }

  function renderQuizResults() {
    var pct = Math.round(quizState.score / quizState.questions.length * 100);
    var emoji = pct >= 80 ? '\uD83C\uDF89' : pct >= 50 ? '\uD83D\uDCAA' : '\uD83D\uDCDA';
    var html = '<div class="quiz-result">';
    html += '<div style="font-size:56px;margin-bottom:16px">' + emoji + '</div>';
    html += '<div class="quiz-score">' + quizState.score + '/' + quizState.questions.length + '</div>';
    html += '<div class="quiz-score-label">%' + pct + ' basari</div>';

    // Show each question result
    quizState.questions.forEach(function (q, i) {
      var c = quizState.answers[i];
      html += '<div class="card" style="text-align:left;padding:10px 14px;margin-bottom:6px">';
      html += '<span style="color:' + (c ? 'var(--success)' : 'var(--error)') + ';font-weight:700">' + (c ? '\u2713' : '\u2717') + '</span> ';
      html += '<strong>' + escHtml(q.word.english) + '</strong> - ' + escHtml(q.word.turkish);
      html += '</div>';
    });

    html += '<div style="display:flex;gap:10px;margin-top:20px">';
    html += '<button class="btn btn-primary" style="flex:1" id="btn-retry-quiz">Tekrar Dene</button>';
    html += '<button class="btn btn-secondary" style="flex:1" onclick="location.hash=\'home\'">Ana Sayfa</button>';
    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // FLASHCARDS
  // ============================================================
  var flashState = { cards: [], current: 0, flipped: false };

  function renderFlashcards() {
    var html = '<div class="page">';
    html += '<div class="page-header"><button class="back-btn" onclick="location.hash=\'home\'">\u2190</button><h1>\uD83C\uDCCF Flashcards</h1></div>';

    if (state.favorites.length === 0) {
      html += '<div class="empty-state">';
      html += '<div class="empty-icon">\uD83C\uDCCF</div>';
      html += '<div class="empty-title">Kart yok</div>';
      html += '<div class="empty-desc">Favorilere kelime ekleyerek flashcard olusturun</div>';
      html += '</div></div>';
      return html;
    }

    // Init cards if needed
    if (flashState.cards.length === 0 || flashState.cards.length !== state.favorites.length) {
      flashState.cards = state.favorites.slice();
      shuffle(flashState.cards);
      flashState.current = 0;
      flashState.flipped = false;
    }

    var card = flashState.cards[flashState.current];
    html += '<div class="flashcard-counter">' + (flashState.current + 1) + ' / ' + flashState.cards.length + '</div>';

    html += '<div class="flashcard-wrapper">';
    html += '<div class="flashcard' + (flashState.flipped ? ' flipped' : '') + '" id="flashcard">';

    // Front
    html += '<div class="flashcard-face flashcard-front">';
    html += '<div class="flashcard-word">' + escHtml(card.english) + '</div>';
    if (card.type) html += '<div style="font-size:14px;opacity:0.8;margin-top:8px">(' + escHtml(card.type) + ')</div>';
    html += '<div style="font-size:13px;opacity:0.7;margin-top:16px">Cevirmek icin dokun</div>';
    html += '</div>';

    // Back
    html += '<div class="flashcard-face flashcard-back">';
    html += '<div class="flashcard-meaning">' + escHtml(card.turkish) + '</div>';
    if (card.examples && card.examples.length > 0) {
      html += '<div class="flashcard-examples">';
      card.examples.forEach(function (ex) {
        html += '<div class="example-item">';
        html += '<div class="example-en" style="font-size:12px">' + escHtml(ex.en) + '</div>';
        html += '<div class="example-tr" style="font-size:11px">' + escHtml(ex.tr) + '</div>';
        html += '</div>';
      });
      html += '</div>';
    }
    html += '</div>';

    html += '</div></div>';

    // Actions
    html += '<div class="flashcard-actions">';
    html += '<button class="btn btn-danger btn-sm" id="flash-wrong">\u2717 Bilmedim</button>';
    html += '<button class="btn btn-secondary btn-sm" id="flash-skip">\u2192 Atla</button>';
    html += '<button class="btn btn-accent btn-sm" id="flash-correct">\u2713 Bildim</button>';
    html += '</div>';

    // Shuffle button
    html += '<button class="btn btn-secondary btn-block btn-sm" id="flash-shuffle" style="margin-top:16px">\uD83D\uDD00 Karistir</button>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // PARAGRAPH GENERATION
  // ============================================================
  var lastParagraphResult = null;

  function renderParagraph() {
    var html = '<div class="page">';
    html += '<div class="page-header"><button class="back-btn" onclick="location.hash=\'favorites\'">\u2190</button><h1>\uD83D\uDCC4 Paragraf Olustur</h1></div>';

    if (selectedFavs.length === 0) {
      html += '<div class="empty-state">';
      html += '<div class="empty-icon">\uD83D\uDCC4</div>';
      html += '<div class="empty-title">Kelime secilmedi</div>';
      html += '<div class="empty-desc">Favoriler sayfasindan "Paragraf Sec" moduna gecip kelime secin (max 5)</div>';
      html += '<button class="btn btn-primary" onclick="location.hash=\'favorites\'">Favorilere Git</button>';
      html += '</div></div>';
      return html;
    }

    // Selected words
    html += '<div class="selected-words-chips" style="margin-bottom:16px">';
    selectedFavs.forEach(function (eng) {
      html += '<span class="word-chip">' + escHtml(eng) + '</span>';
    });
    html += '</div>';

    html += '<button class="btn btn-primary btn-block" id="btn-gen-paragraph2">\uD83D\uDCC4 Paragraf Olustur</button>';

    html += '<div id="paragraph-result" style="margin-top:20px">';
    if (lastParagraphResult) {
      html += renderParagraphResult(lastParagraphResult);
    }
    html += '</div>';

    html += '</div>';
    return html;
  }

  function renderParagraphResult(data) {
    var html = '<div class="paragraph-result">';
    html += '<h3>English Paragraph</h3>';
    var enText = data.paragraph_en || '';
    // Highlight target words
    if (data.highlighted_words) {
      data.highlighted_words.forEach(function (w) {
        var re = new RegExp('\\b(' + escRegex(w) + ')\\b', 'gi');
        enText = enText.replace(re, '<mark>$1</mark>');
      });
    }
    html += '<div class="paragraph-en">' + enText + '</div>';
    html += '<h3>Turkce Tercume</h3>';
    html += '<div class="paragraph-tr">' + escHtml(data.paragraph_tr || '') + '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // SETTINGS
  // ============================================================
  function renderSettings() {
    var html = '<div class="page">';
    html += '<div class="page-header"><h1>\u2699\uFE0F Ayarlar</h1></div>';

    // API Key
    html += '<div class="card">';
    html += '<div class="input-group" style="margin-bottom:0">';
    html += '<label>xAI API Anahtari</label>';
    html += '<div class="api-input-wrapper">';
    html += '<input type="password" class="text-input" id="api-key-input" placeholder="xai-..." value="' + escAttr(state.settings.apiKey || '') + '">';
    html += '<button class="api-toggle-vis" id="toggle-api-vis">\uD83D\uDC41</button>';
    html += '</div>';
    html += '<small style="color:var(--text-muted);font-size:11px;margin-top:4px;display:block">Online ozellikler icin gerekli (kelime analizi, foto tarama, paragraf olusturma)</small>';
    html += '</div>';
    html += '</div>';

    // API Model
    html += '<div class="card">';
    html += '<div class="input-group" style="margin-bottom:0">';
    html += '<label>API Modeli</label>';
    html += '<select class="text-input" id="api-model-select">';
    var models = ['grok-4-0709', 'grok-4-fast-non-reasoning', 'grok-3', 'grok-3-mini'];
    models.forEach(function (m) {
      html += '<option value="' + m + '"' + (state.settings.apiModel === m ? ' selected' : '') + '>' + m + '</option>';
    });
    html += '</select>';
    html += '</div>';
    html += '</div>';

    // Dark Mode
    html += '<div class="settings-item">';
    html += '<div><div class="settings-label">Karanlik Mod</div></div>';
    html += '<button class="toggle' + (state.settings.darkMode ? ' active' : '') + '" id="toggle-dark"></button>';
    html += '</div>';

    // Clear Favorites
    html += '<div class="card" style="margin-top:16px">';
    html += '<button class="btn btn-danger btn-block btn-sm" id="btn-clear-favs">\u26A0 Tum Favorileri Sil</button>';
    html += '</div>';

    // Clear Progress
    html += '<div class="card">';
    html += '<button class="btn btn-secondary btn-block btn-sm" id="btn-clear-progress">Ilerlemeyi Sifirla</button>';
    html += '</div>';

    // App info
    html += '<div style="text-align:center;margin-top:24px;color:var(--text-muted);font-size:12px">';
    html += '<p>WordMaster AI v1.0</p>';
    html += '<p>' + state.favorites.length + ' favori kelime kayitli</p>';
    html += '</div>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // EVENT HANDLERS (Delegated - single listener on app container)
  // ============================================================
  var uploadedImageData = null; // base64
  var _delegated = false;

  function attachEvents() {
    // Only attach file input change listener (can't delegate)
    var fileInput = document.getElementById('file-input');
    if (fileInput && !fileInput._bound) {
      fileInput._bound = true;
      fileInput.addEventListener('change', function () {
        if (fileInput.files && fileInput.files[0]) {
          imageToBase64(fileInput.files[0], function (b64) {
            uploadedImageData = b64;
            lastUploadPreview = b64;
            router();
          });
        }
      });
    }
    // Settings change listeners
    var apiKeyInput = document.getElementById('api-key-input');
    if (apiKeyInput && !apiKeyInput._bound) {
      apiKeyInput._bound = true;
      apiKeyInput.addEventListener('change', function () {
        state.settings.apiKey = apiKeyInput.value.trim();
        saveState();
        showToast('API anahtari kaydedildi', 'success');
      });
    }
    var apiModelSelect = document.getElementById('api-model-select');
    if (apiModelSelect && !apiModelSelect._bound) {
      apiModelSelect._bound = true;
      apiModelSelect.addEventListener('change', function () {
        state.settings.apiModel = apiModelSelect.value;
        saveState();
        showToast('Model guncellendi', 'success');
      });
    }
  }

  function setupDelegation() {
    if (_delegated) return;
    _delegated = true;
    document.getElementById('app').addEventListener('click', function (e) {
      var target = e.target;

      // Helper: find closest element with attribute
      function closest(el, attr) {
        while (el && el !== document.body) {
          if (el.getAttribute && el.getAttribute(attr) !== null) return el;
          el = el.parentElement;
        }
        return null;
      }

      // Nav buttons
      var navEl = closest(target, 'data-nav');
      if (navEl) { navigate(navEl.getAttribute('data-nav')); return; }

      // Home action buttons
      var actionEl = closest(target, 'data-action');
      if (actionEl) { navigate(actionEl.getAttribute('data-action')); return; }

      // Fav star buttons
      var favBtn = closest(target, 'data-fav');
      if (favBtn && favBtn.classList.contains('fav-btn')) {
        e.stopPropagation();
        try {
          var wordObj = JSON.parse(favBtn.getAttribute('data-fav'));
          toggleFavorite(wordObj);
          var isFav = isFavorite(wordObj.english);
          favBtn.classList.toggle('active', isFav);
          favBtn.textContent = isFav ? '\u2605' : '\u2606';
          showToast(isFav ? 'Favorilere eklendi!' : 'Favorilerden cikarildi', 'success');
        } catch (err) {}
        return;
      }

      // Fav mode tabs
      var favMode = closest(target, 'data-favmode');
      if (favMode) {
        favViewMode = favMode.getAttribute('data-favmode');
        if (favViewMode === 'list') selectedFavs = [];
        router();
        return;
      }

      // Remove chip
      var chipBtn = closest(target, 'data-removechip');
      if (chipBtn) {
        e.stopPropagation();
        var eng = chipBtn.getAttribute('data-removechip');
        var idx = selectedFavs.indexOf(eng);
        if (idx >= 0) selectedFavs.splice(idx, 1);
        router();
        return;
      }

      // Quiz option
      var qopt = closest(target, 'data-qopt');
      if (qopt && !qopt.classList.contains('disabled')) {
        answerQuiz(parseInt(qopt.getAttribute('data-qopt')));
        return;
      }

      // Fav list item click
      var favItem = closest(target, 'data-favid');
      if (favItem && favItem.classList.contains('fav-list-item')) {
        var favId = favItem.getAttribute('data-favid');
        var favEng = favItem.getAttribute('data-faveng');
        if (favViewMode === 'select') {
          var sidx = selectedFavs.indexOf(favEng);
          if (sidx >= 0) {
            selectedFavs.splice(sidx, 1);
          } else if (selectedFavs.length < 5) {
            selectedFavs.push(favEng);
          } else {
            showToast('En fazla 5 kelime secebilirsiniz', 'error');
            return;
          }
          router();
        } else {
          navigate('fav-detail/' + favId);
        }
        return;
      }

      // ID-based buttons
      var id = target.id || (target.parentElement && target.parentElement.id) || '';
      // Also check if the clicked element is inside a button with an id
      var btnEl = target.closest ? target.closest('button[id]') : null;
      if (btnEl) id = btnEl.id;

      switch (id) {
        case 'btn-analyze':
          handleAnalyze();
          break;
        case 'upload-area':
          var fi = document.getElementById('file-input');
          if (fi) fi.click();
          break;
        case 'btn-scan':
          handleScan();
          break;
        case 'btn-start-quiz':
          generateQuiz();
          router();
          startQuizTimer();
          break;
        case 'btn-retry-quiz':
          quizState = { questions: [], current: 0, score: 0, answers: [], timer: null, timeLeft: 15, finished: false };
          generateQuiz();
          router();
          startQuizTimer();
          break;
        case 'btn-gen-paragraph':
          navigate('paragraph');
          break;
        case 'btn-gen-paragraph2':
          handleParagraph();
          break;
        case 'btn-remove-fav':
          var reng = target.getAttribute('data-faveng') || (btnEl && btnEl.getAttribute('data-faveng'));
          if (reng) {
            var ridx = findFavorite(reng);
            if (ridx >= 0) {
              state.favorites.splice(ridx, 1);
              saveState();
              showToast('Favorilerden kaldirildi', 'success');
              navigate('favorites');
            }
          }
          break;
        case 'flashcard':
          flashState.flipped = !flashState.flipped;
          var fc = document.getElementById('flashcard');
          if (fc) fc.classList.toggle('flipped');
          break;
        case 'flash-correct':
          if (flashState.cards[flashState.current]) {
            recordWordResult(flashState.cards[flashState.current].id, true);
            nextFlashcard();
          }
          break;
        case 'flash-wrong':
          if (flashState.cards[flashState.current]) {
            recordWordResult(flashState.cards[flashState.current].id, false);
            nextFlashcard();
          }
          break;
        case 'flash-skip':
          nextFlashcard();
          break;
        case 'flash-shuffle':
          shuffle(flashState.cards);
          flashState.current = 0;
          flashState.flipped = false;
          router();
          showToast('Kartlar karistirildi!', 'success');
          break;
        case 'toggle-api-vis':
          var apiInp = document.getElementById('api-key-input');
          if (apiInp) apiInp.type = apiInp.type === 'password' ? 'text' : 'password';
          break;
        case 'toggle-dark':
          state.settings.darkMode = !state.settings.darkMode;
          saveState();
          router();
          break;
        case 'btn-clear-favs':
          if (confirm('Tum favoriler silinecek. Emin misiniz?')) {
            state.favorites = [];
            saveState();
            showToast('Tum favoriler silindi', 'success');
            router();
          }
          break;
        case 'btn-clear-progress':
          if (confirm('Ilerleme sifirlanacak. Emin misiniz?')) {
            state.wordProgress = {};
            state.quizHistory = [];
            saveState();
            showToast('Ilerleme sifirlandi', 'success');
            router();
          }
          break;
      }

      // Handle click on upload area (might click child elements)
      if (!id && closest(target, 'id') && closest(target, 'id').id === 'upload-area') {
        var fi2 = document.getElementById('file-input');
        if (fi2) fi2.click();
      }

      // Handle flashcard click (might click child elements)
      var fcEl = target.closest ? target.closest('#flashcard') : null;
      if (fcEl && id !== 'flashcard') {
        flashState.flipped = !flashState.flipped;
        fcEl.classList.toggle('flipped');
      }
    });
  }

  // Extracted handler functions
  function handleAnalyze() {
    var input = document.getElementById('word-input');
    var text = input ? input.value.trim() : '';
    if (!text) { showToast('Lutfen kelime veya ifade girin', 'error'); return; }

    var resultsDiv = document.getElementById('input-results');
    var btn = document.getElementById('btn-analyze');
    resultsDiv.innerHTML = '<div class="loading-container"><div class="spinner"></div><div class="loading-text">AI analiz ediyor...</div></div>';
    if (btn) btn.disabled = true;

    var messages = [
      { role: 'system', content: SYSTEM_PROMPT_WORDS },
      { role: 'user', content: 'Analyze the following English words/phrases and provide Turkish meanings with academic example sentences:\n\n' + text }
    ];

    callAPI(messages, function (result) {
      if (btn) btn.disabled = false;
      if (result.error) {
        resultsDiv.innerHTML = '<div class="card" style="color:var(--error)">' + escHtml(result.error) + '</div>';
        return;
      }
      var words = Array.isArray(result.data) ? result.data : [result.data];
      lastInputResults = words;
      resultsDiv.innerHTML = renderWordResults(words);
    });
  }

  function handleScan() {
    if (!uploadedImageData) { showToast('Lutfen once bir resim yukleyin', 'error'); return; }

    var resultsDiv = document.getElementById('upload-results');
    var btn = document.getElementById('btn-scan');
    resultsDiv.innerHTML = '<div class="loading-container"><div class="spinner"></div><div class="loading-text">AI resmi tarayor...</div></div>';
    if (btn) btn.disabled = true;

    var b64Data = uploadedImageData;
    var mediaType = 'image/jpeg';
    if (b64Data.indexOf('data:') === 0) {
      var parts = b64Data.split(',');
      mediaType = parts[0].split(':')[1].split(';')[0];
      b64Data = parts[1];
    }

    var messages = [
      { role: 'system', content: SYSTEM_PROMPT_IMAGE },
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: 'data:' + mediaType + ';base64,' + b64Data } },
          { type: 'text', text: 'Extract all English words and phrases from this image. Provide Turkish meanings and 3 academic example sentences for each.' }
        ]
      }
    ];

    callAPI(messages, function (result) {
      if (btn) btn.disabled = false;
      if (result.error) {
        resultsDiv.innerHTML = '<div class="card" style="color:var(--error)">' + escHtml(result.error) + '</div>';
        return;
      }
      var words = Array.isArray(result.data) ? result.data : [result.data];
      lastUploadResults = words;
      resultsDiv.innerHTML = renderWordResults(words);
    }, true);
  }

  function handleParagraph() {
    var resultsDiv = document.getElementById('paragraph-result');
    var btn = document.getElementById('btn-gen-paragraph2');
    resultsDiv.innerHTML = '<div class="loading-container"><div class="spinner"></div><div class="loading-text">AI paragraf olusturuyor...</div></div>';
    if (btn) btn.disabled = true;

    var messages = [
      { role: 'system', content: SYSTEM_PROMPT_PARAGRAPH },
      { role: 'user', content: 'Create a coherent academic paragraph using these English words/phrases:\n\n' + selectedFavs.join(', ') }
    ];

    callAPI(messages, function (result) {
      if (btn) btn.disabled = false;
      if (result.error) {
        resultsDiv.innerHTML = '<div class="card" style="color:var(--error)">' + escHtml(result.error) + '</div>';
        return;
      }
      lastParagraphResult = result.data;
      resultsDiv.innerHTML = renderParagraphResult(result.data);
    });
  }

  function nextFlashcard() {
    flashState.current++;
    if (flashState.current >= flashState.cards.length) {
      flashState.current = 0;
      showToast('Tum kartlar tamamlandi! Bastan basliyor...', 'success');
    }
    flashState.flipped = false;
    router();
  }

  // ============================================================
  // UTILITIES
  // ============================================================
  function escHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function escAttr(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

})();
