const copyButton = document.getElementById('copy-command');
const command = document.getElementById('dry-run-command');
const copyStatus = document.getElementById('copy-status');
let copyAttempt = 0;

copyButton.addEventListener('click', async () => {
  const attempt = ++copyAttempt;
  copyStatus.textContent = 'Copying command…';
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(command.textContent);
    if (attempt === copyAttempt) copyStatus.textContent = 'Command copied. Paste it in a terminal from your local Scopeway checkout.';
  } catch {
    if (attempt === copyAttempt) copyStatus.textContent = 'Automatic copy is unavailable. Select the command above, then use Ctrl+C, ⌘C or your device’s Copy action.';
  }
});

const stageButtons = [...document.querySelectorAll('[data-stage]')];
for (const button of stageButtons) {
  button.addEventListener('click', () => {
    for (const stageButton of stageButtons) {
      const selected = stageButton === button;
      stageButton.setAttribute('aria-pressed', String(selected));
      document.getElementById(stageButton.getAttribute('aria-controls')).hidden = !selected;
    }
  });
}
