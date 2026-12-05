/**
 * Koordinator validasi visual form secara global:
 * - Kolom wajib yang terisi valid -> atribut data-field-valid="true" (bayangan hijau).
 * - Kolom wajib yang kosong atau tidak valid saat kirim -> atribut data-field-invalid="true"
 *   (bayangan merah) + data-field-shake="true" (animasi goyang).
 */

export type ValidatableControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const SKIPPED_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'file',
  'range',
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
]);

const TEXT_LIKE_INPUT_TYPES = new Set([
  'text',
  'password',
  'email',
  'url',
  'search',
  'tel',
  '',
]);

const WS_CUSTOM_MSG = 'Kolom ini wajib diisi dan tidak boleh hanya berisi spasi.';
const SHAKE_DURATION_MS = 460;

const shakeTimers = new WeakMap<HTMLElement, number>();
const pendingInvalidForms = new WeakSet<HTMLFormElement>();
let globalInstalled = false;
let isEvaluating = false;

export function isValidatableControl(el: unknown): el is ValidatableControl {
  if (
    !(el instanceof HTMLInputElement) &&
    !(el instanceof HTMLSelectElement) &&
    !(el instanceof HTMLTextAreaElement)
  ) {
    return false;
  }
  if (el.disabled) return false;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.readOnly) {
    return false;
  }
  if (el.dataset.validationSkip === 'true') return false;
  if (el instanceof HTMLInputElement && SKIPPED_INPUT_TYPES.has((el.type || '').toLowerCase())) {
    return false;
  }
  return Boolean(el.closest('form'));
}

function isControlRequired(el: ValidatableControl): boolean {
  return (
    el.required ||
    el.dataset.validateRequired === 'true' ||
    el.getAttribute('aria-required') === 'true'
  );
}

function isTextLikeControl(el: ValidatableControl): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    return TEXT_LIKE_INPUT_TYPES.has((el.type || 'text').toLowerCase());
  }
  return false;
}

function isControlEmpty(el: ValidatableControl): boolean {
  if (el instanceof HTMLSelectElement) {
    return el.value === '';
  }
  if (isTextLikeControl(el)) {
    return el.value.trim() === '';
  }
  return el.value === '';
}

function syncWhitespaceValidity(el: ValidatableControl, required: boolean): void {
  if (!isTextLikeControl(el)) return;
  const isWhitespaceOnly = required && el.value.length > 0 && el.value.trim() === '';

  if (isWhitespaceOnly) {
    if (el.dataset.wsCustomValidity !== '1') {
      el.setCustomValidity(WS_CUSTOM_MSG);
      el.dataset.wsCustomValidity = '1';
    }
  } else if (el.dataset.wsCustomValidity === '1') {
    el.setCustomValidity('');
    delete el.dataset.wsCustomValidity;
  }
}

function clearValidationMarkers(el: HTMLElement): void {
  el.removeAttribute('data-field-valid');
  el.removeAttribute('data-field-invalid');
}

export function evaluateControlValidation(
  el: ValidatableControl,
  forceSubmittedState?: boolean
): boolean {
  const form = el.closest('form');
  const formSubmitted = forceSubmittedState ?? (form?.dataset.submitted === 'true');
  const required = isControlRequired(el);
  const hasCustomInvalid =
    el.dataset.customInvalid === 'true' || el.getAttribute('aria-invalid') === 'true';

  syncWhitespaceValidity(el, required);

  if (!required && !hasCustomInvalid) {
    clearValidationMarkers(el);
    return true;
  }

  const empty = isControlEmpty(el);

  if (hasCustomInvalid) {
    el.removeAttribute('data-field-valid');
    el.setAttribute('data-field-invalid', 'true');
    return false;
  }

  // Untuk kolom wajib bertipe data-validate-required / aria-required tanpa HTML required
  const missingCustomRequired = required && empty;
  // validity.valid hanya membaca status; checkValidity() mengirim event "invalid"
  // dan memicu loop dengan handleInvalidCapture.
  const nativeValid = el.validity.valid;

  if (!missingCustomRequired && nativeValid && !empty) {
    el.setAttribute('data-field-valid', 'true');
    el.removeAttribute('data-field-invalid');
    return true;
  }

  // Jika belum valid (kosong atau format salah):
  el.removeAttribute('data-field-valid');
  if (formSubmitted || el.dataset.fieldInvalid === 'true') {
    el.setAttribute('data-field-invalid', 'true');
  } else {
    el.removeAttribute('data-field-invalid');
  }
  return false;
}

