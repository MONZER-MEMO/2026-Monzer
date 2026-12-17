/* صندوق المالك */
(() => {
  const lockScreen = document.getElementById('screen-lock');
  const notesScreen = document.getElementById('screen-notes');
  const loginSlot = document.getElementById('login-slot');

  let loginForm = null;
  let pass = null;
  let loginBtn = null;
  let alertBox = null;
  const lockTitle = document.getElementById('lock-title');
  const lockSub = document.getElementById('lock-sub');
  const countEl = document.getElementById('count');
  const notesEl = document.getElementById('notes');
  const countLabel = document.getElementById('count-label');
  const openedAt = document.getElementById('opened-at');

  const TOPICS = {
    moment: 'موقف عشناه مع بعض',
    prayer: 'دعوة من قلبك',
    know: 'إزاي عرفتني',
    encourage: 'كلمة تشجيع',
    confession: 'اعتراف',
    other: 'حاجة تانية',
  };
  const topicLabel = (n) =>
    n.topic === 'other' || !n.topic ? n.topic_custom || 'حاجة تانية' : TOPICS[n.topic] || 'حاجة تانية';

  const dayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
  });
  const dt = (iso) => {
    const d = new Date(iso);
    return `${dayFmt.format(d)}، ${timeFmt.format(d)}`;
  };
  const dateOnly = (iso) => dayFmt.format(new Date(iso));

  const lockNote = document.getElementById('lock-note');

  let openAt = null;
  let timer = null;

  function setAlert(msg) {
    if (!alertBox) return;
    alertBox.textContent = msg || '';
    alertBox.classList.toggle('is-on', Boolean(msg));
  }

  // خانة الباسورد مش موجودة في الصفحة قبل الفتح أصلًا
  function mountLogin() {
    if (loginForm) return;
    // الفورم بيتبني هنا وقت الفتح بس — مفيش أي خانة باسورد في الصفحة قبله
    loginForm = document.createElement('form');
    loginForm.className = 'letter';
    loginForm.id = 'login-form';
    loginForm.innerHTML =
      '<label class="fld" for="pass"><span>الباسورد</span>' +
      '<input type="password" id="pass" name="pass" autocomplete="current-password" required></label>' +
      '<p class="alert" id="alert" role="alert"></p>' +
      '<button class="btn" id="login-btn" type="submit">افتح الصندوق</button>';
    loginSlot.append(loginForm);
    pass = document.getElementById('pass');
    loginBtn = document.getElementById('login-btn');
    alertBox = document.getElementById('alert');
    loginForm.addEventListener('submit', onSubmit);
  }

  function unlockedUi() {
    countEl.hidden = true;
    lockTitle.textContent = 'الصندوق فتح';
    lockSub.textContent = 'اكتب الباسورد وافتح الرسايل.';
    lockNote.hidden = true;
    mountLogin();
    if (timer) clearInterval(timer);
  }

  function tick() {
    if (!openAt) return;
    const ms = new Date(openAt).getTime() - Date.now();
    if (ms <= 0) {
      unlockedUi();
      return;
    }
    document.getElementById('d').textContent = Math.floor(ms / 86400000);
    document.getElementById('h').textContent = Math.floor((ms % 86400000) / 3600000);
    document.getElementById('m').textContent = Math.floor((ms % 3600000) / 60000);
    document.getElementById('s').textContent = Math.floor((ms % 60000) / 1000);
  }

  async function loadStatus() {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      const data = await res.json();
      openAt = data.open_at;
      lockSub.textContent = `بيتفتح أول السنة: ${dateOnly(openAt)}، الساعة 12 بالليل بتوقيت القاهرة.`;
      if (data.open) {
        unlockedUi();
      } else {
        tick();
        timer = setInterval(tick, 1000);
      }
    } catch {
      lockSub.textContent = 'مش قادر أوصل للسيرفر دلوقتي.';
    }
  }

  async function showNotes() {
    const res = await fetch('/api/owner/notes', { cache: 'no-store' });
    if (res.status === 423) {
      setAlert('الباسورد صح، بس الصندوق لسه مقفول. الفتح بيتم من السيرفر في الميعاد.');
      return false;
    }
    if (res.status === 401) {
      setAlert('الجلسة انتهت. اكتب الباسورد تاني.');
      return false;
    }
    if (res.status === 503) {
      const err = await res.json().catch(() => ({}));
      setAlert(
        err.error === 'storage_unconfigured'
          ? 'التخزين مش متوصل على السيرفر، فالرسايل مش هتظهر لحد ما يتظبط.'
          : 'صفحة المالك محتاجة باسورد يتظبط على السيرفر الأول.'
      );
      return false;
    }
    if (!res.ok) {
      setAlert('حصلت مشكلة في تحميل الرسايل.');
      return false;
    }
    const data = await res.json();
    countLabel.textContent = data.count === 0 ? 'لسه مفيش رسايل' : `${data.count} رسايل`;
    openedAt.textContent = data.count === 0 ? 'الرسايل اللي توصل هتظهر هنا.' : `اتفتحت ${dt(new Date().toISOString())}`;

    notesEl.replaceChildren(
      ...data.notes.map((n) => {
        const card = document.createElement('article');
        card.className = 'nc';
        const head = document.createElement('header');
        const who = document.createElement('span');
        who.className = 'who';
        who.textContent = n.name || 'بدون اسم';
        const tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = topicLabel(n);
        head.append(who, tag);
        const p = document.createElement('p');
        p.textContent = n.text;
        const time = document.createElement('time');
        time.textContent = dt(n.received_at);
        card.append(head, p, time);
        return card;
      })
    );

    lockScreen.classList.remove('is-active');
    notesScreen.classList.add('is-active');
    return true;
  }

  async function onSubmit(e) {
    e.preventDefault();
    setAlert('');
    loginBtn.disabled = true;
    loginBtn.textContent = 'بيتأكد…';
    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pass: pass.value }),
      });
      if (res.status === 503) {
        setAlert('صفحة المالك محتاجة باسورد يتظبط على السيرفر الأول.');
        return;
      }
      if (res.status === 423) {
        setAlert('الصندوق لسه مقفول. خانة الباسورد بتفتح وقت الميعاد.');
        return;
      }
      if (res.status === 429) {
        setAlert('محاولات كتير. استنى ربع ساعة وجرّب تاني.');
        return;
      }
      if (!res.ok) {
        setAlert('الباسورد غلط.');
        pass.select();
        return;
      }
      await showNotes();
    } catch {
      setAlert('مش قادر أوصل للسيرفر دلوقتي.');
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = 'افتح الصندوق';
    }
  }

  document.getElementById('export').addEventListener('click', () => {
    window.location.href = '/api/owner/export';
  });

  loadStatus();
})();
