const copyButton = document.querySelector('#copy-command');
const command = document.querySelector('#dry-run-command');
const copyStatus = document.querySelector('#copy-status');
const selectButton = document.querySelector('#select-command');

if (copyButton && command && copyStatus && selectButton) {
  copyButton.hidden = false;
  let copying = false;

  copyButton.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    copyButton.setAttribute('aria-busy', 'true');
    copyStatus.textContent = '';
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(command.textContent.trim());
      copyStatus.textContent = 'Command copied. Paste it in your terminal from the toolkit’s local checkout.';
      selectButton.hidden = true;
    } catch {
      copyStatus.textContent = 'Clipboard unavailable. Select the command and copy it manually with Ctrl+C or ⌘C.';
      selectButton.hidden = false;
    } finally {
      copying = false;
      copyButton.removeAttribute('aria-busy');
    }
  });

  selectButton.addEventListener('click', () => {
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(command);
      selection.removeAllRanges();
      selection.addRange(range);
      document.querySelector('#command-box').focus();
      copyStatus.textContent = 'Command selected. Press Ctrl+C or ⌘C to copy it manually.';
    } else {
      copyStatus.textContent = 'Select the command text above and copy it manually with Ctrl+C or ⌘C.';
    }
  });
}

const workflowControls = document.querySelector('#workflow-controls');
const stageButtons = Array.from(document.querySelectorAll('[data-stage]'));
const stagePanels = Array.from(document.querySelectorAll('[data-panel]'));

if (workflowControls && stageButtons.length && stagePanels.length) {
  function selectStage(stage) {
    if (!stagePanels.some(panel => panel.dataset.panel === stage)) return;
    stageButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.stage === stage));
    });
    stagePanels.forEach(panel => {
      panel.hidden = panel.dataset.panel !== stage;
    });
  }

  selectStage('inspect');
  workflowControls.hidden = false;

  stageButtons.forEach((button, index) => {
    button.addEventListener('click', () => selectStage(button.dataset.stage));
    button.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % stageButtons.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + stageButtons.length - 1) % stageButtons.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = stageButtons.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      selectStage(stageButtons[next].dataset.stage);
      stageButtons[next].focus();
    });
  });
}
