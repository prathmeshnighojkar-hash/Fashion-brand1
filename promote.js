/* =========================================================
   RedCox Clothing — Promote Your Business Interactivity
   Handles: responsive nav, form validation, submission flow,
   localStorage persistence, and cart badge interaction.
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  // Note: Mobile navigation drawer and Shopping Cart drawer are now powered by site.js.
  // This file focuses exclusively on the Promote Your Business form validation & submission.

  // ---------- 3. Promote Form Validation & Submission ----------
  const form = document.getElementById('promoteForm');
  if (!form) return;

  const businessInput = document.getElementById('biz-name');
  const contactInput = document.getElementById('biz-contact');
  const detailsInput = document.getElementById('biz-details');
  const charCounter = document.getElementById('detailsCounter');
  const errorBanner = document.getElementById('formErrorBanner');
  const submitBtn = document.getElementById('submitRequestBtn');
  const successPanel = document.getElementById('formSuccessPanel');
  const successRef = document.getElementById('successRefCode');
  const successSummary = document.getElementById('successSummaryText');
  const newRequestBtn = document.getElementById('newRequestBtn');

  const MIN_NAME_LEN = 2;
  const MIN_DETAILS_LEN = 10;
  const MAX_DETAILS_LEN = 1000;

  const touched = {
    'biz-name': false,
    'biz-contact': false,
    'biz-details': false,
  };

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  }

  function isValidPhone(value) {
    // Allow optional +, spaces, hyphens, parentheses; require 10 to 15 digits total
    if (!/^[+]?[\d\s\-()]+$/.test(value)) return false;
    const digits = value.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15;
  }

  function validateField(input) {
    const value = input.value.trim();
    const id = input.id;
    let error = '';

    if (id === 'biz-name') {
      if (!value) {
        error = 'Please enter your business or brand name.';
      } else if (value.length < MIN_NAME_LEN) {
        error = `Business name must be at least ${MIN_NAME_LEN} characters.`;
      }
    } else if (id === 'biz-contact') {
      if (!value) {
        error = 'Please enter your email address or phone number.';
      } else if (value.includes('@')) {
        if (!isValidEmail(value)) {
          error = 'Please enter a valid email address (e.g., name@company.com).';
        }
      } else if (!isValidPhone(value)) {
        error = 'Please enter a valid email address or a 10–15 digit phone number.';
      }
    } else if (id === 'biz-details') {
      if (!value) {
        error = 'Please tell us about your promotion or collaboration idea.';
      } else if (value.length < MIN_DETAILS_LEN) {
        error = `Please provide at least ${MIN_DETAILS_LEN} characters so we can review your request.`;
      } else if (value.length > MAX_DETAILS_LEN) {
        error = `Promotion details must be ${MAX_DETAILS_LEN} characters or fewer.`;
      }
    }

    setFieldState(input, error);
    return !error;
  }

  function setFieldState(input, errorMessage) {
    const group = input.closest('.field-group');
    const errorEl = group ? group.querySelector('.error-message') : null;
    if (!group || !errorEl) return;

    if (errorMessage) {
      group.classList.add('has-error');
      group.classList.remove('is-valid');
      input.setAttribute('aria-invalid', 'true');
      errorEl.innerHTML = `<i class="fas fa-exclamation-circle"></i> <span>${errorMessage}</span>`;
    } else {
      group.classList.remove('has-error');
      group.classList.add('is-valid');
      input.setAttribute('aria-invalid', 'false');
      errorEl.textContent = '';
    }
  }

  function clearFieldState(input) {
    const group = input.closest('.field-group');
    const errorEl = group ? group.querySelector('.error-message') : null;
    if (!group || !errorEl) return;
    group.classList.remove('has-error', 'is-valid');
    input.removeAttribute('aria-invalid');
    errorEl.textContent = '';
  }

  function updateCounter() {
    if (!charCounter || !detailsInput) return;
    const len = detailsInput.value.length;
    charCounter.textContent = `${len} / ${MAX_DETAILS_LEN}`;
    charCounter.style.color = len > MAX_DETAILS_LEN ? '#dc2626' : '#9ca3af';
  }

  const inputs = [businessInput, contactInput, detailsInput];

  inputs.forEach((input) => {
    input.addEventListener('blur', () => {
      if (input.value.trim().length > 0 || touched[input.id]) {
        touched[input.id] = true;
        validateField(input);
      }
    });

    input.addEventListener('input', () => {
      if (input === detailsInput) updateCounter();
      if (touched[input.id]) {
        validateField(input);
      }
      if (errorBanner && errorBanner.classList.contains('show')) {
        const allValid = inputs.every((el) => {
          const val = el.value.trim();
          if (el === businessInput) return val.length >= MIN_NAME_LEN;
          if (el === contactInput) return isValidEmail(val) || isValidPhone(val);
          if (el === detailsInput) return val.length >= MIN_DETAILS_LEN && val.length <= MAX_DETAILS_LEN;
          return true;
        });
        if (allValid) errorBanner.classList.remove('show');
      }
    });
  });

  function generateReferenceId() {
    const num = Math.floor(100000 + Math.random() * 900000);
    return `RCX-${num}`;
  }

  function savePromotionRequest(record) {
    try {
      const existing = JSON.parse(localStorage.getItem('redcox_promotion_requests') || '[]');
      const list = Array.isArray(existing) ? existing : [];
      list.unshift(record);
      localStorage.setItem('redcox_promotion_requests', JSON.stringify(list.slice(0, 25)));
    } catch {
      // Storage unavailable or full — gracefully continue
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    let firstInvalid = null;
    inputs.forEach((input) => {
      touched[input.id] = true;
      const valid = validateField(input);
      if (!valid && !firstInvalid) {
        firstInvalid = input;
      }
    });

    if (firstInvalid) {
      if (errorBanner) {
        errorBanner.innerHTML =
          '<i class="fas fa-circle-exclamation"></i> Please fix the highlighted fields before submitting your request.';
        errorBanner.classList.add('show');
      }
      firstInvalid.focus();
      return;
    }

    if (errorBanner) errorBanner.classList.remove('show');

    const payload = {
      referenceId: generateReferenceId(),
      businessName: businessInput.value.trim(),
      contact: contactInput.value.trim(),
      contactType: contactInput.value.trim().includes('@') ? 'email' : 'phone',
      promotionDetails: detailsInput.value.trim(),
      submittedAt: new Date().toISOString(),
    };

    // Show brief submitting state for clear user feedback
    submitBtn.disabled = true;
    const originalBtnHtml = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

    setTimeout(() => {
      savePromotionRequest(payload);

      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;

      // Hide form and display confirmation panel
      form.style.display = 'none';
      if (successRef) successRef.textContent = `Reference ID: ${payload.referenceId}`;
      if (successSummary) {
        successSummary.textContent = `Thank you, ${payload.businessName}! We received your promotion request and our partnerships team will contact you at ${payload.contact} within 24 hours.`;
      }
      if (successPanel) {
        successPanel.classList.add('show');
        successPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 450);
  });

  if (newRequestBtn) {
    newRequestBtn.addEventListener('click', () => {
      form.reset();
      updateCounter();
      inputs.forEach((input) => {
        touched[input.id] = false;
        clearFieldState(input);
      });
      if (errorBanner) errorBanner.classList.remove('show');
      if (successPanel) successPanel.classList.remove('show');
      form.style.display = 'flex';
      businessInput.focus();
    });
  }

  updateCounter();
});

