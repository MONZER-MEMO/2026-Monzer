/* صفحة الرسايل — الزائر */
(() => {
  const intro = document.getElementById('screen-intro');
  const openBox = document.getElementById('open-box');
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
  const audio = new Audio('/music/track.mp3');
  audio.preload = 'metadata';
  audio.volume = 0.6;

  const START_AT = 20;
  let musicReady = false;
  let musicFailed = false;
  let started = false;
  let pendingStart = false;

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
    intro.classList.toggle('is-active', which === 'intro');
    write.classList.toggle('is-active', which === 'write');
    done.classList.toggle('is-active', which === 'done');
    window.scrollTo(0, 0);
  }

  // فتح الصندوق: نفس اللمسة بتشغّل الموسيقى من 0:20 وبتفتح الغطا
  openBox.addEventListener('click', () => {
    if (openBox.dataset.busy === '1') return;
    openBox.dataset.busy = '1';
    startAudio();
    intro.classList.add('is-opening');
    const finish = () => {
      intro.classList.remove('is-opening');
      openBox.dataset.busy = '';
      show('write');
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
    else setTimeout(finish, 900);
  });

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
  function setPlaying(v) {
    musicBtn.setAttribute('aria-pressed', v ? 'true' : 'false');
    musicBtn.setAttribute('aria-label', v ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى');
  }

  // أي مشكلة في الملف: الزرار بيختفي في هدوء، والصفحة بتكمل عادي
  function hideMusic() {
    musicFailed = true;
    musicReady = false;
    setPlaying(false);
    musicBtn.hidden = true;
  }

  function playAudio() {
    try {
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
    } catch {
      hideMusic();
    }
  }

  function startAudio() {
    if (musicFailed) return;
    try {
      if (audio.readyState >= 1) {
        if (!started || audio.ended) audio.currentTime = START_AT;
        started = true;
      } else {
        pendingStart = true;
      }
      playAudio();
    } catch {
      hideMusic();
    }
  }

  audio.addEventListener('loadedmetadata', () => {
    if (musicFailed) return;
    musicReady = true;
    musicBtn.hidden = false;
    if (pendingStart) {
      pendingStart = false;
      try {
        audio.currentTime = START_AT;
        started = true;
      } catch {}
    }
  });
  audio.addEventListener('error', hideMusic);
  audio.addEventListener('play', () => setPlaying(true));
  audio.addEventListener('playing', () => setPlaying(true));
  audio.addEventListener('pause', () => setPlaying(false));
  audio.addEventListener('ended', () => setPlaying(false));

  musicBtn.addEventListener('click', () => {
    if (musicFailed || !musicReady) return;
    try {
      if (audio.paused) {
        if (audio.ended) audio.currentTime = START_AT;
        playAudio();
      } else {
        audio.pause();
      }
    } catch {
      hideMusic();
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
  show('intro');
})();
