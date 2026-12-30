// The field for one's own Google key, on the first screen and in the settings: a key is tried at once and
// kept only when Google accepts it; an emptied field takes it away. What came of it stands below the field.
export function keyField(field, said, then = () => {}) {
  field.oninput = async () => {
    const key = field.value.trim();
    const local = chrome.storage.local;
    const tell = t => {
      if (field.value.trim() === key) said.textContent = t;
    };
    if (!key) {
      await local.remove('key');
      tell('');
      return then(false);
    }
    if (key.length < 30) return tell('');
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
                headers: {'x-goog-api-key': key}
              }).catch(() => null);
    if (!r?.ok)
      return tell(
          !r || r.status >= 500 ? 'Google cannot be reached. Try again later.' :
                                  'Google did not accept this key.');
    let {key: had, voice, back} = await local.get(['key', 'voice', 'back']);
    const other = key !== had;
    if (other && back)
      voice = back;
    else if (!voice || !had && ReadAloudChoices.mac[voice])
      voice = 'Charon';  // whoever brings a first key wants to hear Google's voices; and another key has
                         // readings of its own
    await local.set({key, voice, ...(other && {back: null, count: null})});
    tell(`Key saved. ${voice} reads now.`);
    then(true);
  };
}