export function triggerFieldShake(
  el: HTMLElement | null | undefined,
  options: { focus?: boolean; markInvalid?: boolean } = {}
): void {
  if (!el) return;
  const { focus = false, markInvalid = true } = options;

  if (markInvalid) {
    el.removeAttribute('data-field-valid');
    el.setAttribute('data-field-invalid', 'true');
  }

  const existingTimer = shakeTimers.get(el);
  if (existingTimer) {
    window.clearTimeout(existingTimer);
  }

  el.removeAttribute('data-field-shake');
  // Paksa reflow agar animasi goyang selalu bisa diputar ulang saat kirim berulang
  void el.offsetWidth;
  el.setAttribute('data-field-shake', 'true');

  if (focus && typeof el.focus === 'function') {
    try {
      el.focus({ preventScroll: false });
    } catch {
      el.focus();
    }
  }

  const timer = window.setTimeout(() => {
    el.removeAttribute('data-field-shake');
    shakeTimers.delete(el);
  }, SHAKE_DURATION_MS);
  shakeTimers.set(el, timer);
}

function isElementVisible(el: HTMLElement): boolean {
  return Boolean(el.offsetParent || el.getClientRects().length > 0);
}

export function getFormValidatableControls(form: HTMLFormElement): ValidatableControl[] {
  const nodes = form.querySelectorAll('input, select, textarea');
  const controls: ValidatableControl[] = [];
  nodes.forEach((node) => {
    if (isValidatableControl(node)) {
      controls.push(node);
    }
  });
  return controls;
}

export function syncFormValidation(form: HTMLFormElement): void {
  const controls = getFormValidatableControls(form);
  for (const control of controls) {
    evaluateControlValidation(control);
  }
}

export function syncAllMountedForms(): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('form').forEach((form) => {
    syncFormValidation(form);
  });
}

export function shakeFormInvalidFields(
  form: HTMLFormElement | null | undefined,
  extraInvalidElements: Array<HTMLElement | null | undefined> = []
): ValidatableControl | null {
  if (isEvaluating) return null;
  isEvaluating = true;
  try {
    if (!form) {
      let firstExtra: HTMLElement | null = null;
      for (const extra of extraInvalidElements) {
        if (extra) {
          if (!firstExtra) firstExtra = extra;
          triggerFieldShake(extra, { focus: extra === firstExtra, markInvalid: true });
        }
      }
      return null;
    }

    form.dataset.submitted = 'true';
    const controls = getFormValidatableControls(form);
    const invalidControls: ValidatableControl[] = [];

    for (const control of controls) {
      const isValid = evaluateControlValidation(control, true);
      if (!isValid) {
        invalidControls.push(control);
      }
    }

    for (const extra of extraInvalidElements) {
      if (extra && !invalidControls.includes(extra as ValidatableControl)) {
        extra.removeAttribute('data-field-valid');
        extra.setAttribute('data-field-invalid', 'true');
        invalidControls.push(extra as ValidatableControl);
      }
    }

    const firstVisible = invalidControls.find(isElementVisible) || invalidControls[0] || null;
    for (const invalidEl of invalidControls) {
      triggerFieldShake(invalidEl, {
        focus: invalidEl === firstVisible,
        markInvalid: true,
      });
    }

    return firstVisible;
  } finally {
    isEvaluating = false;
  }
}

