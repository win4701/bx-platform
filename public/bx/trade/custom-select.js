/* =========================================
   CUSTOM SELECT LOGIC
   ========================================= */
document.querySelectorAll('.custom-select').forEach(select => {
  const trigger = select.querySelector('.custom-select-trigger');
  const menu = select.querySelector('.custom-select-menu');
  const valueDisplay = select.querySelector('.custom-select-value');
  const hiddenInput = select.querySelector('input[type="hidden"]');

  if (!trigger || !menu || !valueDisplay || !hiddenInput) return;

  // Toggle menu
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    // Close other open selects
    document.querySelectorAll('.custom-select.open').forEach(other => {
      if (other !== select) other.classList.remove('open');
    });
    select.classList.toggle('open');
    trigger.setAttribute('aria-expanded', select.classList.contains('open'));
  });

  // Option selection
  menu.querySelectorAll('.custom-select-option').forEach(option => {
    option.addEventListener('click', () => {
      // Update display
      valueDisplay.textContent = option.textContent;
      // Update hidden input
      hiddenInput.value = option.dataset.value;
      // Trigger change event for existing logic
      hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
      // Update aria-selected
      menu.querySelectorAll('.custom-select-option').forEach(o => o.setAttribute('aria-selected', 'false'));
      option.setAttribute('aria-selected', 'true');
      // Close menu
      select.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    });
  });

  // Close on outside click
  document.addEventListener('click', (e) => {
    if (!select.contains(e.target)) {
      select.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
    }
  });
});
