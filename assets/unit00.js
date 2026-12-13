(function () {
  if (window.__unit00Loaded) return;
  window.__unit00Loaded = true;

  const STYLE_ID = 'unit00-style';
  const AUDIO_CHOICE_KEY = 'unit00-audio-choice-v2';
  const LEGACY_INTRO_KEY = 'unit00-intro-v1';
  const LEGACY_SOUND_KEY = 'unit00-sound-v1';
  const IDENTITY_INTRO_KEY = 'unit00-identity-intro-v1';

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('link');
    style.id = STYLE_ID;
    style.rel = 'stylesheet';
    style.href = '/assets/unit00.css?v=20261213-1';
    document.head.appendChild(style);
  }

  function readPreference(key) {
    try { return window.localStorage.getItem(key); } catch (error) { return null; }
  }

  function savePreference(key, value) {
    try { window.localStorage.setItem(key, value); } catch (error) { /* Storage is optional. */ }
  }

  function getAudioChoice() {
    const savedChoice = readPreference(AUDIO_CHOICE_KEY);
    if (savedChoice === 'on' || savedChoice === 'off') return savedChoice;

    if (readPreference(LEGACY_INTRO_KEY) === 'seen') {
      const migratedChoice = readPreference(LEGACY_SOUND_KEY) === 'on' ? 'on' : 'off';
      savePreference(AUDIO_CHOICE_KEY, migratedChoice);
      return migratedChoice;
    }

    return null;
  }

  const path = window.location.pathname.toLowerCase();
  const projectMoods = {
    hypogeum: { label: 'subterranean pressure', base: 43, second: 64, filter: 190, noise: .012 },
    houseatelier: { label: 'domestic tension', base: 98, second: 147, filter: 520, noise: .006 },
    archiveexhibitinhabit: { label: 'archive static', base: 65, second: 130, filter: 430, noise: .011 },
    tetra: { label: 'ritual pulse', base: 82, second: 123, filter: 680, noise: .009 },
    efesto: { label: 'metal, dust and afterlife', base: 46, second: 138, filter: 760, noise: .018 },
    terzotempo: { label: 'concrete in motion', base: 60, second: 90, filter: 360, noise: .013 },
    ermatene: { label: 'air, stone and resonance', base: 110, second: 165, filter: 1200, noise: .005 }
  };

  const projectSlug = Object.keys(projectMoods).find(function (slug) {
    return path.includes('/projects/' + slug + '/');
  });

  const mood = projectMoods[projectSlug] || {
    label: path === '/' || path.endsWith('/index.html') ? 'archive air' : 'low signal',
    base: 72,
    second: 109,
    filter: 480,
    noise: .007
  };

  function trackUnit00(name, params) {
    const payload = Object.assign({
      page_path: window.location.pathname,
      project_name: projectSlug || undefined
    }, params || {});

    if (typeof window.fmTrack === 'function') {
      window.fmTrack(name, payload);
      return;
    }

    window.fmTrackQueue = window.fmTrackQueue || [];
    window.fmTrackQueue.push({ name: name, params: payload });
  }

  const system = document.createElement('aside');
  system.id = 'unit00-system';
  system.setAttribute('aria-label', 'UNIT00 site guide');
  system.innerHTML =
    '<div class="unit00-stage">' +
      '<button class="unit00-body" type="button" aria-label="Talk to UNIT00" aria-expanded="false" aria-controls="unit00-message">' +
        '<span class="unit00-cube" aria-hidden="true">' +
          '<span class="unit00-eye"></span><span class="unit00-eye"></span><span class="unit00-mouth"></span>' +
        '</span><span class="unit00-name">UNIT00</span>' +
      '</button>' +
      '<div class="unit00-controls">' +
        '<button class="unit00-sound" type="button" aria-label="Toggle ambient sound">SOUND OFF</button>' +
      '</div>' +
    '</div>' +
    '<div class="unit00-bubble" id="unit00-message" hidden>' +
      '<p class="unit00-message" role="status" aria-live="polite"></p>' +
      '<button class="unit00-dismiss" type="button" aria-label="Close UNIT00 message">×</button>' +
    '</div>';
  document.body.prepend(system);
  document.body.classList.add('unit00-docked');
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--unit00-offset', system.offsetHeight + 'px');
    }).observe(system);
  }

  const bodyButton = system.querySelector('.unit00-body');
  const cube = system.querySelector('.unit00-cube');
  const bubble = system.querySelector('.unit00-bubble');
  const message = system.querySelector('.unit00-message');
  const dismiss = system.querySelector('.unit00-dismiss');
  const soundButton = system.querySelector('.unit00-sound');
  let bubbleTimer = 0;
  let lastSpokenText = '';
  let audio = null;
  const startedAt = Date.now();
  let soundWanted = getAudioChoice() === 'on';
  let activatedThisPage = false;

  function hideMessage() {
    window.clearTimeout(bubbleTimer);
    if (bubble.contains(document.activeElement)) bodyButton.focus();
    bubble.hidden = true;
    bodyButton.setAttribute('aria-expanded', 'false');
  }

  function speak(text, options) {
    const settings = options || {};
    window.clearTimeout(bubbleTimer);
    message.textContent = text;
    lastSpokenText = text;
    bubble.hidden = false;
    bodyButton.setAttribute('aria-expanded', 'true');
    bubbleTimer = window.setTimeout(hideMessage, settings.duration || 7200);
  }

  const projectComments = {
    hypogeum: [
      'Keep scrolling. The darkness is doing half the architecture.',
      'Look at the section again. Yes, again.',
      'Underground, heavy, slightly hostile. Obviously it works.',
      'The section is doing more than most entire buildings.',
      'Do not look for a window. Commit to the cave.',
      'It is not gloomy. It is controlled pressure. Learn the difference.'
    ],
    houseatelier: [
      'A house and a workspace without the usual domestic nonsense.',
      'Look at the light. It did not land there by accident.',
      'Keep going. The quiet bits are the expensive bits.',
      'Domestic, but not domesticated. That is the useful part.',
      'Notice what is missing. Clutter, mostly.',
      'The light is carrying the room. Let it.'
    ],
    archiveexhibitinhabit: [
      'Archive, exhibit, inhabit. Three verbs. Try to keep up.',
      'This one is smarter than it first looks. Scroll back.',
      'Yes, the system is the project. That is why it is good.',
      'The archive is not sleeping. It is waiting for you to catch up.',
      'Look at how the pieces negotiate space. Better than most people.',
      'This is what happens when research actually becomes architecture.'
    ],
    tetra: [
      'Four sides, no wasted gestures. You are welcome.',
      'The geometry looks inevitable because someone did the work.',
      'Stay with it. The repetition is the point, not a loading error.',
      'Simple geometry. Annoyingly difficult to do this well.',
      'Every line has a job. Unlike some visitors.',
      'Order can be dramatic too. Here is the evidence.'
    ],
    efesto: [
      'Metal, dust and fire. Finally, something with a pulse.',
      'The ruin is not a defect. Look closer.',
      'Keep scrolling. This one gets better when it gets dirtier.',
      'This is not ruin porn. There is an actual idea underneath it.',
      'The material already had a life. The project was smart enough to listen.',
      'If you only see decay, go back and use your eyes properly.'
    ],
    terzotempo: [
      'Concrete in motion. Yes, it can do that.',
      'Do not skim the sequence. The sequence is why it works.',
      'This is the part where structure stops being boring.',
      'The sequence has rhythm. Scroll like you have one.',
      'Mass, pause, movement. It is all there.',
      'Concrete does not need to sit still just because you do.'
    ],
    ermatene: [
      'Air, stone and resonance. No decorative bullshit required.',
      'Look at the gaps, not only the objects.',
      'It is restrained. That does not mean timid.',
      'The empty space is not empty. Please try harder.',
      'This one whispers because shouting would ruin it.',
      'Nothing is accidental here, including the silence.'
    ]
  };

  function contextComments() {
    if (projectSlug) return projectComments[projectSlug];
    if (path.includes('/works/')) return [
      'Pick a project. They are not going to open themselves.',
      'Start with EFESTO if you need drama. TETRA if you need order.',
      'Open one properly. Thumbnails are for cowards.',
      'HYPogeum goes down. TERZO TEMPO moves. Choose a verb.',
      'You cannot judge architecture from the index. Click.',
      'There are seven projects here and somehow you are still hovering.'
    ];
    if (path.includes('/proworks/')) return [
      'Here: proof he can do the serious work too.',
      'Read the list. Competence is less photogenic, still useful.',
      'Yes, he can draw the boring things properly. Relax.',
      'Surveys, drawings, feasibility. The unsexy machinery behind the pretty image.',
      'This page pays the bills. Show some respect.',
      'Professional does not mean personality-free. Keep reading.'
    ];
    if (path.includes('/extra/') || path.includes('/extras/')) return [
      'This is the obsessive part. Naturally, it is worth reading.',
      'You came this far. Now read instead of pretending to browse.',
      'The side material is not filler. Pay attention.',
      'The footnotes have teeth. Do not skip them.',
      'Research first, architecture later. Revolutionary, apparently.',
      'You wanted depth. Here it is. Now deal with it.'
    ];
    if (path.includes('/who/')) return [
      'That is Federico. Mystery solved. Go back to the work.',
      'Enough biography. The projects explain him better.',
      'You wanted a face. There. Happy now?',
      'Architect, human, occasionally available. Continue.',
      'Do not overanalyse the portrait. He builds things.',
      'Biography consumed. Return to WORKS immediately.'
    ];
    if (path.includes('/contacts/')) return [
      'You found the contact page. Use it if you are serious.',
      'The email is right there. I cannot send it for you.',
      'Have a project? Write. Have an opinion? Keep it concise.',
      'Good architecture starts with an email. Unfortunately.',
      'Stop rehearsing the message and send it.',
      'Budget, site, ambition. Bring at least two.'
    ];
    return [
      'Start with WORKS. Obviously.',
      'PRO WORKS if you need proof he can behave professionally.',
      'WHO if you are nosy. CONTACTS if you have a budget.',
      'Pick a section. This is a website, not a waiting room.',
      'The archive is over there. I drew no arrow because you have eyes.',
      'Start anywhere. I will judge the choice either way.',
      'WORKS first, biography later. This is not a dating profile.'
    ];
  }

  function situationalComments() {
    const pageHeight = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const progress = Math.max(0, Math.min(1, window.scrollY / pageHeight));
    const secondsHere = (Date.now() - startedAt) / 1000;
    const lines = [];

    if (progress < .08) {
      lines.push('You are still at the top. The rest of the page has filed a complaint.');
      lines.push('Scroll down. I promise the scrollbar is not decorative.');
    } else if (progress < .45) {
      lines.push('Good. You have started. Do not celebrate yet.');
      lines.push('Halfway would be an achievement. This is not halfway.');
    } else if (progress < .82) {
      lines.push('Now you are actually inside the project. Took you long enough.');
      lines.push('This is where people usually start pretending they understood everything.');
    } else {
      lines.push('You made it this far. Finish properly.');
      lines.push('Almost at the bottom. Miracles remain possible.');
    }

    if (secondsHere > 150) {
      lines.push('You have been here for a while. Good. Fast browsing is usually bad browsing.');
      lines.push('Still here after two minutes. Either you like it or you are lost. Both are useful.');
    }

    return lines;
  }

  function pickLine(lines) {
    const alternatives = lines.filter(function (line) { return line !== lastSpokenText; });
    const pool = alternatives.length ? alternatives : lines;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const comments = [
    'Scroll. The good part is not coming to you.',
    'Click something. I am not doing everything around here.',
    'Yes, it looks good. That is why you are still here.',
    'Look closer. The details are doing more work than you are.',
    'Do not rush it. You clearly missed something.',
    'Keep going. I did not wake up for one image.',
    'You can leave, but the next website will be worse.',
    'Fine, stare at me instead of the architecture.',
    'That image is excellent. Your scrolling technique is not.',
    'Pause. Look. Architecture is not a TikTok transition.',
    'You missed something three images ago. I noticed.',
    'This is the good part. Conveniently, all of it is the good part.',
    'I could explain the composition, but looking is free.',
    'The project is making an argument. Try not to interrupt.',
    'Still here? Good. Your taste may be improving.',
    'Zoom mentally. The website is not doing that for you.',
    'A little attention would make this easier for both of us.',
    'Yes, Federico made this. No, I am not surprised.',
    'You are browsing very slowly. I respect it and hate it.',
    'Do not just collect references. Understand one for once.',
    'There is a reason that line is there. Find it.',
    'I have seen your cursor. Commit to a decision.',
    'Good work deserves time. Unfortunately, it got you.',
    'The architecture is confident enough for both of you.',
    'I am not saying this project is good. I am saying your alternatives are worse.',
    'Keep looking. Your first impression was underqualified.',
    'The composition is balanced. You, less so.',
    'Every image earned its place. Have you?',
    'You could skim this. You could also be wrong faster.',
    'I am guiding you beautifully. A little gratitude would be grotesque but welcome.',
    'Federico did the architecture. I handle quality control on visitors.',
    'No pop-up newsletter. Just me. Somehow you got the better deal.'
  ];

  function createAudio() {
    if (audio) return audio;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;

    const context = new AudioContext();
    const master = context.createGain();
    const filter = context.createBiquadFilter();
    master.gain.value = .13;
    filter.type = 'lowpass';
    filter.frequency.value = mood.filter;
    filter.Q.value = 1.4;
    filter.connect(master);
    master.connect(context.destination);

    [mood.base, mood.second].forEach(function (frequency, index) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index === 0 ? 'sine' : 'triangle';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index === 0 ? -5 : 7;
      gain.gain.value = index === 0 ? .032 : .016;
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start();
    });

    const noiseLength = context.sampleRate * 2;
    const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i += 1) noiseData[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    const noiseGain = context.createGain();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    noiseGain.gain.value = mood.noise;
    noise.connect(noiseGain);
    noiseGain.connect(filter);
    noise.start();

    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = .055;
    lfoGain.gain.value = .035;
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);
    lfo.start();

    audio = { context: context };
    return audio;
  }

  function updateSoundLabel() {
    soundButton.textContent = soundWanted ? 'SOUND ON' : 'SOUND OFF';
    soundButton.setAttribute('aria-pressed', soundWanted ? 'true' : 'false');
  }

  function enableSound() {
    soundWanted = true;
    activatedThisPage = true;
    savePreference(AUDIO_CHOICE_KEY, 'on');
    savePreference(LEGACY_SOUND_KEY, 'on');
    const soundscape = createAudio();
    if (soundscape) soundscape.context.resume();
    updateSoundLabel();
  }

  function disableSound() {
    soundWanted = false;
    savePreference(AUDIO_CHOICE_KEY, 'off');
    savePreference(LEGACY_SOUND_KEY, 'off');
    if (audio) audio.context.suspend();
    updateSoundLabel();
  }

  function toggleSound() {
    if (soundWanted) disableSound();
    else enableSound();
    trackUnit00('unit00_sound_toggle', { audio_enabled: soundWanted });
  }

  soundButton.addEventListener('click', toggleSound);

  dismiss.addEventListener('click', function () {
    hideMessage();
    bodyButton.focus();
    trackUnit00('unit00_message_dismiss');
  });

  bodyButton.addEventListener('click', function () {
    if (!bubble.hidden) { hideMessage(); return; }
    if (readPreference(IDENTITY_INTRO_KEY) !== 'seen') {
      savePreference(IDENTITY_INTRO_KEY, 'seen');
      speak("I'm UNIT00. I live here, point you toward the good stuff. Try to keep up.", { duration: 10000 });
      trackUnit00('unit00_intro');
    } else {
      speak(pickLine(comments.concat(contextComments(), situationalComments())));
    }
    trackUnit00('unit00_click');
  });

  window.addEventListener('pointermove', function (event) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = cube.getBoundingClientRect();
    const x = Math.max(-2, Math.min(2, (event.clientX - (rect.left + rect.width / 2)) / 80));
    const y = Math.max(-2, Math.min(2, (event.clientY - (rect.top + rect.height / 2)) / 80));
    cube.style.setProperty('--eye-x', x * .55 + 'px');
    cube.style.setProperty('--eye-y', y * .55 + 'px');
  }, { passive: true });

  function resumePreferredSound() {
    if (soundWanted && !activatedThisPage) enableSound();
  }

  document.addEventListener('pointerdown', resumePreferredSound, { passive: true });
  document.addEventListener('keydown', resumePreferredSound);

  document.addEventListener('visibilitychange', function () {
    if (audio) {
      if (document.hidden) audio.context.suspend();
      else if (soundWanted && activatedThisPage) audio.context.resume();
    }
  });

  updateSoundLabel();
  document.dispatchEvent(new Event('fm:unit00-ready'));
})();