export function installGlobalFormValidation(): () => void {
  if (typeof document === 'undefined' || globalInstalled) {
    return () => {};
  }
  globalInstalled = true;

  const FORM_SELECTOR = 'form, input, select, textarea';
  const dirtyForms = new Set<HTMLFormElement>();
  let fullScanPending = false;
  let rafScanId = 0;

  const scheduleFormScan = (form?: HTMLFormElement | null) => {
    if (form === undefined) {
      fullScanPending = true;
    } else if (form) {
      dirtyForms.add(form);
    } else {
      return;
    }
    if (rafScanId) return;
    rafScanId = window.requestAnimationFrame(() => {
      rafScanId = 0;
      if (fullScanPending || dirtyForms.size === 0) {
        fullScanPending = false;
        dirtyForms.clear();
        syncAllMountedForms(); // scan awal / fallback dialog
        return;
      }
      const forms = Array.from(dirtyForms);
      dirtyForms.clear();
      forms.forEach((f) => {
        if (f.isConnected) syncFormValidation(f);
      });
    });
  };

  const handleInvalidCapture = (event: Event) => {
    const target = event.target;
    if (!isValidatableControl(target)) return;

    // Cegah balon tooltip bawaan browser agar digantikan goyang merah konsisten
    event.preventDefault();
    if (isEvaluating) return; // event invalid dari dalam validator sendiri, abaikan

    const form = target.closest('form');
    if (!form) {
      triggerFieldShake(target, { focus: true, markInvalid: true });
      return;
    }

    form.dataset.submitted = 'true';
    if (!pendingInvalidForms.has(form)) {
      pendingInvalidForms.add(form);
      window.queueMicrotask(() => {
        try {
          shakeFormInvalidFields(form);
        } finally {
          // Hapus penjaga SETELAH selesai, bukan sebelum
          pendingInvalidForms.delete(form);
        }
      });
    }
  };

  const handleSubmitCapture = (event: Event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    form.dataset.submitted = 'true';
    const controls = getFormValidatableControls(form);
    let hasInvalid = false;

    for (const control of controls) {
      const valid = evaluateControlValidation(control, true);
      if (!valid) {
        hasInvalid = true;
      }
    }

    if (hasInvalid) {
      // Untuk form HTML5 standar (tanpa noValidate), cegah kirim jika ada error spasi/custom
      if (!form.noValidate) {
        event.preventDefault();
      }
      shakeFormInvalidFields(form);
    }
  };

  const handleFieldEvent = (event: Event) => {
    const target = event.target;
    if (!isValidatableControl(target)) return;
    // Hapus tanda custom invalid saat pengguna mulai mengubah isi kolom
    if (event.type === 'input' || event.type === 'change') {
      if (target.dataset.customInvalid === 'true') {
        delete target.dataset.customInvalid;
      }
    }
    evaluateControlValidation(target);
  };

  const handleClickEvent = (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const clickedForm = target.closest('form');
    if (clickedForm) {
      scheduleFormScan(clickedForm);
    } else if (target.closest('[role="dialog"]')) {
      scheduleFormScan();
    }
  };

  const handleResetEvent = (event: Event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    delete form.dataset.submitted;
    getFormValidatableControls(form).forEach((control) => {
      if (control.dataset.wsCustomValidity === '1') {
        control.setCustomValidity('');
        delete control.dataset.wsCustomValidity;
      }
      delete control.dataset.customInvalid;
      control.removeAttribute('data-field-shake');
      clearValidationMarkers(control);
    });
    scheduleFormScan(form);
  };

  document.addEventListener('invalid', handleInvalidCapture, true);
  document.addEventListener('submit', handleSubmitCapture, true);
  document.addEventListener('input', handleFieldEvent, true);
  document.addEventListener('change', handleFieldEvent, true);
  document.addEventListener('blur', handleFieldEvent, true);
  document.addEventListener('click', handleClickEvent, true);
  document.addEventListener('reset', handleResetEvent, true);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches(FORM_SELECTOR)) {
            scheduleFormScan(node.closest('form'));
          } else {
            const ancestorForm = node.closest('form');
            if (ancestorForm && node.querySelector('input, select, textarea')) {
              scheduleFormScan(ancestorForm);
            } else {
              node.querySelectorAll<HTMLFormElement>('form').forEach((f) => scheduleFormScan(f));
            }
          }
        });
      } else if (
        m.type === 'attributes' &&
        (m.target instanceof HTMLInputElement ||
          m.target instanceof HTMLSelectElement ||
          m.target instanceof HTMLTextAreaElement)
      ) {
        scheduleFormScan(m.target.closest('form'));
      }
    }
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'required',
        'aria-required',
        'aria-invalid',
        'data-custom-invalid',
        'data-validate-required',
        'disabled',
        'readonly',
      ],
    });
  }

  scheduleFormScan();

  return () => {
    if (rafScanId) window.cancelAnimationFrame(rafScanId);
    dirtyForms.clear();
    fullScanPending = false;
    observer.disconnect();
    document.removeEventListener('invalid', handleInvalidCapture, true);
    document.removeEventListener('submit', handleSubmitCapture, true);
    document.removeEventListener('input', handleFieldEvent, true);
    document.removeEventListener('change', handleFieldEvent, true);
    document.removeEventListener('blur', handleFieldEvent, true);
    document.removeEventListener('click', handleClickEvent, true);
    document.removeEventListener('reset', handleResetEvent, true);
    globalInstalled = false;
  };
}
