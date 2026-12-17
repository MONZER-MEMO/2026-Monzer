/* صفحة الرسايل — الزائر */
(() => {
  const write = document.getElementById('screen-write');
  const done = document.getElementById('screen-done');
  const form = document.getElementById('note-form');
  const text = document.getElementById('note-text');
  const nameInput = document.getElementById('note-name');
  const counter = document.getElementById('counter');
  const alertBox = document.getElementById('alert');
  const sendBtn = document.getElementById('send');
  const trap = document.getElementById('trap');
  const topicBtns = [...document.querySelectorAll('.topic')];
  const customWrap = document.getElementById('custom-wrap');
  const customInput = document.getElementById('topic-custom');

  const musicBtn = document.getElementById('music');
  const musicLabel = document.getElementById('music-label');
  const musicNote = document.getElementById('music-note');
  const audio = new Audio('/music/track.mp3');
  audio.loop = true;
  audio.volume = 0.35;
  audio.preload = 'metadata';

  let musicReady = false;
  let sending = false;
  let storageReady = true;
  let topic = 'other';

  function setTopic(key) {
    topic = topicBtns.some((b) => b.dataset.topic === key) ? key : '';
    topicBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.topic === topic)));
    const isOther = topic === 'other';
    customWrap.hidden = !isOther;
    if (!isOther) customInput.value = '';
    customWrap.dataset.on = isOther ? '1' : '0';
  }

  topicBtns.forEach((b) => b.addEventListener('click', () => setTopic(b.dataset.topic)));

  function show(which) {
    write.classList.toggle('is-active', which === 'write');
    done.classList.toggle('is-active', which === 'done');
    window.scrollTo(0, 0);
  }

  function updateMeta() {
    const len = text.value.trim().length;
    counter.textContent = `${text.value.length} / 1200`;
    sendBtn.disabled = sending || len < 5 || !storageReady;
  }

  function setAlert(msg) {
    alertBox.textContent = msg || '';
    alertBox.classList.toggle('is-on', Boolean(msg));
  }

  text.addEventListener('input', updateMeta);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const body = {
      topic: topic || 'other',
      topic_custom: topic === 'other' ? customInput.value.trim() : '',
      text: text.value.trim(),
      name: nameInput.value.trim(),
      trap: trap.value,
    };
    if (body.text.length < 5) {
      setAlert('اكتب كلمتين على الأقل.');
      text.focus();
      return;
    }

    sending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = 'بيتبعت…';
    setAlert('');

    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error === 'too_many'
            ? 'استنى شوية قبل ما تبعت تاني.'
            : data.error === 'storage_unavailable' || data.error === 'storage_unconfigured'
              ? 'الاستقبال مقفول مؤقتًا — مش هينفع تبعت دلوقتي.'
              : 'الإرسال ماحصلش.'
        );
      }
      show('done');
    } catch (err) {
      setAlert(`${err.message || 'الإرسال ماحصلش.'} الكلام اللي كتبته لسه هنا — جرّب تاني.`);
    } finally {
      sending = false;
      sendBtn.textContent = 'ابعتها';
      updateMeta();
    }
  });

  document.getElementById('again').addEventListener('click', () => {
    form.reset();
    setTopic('');
    updateMeta();
    setAlert('');
    show('write');
    text.focus();
  });

  // ---------- الموسيقى ----------
  audio.addEventListener('loadedmetadata', () => {
    musicReady = true;
    musicBtn.setAttribute('aria-pressed', 'false');
    musicLabel.textContent = 'موسيقى';
  });
  audio.addEventListener('error', () => { musicReady = false; });

  musicBtn.addEventListener('click', async () => {
    if (!musicReady) {
      musicNote.classList.add('is-on');
      return;
    }
    if (audio.paused) {
      try {
        await audio.play();
        musicBtn.setAttribute('aria-pressed', 'true');
        musicLabel.textContent = 'اقفل الموسيقى';
        musicNote.classList.remove('is-on');
      } catch {
        musicNote.textContent = 'المتصفح رفض يشغّل الصوت. دوس تاني.';
        musicNote.classList.add('is-on');
      }
    } else {
      audio.pause();
      musicBtn.setAttribute('aria-pressed', 'false');
      musicLabel.textContent = 'موسيقى';
    }
  });

  // ---------- عدّاد الفتح ----------
  const cd = {
    d: document.getElementById('d'),
    h: document.getElementById('h'),
    m: document.getElementById('m'),
    s: document.getElementById('s'),
  };
  const countEl = document.getElementById('count');
  const vaultTop = document.querySelector('.vault-top');

  function paintCountdown(ms) {
    if (ms <= 0) {
      countEl.hidden = true;
      if (vaultTop) vaultTop.textContent = 'الصندوق اتفتح';
      return false;
    }
    cd.d.textContent = Math.floor(ms / 86400000);
    cd.h.textContent = Math.floor((ms % 86400000) / 3600000);
    cd.m.textContent = Math.floor((ms % 3600000) / 60000);
    cd.s.textContent = Math.floor((ms % 60000) / 1000);
    return true;
  }

  (async () => {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ready === false) {
        storageReady = false;
        updateMeta();
        setAlert('الاستقبال مقفول مؤقتًا، مش هينفع تبعت رسالة دلوقتي.');
      }
      const openAt = new Date(data.open_at).getTime();
      if (!paintCountdown(openAt - Date.now())) return;
      const t = setInterval(() => {
        if (!paintCountdown(openAt - Date.now())) clearInterval(t);
      }, 1000);
    } catch {
      /* العدّاد يفضل شرطات لو السيرفر مش متاح */
    }
  })();

  setTopic('');
  updateMeta();
})();
